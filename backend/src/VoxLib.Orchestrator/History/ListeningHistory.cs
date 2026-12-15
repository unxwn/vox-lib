using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.History;
using DomainBook = VoxLib.Model.Book.Book;

namespace VoxLib.Orchestrator.History;

/// <summary>What listing a book's listening history came to.</summary>
public abstract record ListHistoryOutcome
{
    private ListHistoryOutcome()
    {
    }

    /// <summary>Newest first, only the last <see cref="HistoryLimits.RetentionDays"/> days.</summary>
    public sealed record Listed(IReadOnlyList<ListeningEvent> Events) : ListHistoryOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : ListHistoryOutcome;

    /// <summary>No listed book with that slug.</summary>
    public sealed record NoSuchBook : ListHistoryOutcome;
}

/// <summary>What listing the listening history across books came to.</summary>
public abstract record ListHistoryAcrossBooksOutcome
{
    private ListHistoryAcrossBooksOutcome()
    {
    }

    /// <summary>
    /// One page, newest first, with the listed books the events belong to, once
    /// each in the order they first appear. <paramref name="Next"/> is where the
    /// following page starts, or null when nothing is older.
    /// </summary>
    public sealed record Listed(
        IReadOnlyList<ListeningEvent> Events,
        IReadOnlyList<DomainBook> Books,
        HistoryCursor? Next) : ListHistoryAcrossBooksOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : ListHistoryAcrossBooksOutcome;
}

/// <summary>What delivering a batch of events came to.</summary>
public abstract record RecordEventsOutcome
{
    private RecordEventsOutcome()
    {
    }

    /// <summary>
    /// The batch was handled. <paramref name="RejectedIds"/> names the events
    /// that broke a rule, which were not stored; the others were stored, or
    /// were already, or were old or cleared and are not kept.
    /// </summary>
    public sealed record Recorded(IReadOnlyList<Guid> RejectedIds) : RecordEventsOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : RecordEventsOutcome;

    /// <summary>No listed book with that slug.</summary>
    public sealed record NoSuchBook : RecordEventsOutcome;
}

/// <summary>What clearing a book's history came to.</summary>
public abstract record ClearHistoryOutcome
{
    private ClearHistoryOutcome()
    {
    }

    /// <summary>Empty now, whether or not it was before.</summary>
    public sealed record Cleared : ClearHistoryOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : ClearHistoryOutcome;

    /// <summary>No listed book with that slug.</summary>
    public sealed record NoSuchBook : ClearHistoryOutcome;
}

/// <summary>
/// An event as a client sent it, in domain terms. Anything the endpoint could
/// not turn into a domain value (an unknown kind or cause, a place with a
/// missing number, a missing time) is <see cref="Malformed"/>, so one bad event
/// is rejected alone rather than failing its batch.
/// </summary>
public sealed record IncomingEvent(
    Guid Id,
    bool Malformed,
    ListeningEventKind? Kind,
    JumpCause? Cause,
    Place? From,
    Place? To,
    DateTimeOffset? OccurredAt,
    DateTimeOffset? EndedAt,
    int? DurationSeconds,
    int Revision);

/// <summary>
/// A person's listening history (012 research R5 to R8). Books are resolved
/// through <see cref="IBookRepository"/>, which returns listed books only, as
/// for notes. The rules of an event live on <see cref="ListeningEvent.Record"/>;
/// the limits are enforced here and in the store, not in the handlers; the
/// account is always the listener's own, taken from the session.
/// </summary>
public sealed class ListeningHistory(
    IBookRepository books,
    IListeningHistoryStore store,
    TimeProvider clock)
{
    public async Task<ListHistoryOutcome> ListAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new ListHistoryOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null)
        {
            return new ListHistoryOutcome.NoSuchBook();
        }

        var since = clock.GetUtcNow().AddDays(-HistoryLimits.RetentionDays);

        return new ListHistoryOutcome.Listed(await store.ListAsync(accountId, book.Id, since, cancellationToken));
    }

    /// <summary>
    /// The listener's events on every listed book, newest first, a page at a
    /// time (021 R8). Reads one more than a page to know whether another
    /// follows; an event whose book did not come back (withdrawn between the
    /// two reads) is dropped.
    /// </summary>
    public async Task<ListHistoryAcrossBooksOutcome> ListAcrossBooksAsync(
        Listener listener,
        HistoryCursor? after,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new ListHistoryAcrossBooksOutcome.NotSignedIn();
        }

        var since = clock.GetUtcNow().AddDays(-HistoryLimits.RetentionDays);
        var read = await store.ListAcrossBooksAsync(
            accountId,
            since,
            after,
            HistoryLimits.PageAcrossBooks + 1,
            cancellationToken);

        var page = read.Take(HistoryLimits.PageAcrossBooks).ToList();
        var next = read.Count > HistoryLimits.PageAcrossBooks
            ? new HistoryCursor(page[^1].EndedAt, page[^1].Id)
            : null;

        var found = (await books.FindByIdsAsync([.. page.Select(item => item.BookId).Distinct()], cancellationToken))
            .ToDictionary(book => book.Id);

        var listed = page.Where(item => found.ContainsKey(item.BookId)).ToList();
        var shown = listed.Select(item => item.BookId).Distinct().Select(id => found[id]).ToList();

        return new ListHistoryAcrossBooksOutcome.Listed(listed, shown, next);
    }

    public async Task<RecordEventsOutcome> RecordAsync(
        Listener listener,
        string slug,
        Guid deviceId,
        IReadOnlyList<IncomingEvent> incoming,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new RecordEventsOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null)
        {
            return new RecordEventsOutcome.NoSuchBook();
        }

        var now = clock.GetUtcNow();
        var oldest = now.AddDays(-HistoryLimits.RetentionDays);
        var rejected = new List<Guid>();
        var accepted = new List<ListeningEvent>();

        foreach (var sent in incoming)
        {
            var recorded = sent is { Malformed: false, Kind: { } kind, To: { } to, OccurredAt: { } occurredAt }
                ? ListeningEvent.Record(
                    sent.Id,
                    accountId,
                    book.Id,
                    deviceId,
                    kind,
                    sent.Cause,
                    sent.From,
                    to,
                    occurredAt,
                    sent.EndedAt,
                    sent.DurationSeconds,
                    sent.Revision,
                    now)
                : null;

            if (recorded is null)
            {
                rejected.Add(sent.Id);
            }
            else if (recorded.OccurredAt >= oldest)
            {
                // Older than the retention period: accepted, so the client stops
                // sending it, and not kept, because the pass that forgets would
                // delete it within the hour.
                accepted.Add(recorded);
            }
        }

        if (accepted.Count > 0)
        {
            await store.RecordAsync(accountId, book.Id, accepted, cancellationToken);
        }

        return new RecordEventsOutcome.Recorded(rejected);
    }

    /// <summary>
    /// Empties the listener's history of one book, here and on every device: it
    /// is one store. The position, the notes and the saved book are not this
    /// feature's to touch. Clearing an empty history is the same success.
    /// </summary>
    public async Task<ClearHistoryOutcome> ClearAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new ClearHistoryOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null)
        {
            return new ClearHistoryOutcome.NoSuchBook();
        }

        await store.ClearAsync(accountId, book.Id, clock.GetUtcNow(), cancellationToken);

        return new ClearHistoryOutcome.Cleared();
    }

    /// <summary>
    /// Deletes every event that ended before the retention period, of every
    /// account. Called by the worker, hourly. Returns how many went.
    /// </summary>
    public Task<int> ForgetExpiredAsync(CancellationToken cancellationToken) =>
        store.ForgetOlderThanAsync(clock.GetUtcNow().AddDays(-HistoryLimits.RetentionDays), cancellationToken);
}
