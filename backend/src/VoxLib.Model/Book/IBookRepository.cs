using VoxLib.Model.Common;

namespace VoxLib.Model.Book;

/// <summary>
/// Reads published books. Implemented in VoxLib.Dal. Only published books are
/// ever returned, so an unpublished book behaves exactly as if it did not exist.
/// </summary>
public interface IBookRepository
{
    /// <summary>
    /// One page of published books, ordered by title under Ukrainian collation
    /// and settled by slug so the order is total and paging never repeats or
    /// skips a book.
    /// </summary>
    Task<PagedResult<Book>> ListAsync(PageRequest page, CancellationToken cancellationToken);

    /// <summary>
    /// One page of published books whose title or author name contains
    /// <paramref name="term"/>, matched without regard to letter case, in the
    /// same order as <see cref="ListAsync"/>.
    /// </summary>
    Task<PagedResult<Book>> SearchAsync(
        string term,
        PageRequest page,
        CancellationToken cancellationToken);

    /// <summary>
    /// The published book with this slug, with its chapters in position order,
    /// or null when no published book has it.
    /// </summary>
    Task<Book?> FindBySlugAsync(string slug, CancellationToken cancellationToken);

    /// <summary>
    /// The published books among these ids, with authors and chapters loaded
    /// as <see cref="FindBySlugAsync"/> loads them. Ids of books that are not
    /// published, or do not exist, are left out. The order is not defined.
    /// </summary>
    Task<IReadOnlyList<Book>> FindByIdsAsync(
        IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken);

    /// <summary>
    /// The published books the owner has marked, ordered by their place and then
    /// by slug, at most <paramref name="limit"/>, with authors and chapters
    /// loaded as <see cref="ListAsync"/> loads them. A limit of 0 or less is an
    /// empty list (024 FR-002, FR-004).
    /// </summary>
    Task<IReadOnlyList<Book>> ListRecommendedAsync(int limit, CancellationToken cancellationToken);

    /// <summary>
    /// The published books not among <paramref name="excluding"/>, newest
    /// addition to the catalogue first, then by title and slug so the order is
    /// total, at most <paramref name="limit"/>. A limit of 0 or less is an empty
    /// list (024 FR-006, FR-007).
    /// </summary>
    Task<IReadOnlyList<Book>> ListNewestAsync(
        int limit,
        IReadOnlyCollection<Guid> excluding,
        CancellationToken cancellationToken);

    /// <summary>
    /// A small random sample of published titles, for the search suggestions.
    /// Titles come back verbatim, because a suggestion that has been edited is
    /// no longer guaranteed to find anything.
    /// </summary>
    Task<IReadOnlyList<string>> SampleTitlesAsync(int count, CancellationToken cancellationToken);
}
