using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.Listening;
using DomainBook = VoxLib.Model.Book.Book;

namespace VoxLib.Orchestrator.Listening;

/// <summary>
/// A listening position as the wire names it: the chapter by its one-based
/// position in the book, not by its identity.
/// </summary>
public sealed record PositionInBook(
    int ChapterPosition,
    TimeSpan Offset,
    bool IsFinished,
    DateTimeOffset UpdatedAt,
    Guid? DeviceId);

/// <summary>A position with the book it is in, for the collection of positions.</summary>
public sealed record BookInProgress(DomainBook Book, PositionInBook Position);

/// <summary>What reporting a position came to.</summary>
public abstract record PositionReportOutcome
{
    private PositionReportOutcome()
    {
    }

    /// <summary>Stored, or superseded by a more recent one. The caller cannot act on the difference.</summary>
    public sealed record Accepted : PositionReportOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : PositionReportOutcome;

    /// <summary>No listed book with that slug, or none with a recording to listen to.</summary>
    public sealed record NoSuchBook : PositionReportOutcome;

    /// <summary>The book has no chapter at that position.</summary>
    public sealed record NoSuchChapter : PositionReportOutcome;

    /// <summary>
    /// Finished at a chapter that is not the book's last. Only the last chapter
    /// ending finishes a book (FR-026).
    /// </summary>
    public sealed record FinishedBeforeLastChapter : PositionReportOutcome;
}

/// <summary>
/// Reads and records where a listener has got to in a book. The rules around the
/// store live here: only a listed book with a recording has a position, the
/// chapter must be one of that book's, only its last chapter can finish it, and
/// the reported time is capped by
/// <see cref="ListeningPosition.Record"/>. The account is always the listener's
/// own, taken from the session (FR-027).
/// </summary>
public sealed class ListeningProgress(
    IBookRepository books,
    IListeningPositionStore positions,
    TimeProvider clock)
{
    /// <summary>
    /// The listener's position in the book, or null when there is none to offer:
    /// nobody signed in, no listed book with that slug, a book with no recording,
    /// nothing saved, or a saved chapter the book no longer lists.
    /// </summary>
    public async Task<PositionInBook?> ReadAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return null;
        }

        // Through the repository, which returns listed books only, so a
        // position in an unpublished book is hidden rather than offered. So is
        // one in a book that has lost its recording: there is nothing to continue.
        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null || !book.HasRecording)
        {
            return null;
        }

        var position = await positions.FindAsync(accountId, book.Id, cancellationToken);
        var chapter = position is null
            ? null
            : book.Chapters.FirstOrDefault(chapter => chapter.Id == position.ChapterId);

        return position is null || chapter is null
            ? null
            : new PositionInBook(
                chapter.Position,
                position.Offset,
                position.IsFinished,
                position.UpdatedAt,
                position.DeviceId);
    }

    /// <summary>
    /// The listener's positions with their books (008 research R3), in the
    /// steps of 008 data-model.md, in this order: only the positions
    /// <see cref="ReadAsync"/> would offer one by one (a listed book, with a
    /// recording, at a chapter it still has); then the <paramref name="finished"/>
    /// filter when given; then most recently updated first, ties broken by
    /// slug; then <paramref name="limit"/> when given. Hiding comes before the
    /// limit, so a hidden position never takes a place under it.
    /// </summary>
    public async Task<IReadOnlyList<BookInProgress>> ListAsync(
        Listener listener,
        bool? finished,
        int? limit,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return [];
        }

        var stored = await positions.ListAsync(accountId, cancellationToken);

        if (stored.Count == 0)
        {
            return [];
        }

        var listed = (await books.FindByIdsAsync([.. stored.Select(position => position.BookId)], cancellationToken))
            .ToDictionary(book => book.Id);

        var offered = stored
            .Select(position => listed.TryGetValue(position.BookId, out var book) && book.HasRecording
                ? ToEntry(book, position)
                : null)
            .OfType<BookInProgress>()
            .Where(entry => finished is null || entry.Position.IsFinished == finished)
            .OrderByDescending(entry => entry.Position.UpdatedAt)
            .ThenBy(entry => entry.Book.Slug, StringComparer.Ordinal);

        return [.. limit is { } count ? offered.Take(count) : offered];
    }

    /// <summary>The position as the wire names it, or null when its chapter is gone.</summary>
    private static BookInProgress? ToEntry(DomainBook book, ListeningPosition position)
    {
        var chapter = book.Chapters.FirstOrDefault(chapter => chapter.Id == position.ChapterId);

        return chapter is null
            ? null
            : new BookInProgress(
                book,
                new PositionInBook(
                    chapter.Position,
                    position.Offset,
                    position.IsFinished,
                    position.UpdatedAt,
                    position.DeviceId));
    }

    public async Task<PositionReportOutcome> RecordAsync(
        Listener listener,
        string slug,
        int chapterPosition,
        TimeSpan offset,
        bool isFinished,
        DateTimeOffset reportedAt,
        Guid? deviceId,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new PositionReportOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        // Nobody can have listened to a book with no recording, so a position
        // in one is not stored.
        if (book is null || !book.HasRecording)
        {
            return new PositionReportOutcome.NoSuchBook();
        }

        var chapter = book.Chapters.FirstOrDefault(chapter => chapter.Position == chapterPosition);

        if (chapter is null)
        {
            return new PositionReportOutcome.NoSuchChapter();
        }

        if (isFinished && chapter.Position != book.Chapters.Max(static chapter => chapter.Position))
        {
            return new PositionReportOutcome.FinishedBeforeLastChapter();
        }

        var position = ListeningPosition.Record(
            accountId,
            book.Id,
            chapter.Id,
            offset,
            isFinished,
            reportedAt,
            clock.GetUtcNow(),
            deviceId);

        await positions.SaveIfNewerAsync(position, cancellationToken);

        return new PositionReportOutcome.Accepted();
    }
}
