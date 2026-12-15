namespace VoxLib.Model.Notes;

/// <summary>
/// Where notes are kept. Implemented in VoxLib.Dal. Every read and write is
/// scoped to an account, so a note id alone never reaches another person's note.
/// </summary>
public interface INoteStore
{
    /// <summary>
    /// This account's notes on this book in book order: chapter position, then
    /// moment, then the time they were written.
    /// </summary>
    Task<IReadOnlyList<BookNote>> ListAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);

    /// <summary>
    /// The published books on which this account holds notes, the book whose
    /// newest note changed last first and then by book id, skipping
    /// <paramref name="skip"/> and taking at most <paramref name="take"/>
    /// (021 R8).
    /// </summary>
    Task<IReadOnlyList<BookWithNotes>> ListBooksWithNotesAsync(
        Guid accountId,
        int skip,
        int take,
        CancellationToken cancellationToken);

    /// <summary>
    /// This account's notes on these books, each book's in the order
    /// <see cref="ListAsync"/> gives for one book.
    /// </summary>
    Task<IReadOnlyList<BookNote>> ListForBooksAsync(
        Guid accountId,
        IReadOnlyCollection<Guid> bookIds,
        CancellationToken cancellationToken);

    /// <summary>This account's note with this id, or null when there is none.</summary>
    Task<BookNote?> FindAsync(Guid accountId, Guid noteId, CancellationToken cancellationToken);

    /// <summary>How many notes this account holds on this book.</summary>
    Task<int> CountAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);

    Task AddAsync(BookNote note, CancellationToken cancellationToken);

    /// <summary>
    /// Replaces the chapter, the moment, the text and the time of the change,
    /// nothing else. Returns the note as it is now, or null when this account
    /// has no such note.
    /// </summary>
    Task<BookNote?> UpdateAsync(
        Guid accountId,
        Guid noteId,
        Guid chapterId,
        int offsetSeconds,
        string text,
        DateTimeOffset updatedAt,
        CancellationToken cancellationToken);

    /// <summary>Removes if present, from this account and this book only. Removing nothing is not an error.</summary>
    Task RemoveAsync(Guid accountId, Guid bookId, Guid noteId, CancellationToken cancellationToken);
}
