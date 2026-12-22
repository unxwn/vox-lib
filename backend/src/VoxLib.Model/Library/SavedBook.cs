using VoxLib.Model.Account;
using BookEntity = VoxLib.Model.Book.Book;

namespace VoxLib.Model.Library;

/// <summary>
/// One book a person has kept in their library (008). At most one per person
/// per book; saving again keeps the first one.
/// </summary>
public sealed class SavedBook
{
    /// <summary>From the session, never from the request (FR-022).</summary>
    public required Guid AccountId { get; init; }

    /// <summary>A book that was listed when it was saved.</summary>
    public required Guid BookId { get; init; }

    /// <summary>
    /// The server's time of the first save. A repeated save keeps it (FR-029),
    /// so the library's order does not change under a person who presses twice.
    /// </summary>
    public required DateTimeOffset SavedAt { get; init; }

    /// <summary>
    /// A save of <paramref name="book"/> by <paramref name="listener"/>, made
    /// only when <see cref="BookEntity.CanBeSavedBy"/> allows it, so no caller
    /// can store a save the rule refuses.
    /// </summary>
    /// <param name="requestedAt">
    /// When the person first saved it, for the undo of a removal (023); see
    /// <see cref="Record"/>. Null for a plain save.
    /// </param>
    /// <exception cref="InvalidOperationException">The listener may not save this book.</exception>
    public static SavedBook For(
        BookEntity book,
        Listener listener,
        DateTimeOffset now,
        DateTimeOffset? requestedAt = null)
    {
        if (!book.CanBeSavedBy(listener) || listener.AccountId is not { } accountId)
        {
            throw new InvalidOperationException($"The book '{book.Slug}' cannot be saved by this listener.");
        }

        return Record(accountId, book.Id, requestedAt, now);
    }

    /// <summary>
    /// A save with the rules a requested time has to meet. The time is
    /// <paramref name="requestedAt"/> when given and not later than
    /// <paramref name="now"/>, otherwise <paramref name="now"/>: the undo of a
    /// removal puts the book back at the place it had in «Збережені» (023
    /// research R3), and a time in the future is capped, as
    /// <see cref="Listening.ListeningPosition.Record"/> caps a reported one,
    /// rather than pinning the book to the top.
    /// </summary>
    public static SavedBook Record(
        Guid accountId,
        Guid bookId,
        DateTimeOffset? requestedAt,
        DateTimeOffset now) =>
        new()
        {
            AccountId = accountId,
            BookId = bookId,
            SavedAt = (requestedAt is { } at && at < now ? at : now).ToUniversalTime(),
        };
}
