namespace VoxLib.Model.Library;

/// <summary>
/// Where saved books are kept. Implemented in VoxLib.Dal.
/// </summary>
public interface ISavedBookStore
{
    /// <summary>This account's save of this book, or null when there is none.</summary>
    Task<SavedBook?> FindAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);

    /// <summary>
    /// Every save of this account, newest first. Includes saves of books that
    /// are not listed; the orchestrator drops those when it resolves the books.
    /// </summary>
    Task<IReadOnlyList<SavedBook>> ListAsync(Guid accountId, CancellationToken cancellationToken);

    /// <summary>
    /// Inserts if absent, in one statement, so two tabs saving at once cannot
    /// race into a key violation; an existing save keeps its
    /// <see cref="SavedBook.SavedAt"/> (008 research R1).
    /// </summary>
    Task AddAsync(SavedBook saved, CancellationToken cancellationToken);

    /// <summary>Removes if present. Removing nothing is not an error.</summary>
    Task RemoveAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);
}
