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
    /// <exception cref="InvalidOperationException">The listener may not save this book.</exception>
    public static SavedBook For(BookEntity book, Listener listener, DateTimeOffset now)
    {
        if (!book.CanBeSavedBy(listener) || listener.AccountId is not { } accountId)
        {
            throw new InvalidOperationException($"The book '{book.Slug}' cannot be saved by this listener.");
        }

        return new SavedBook
        {
            AccountId = accountId,
            BookId = book.Id,
            SavedAt = now.ToUniversalTime(),
        };
    }
}
