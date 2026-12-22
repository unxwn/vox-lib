using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.Library;
using DomainBook = VoxLib.Model.Book.Book;

namespace VoxLib.Orchestrator.Library;

/// <summary>A saved book with the book it is about, for the wire.</summary>
public sealed record SavedBookEntry(DomainBook Book, DateTimeOffset SavedAt);

/// <summary>What saving a book came to.</summary>
public abstract record SaveOutcome
{
    private SaveOutcome()
    {
    }

    /// <summary>Saved now, or saved before and left as it was.</summary>
    public sealed record Saved : SaveOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : SaveOutcome;

    /// <summary>No listed book with that slug. Nothing is stored.</summary>
    public sealed record NoSuchBook : SaveOutcome;
}

/// <summary>What removing a saved book came to.</summary>
public abstract record RemoveOutcome
{
    private RemoveOutcome()
    {
    }

    /// <summary>
    /// Not saved now, whether or not it was before, and whatever the slug
    /// named. A book that is not listed cannot be resolved, and its save is
    /// kept to return with it (research R2).
    /// </summary>
    public sealed record Removed : RemoveOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : RemoveOutcome;
}

/// <summary>
/// A person's saved books (008 data model, "Saved book"). Books are resolved
/// through <see cref="IBookRepository"/>, which returns listed books only, so a
/// save of an unpublished book is absent from every answer without a filter
/// here, and returns as it was when the book does (FR-026). Who may save what
/// is <see cref="DomainBook.CanBeSavedBy"/>; the account is always the
/// listener's own, taken from the session (FR-022).
/// </summary>
public sealed class PersonalLibrary(
    IBookRepository books,
    ISavedBookStore saves,
    TimeProvider clock)
{
    /// <summary>
    /// The listener's save of the book, or null: nobody signed in, no listed
    /// book with that slug, or not saved.
    /// </summary>
    public async Task<SavedBookEntry?> FindAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return null;
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null)
        {
            return null;
        }

        var saved = await saves.FindAsync(accountId, book.Id, cancellationToken);

        return saved is null ? null : new SavedBookEntry(book, saved.SavedAt);
    }

    /// <summary>
    /// Every listed book the listener has saved, the most recently saved first,
    /// ties broken by slug so the order is total. Sorted here, whatever order
    /// the store returns, because the slug lives on the book.
    /// </summary>
    public async Task<IReadOnlyList<SavedBookEntry>> ListAsync(
        Listener listener,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return [];
        }

        var saved = await saves.ListAsync(accountId, cancellationToken);

        if (saved.Count == 0)
        {
            return [];
        }

        var listed = (await books.FindByIdsAsync([.. saved.Select(save => save.BookId)], cancellationToken))
            .ToDictionary(book => book.Id);

        return
        [
            .. saved
                .Where(save => listed.ContainsKey(save.BookId))
                .Select(save => new SavedBookEntry(listed[save.BookId], save.SavedAt))
                .OrderByDescending(entry => entry.SavedAt)
                .ThenBy(entry => entry.Book.Slug, StringComparer.Ordinal),
        ];
    }

    /// <summary>
    /// Saves the book, at <paramref name="requestedAt"/> when given (the undo of
    /// a removal, 023 research R3), capped at now. A book already saved keeps
    /// its own time, whatever is asked.
    /// </summary>
    public async Task<SaveOutcome> SaveAsync(
        Listener listener,
        string slug,
        DateTimeOffset? requestedAt,
        CancellationToken cancellationToken)
    {
        if (!listener.IsSignedIn)
        {
            return new SaveOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null || !book.CanBeSavedBy(listener))
        {
            return new SaveOutcome.NoSuchBook();
        }

        await saves.AddAsync(SavedBook.For(book, listener, clock.GetUtcNow(), requestedAt), cancellationToken);

        return new SaveOutcome.Saved();
    }

    public async Task<RemoveOutcome> RemoveAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new RemoveOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is not null)
        {
            await saves.RemoveAsync(accountId, book.Id, cancellationToken);
        }

        return new RemoveOutcome.Removed();
    }
}
