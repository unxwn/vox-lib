using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Book;
using VoxLib.Model.Common;
using DomainBook = VoxLib.Model.Book.Book;

namespace VoxLib.Dal.Book;

/// <summary>
/// Reads the catalogue out of PostgreSQL and maps it to the domain. This is the
/// only place data access objects are turned into entities.
/// </summary>
public sealed class BookRepository(VoxLibDbContext database) : IBookRepository
{
    /// <summary>
    /// The escape character for a LIKE pattern. Backslash is PostgreSQL's
    /// default, named here because the pattern below escapes with it explicitly.
    /// </summary>
    private const string PatternEscape = "\\";

    public Task<PagedResult<DomainBook>> ListAsync(
        PageRequest page,
        CancellationToken cancellationToken) =>
        ReadPageAsync(Published(), page, cancellationToken);

    public Task<PagedResult<DomainBook>> SearchAsync(
        string term,
        PageRequest page,
        CancellationToken cancellationToken)
    {
        var pattern = $"%{EscapePattern(term)}%";

        // ILIKE rather than a lowercased comparison: it is the database's own
        // case-insensitive match, so it works for Cyrillic without the
        // application having to know how Ukrainian folds case. The column's
        // collation is deterministic precisely so this stays available.
        var matching = Published()
            .Where(book =>
                EF.Functions.ILike(book.Title, pattern, PatternEscape)
                || book.Credits.Any(credit =>
                    EF.Functions.ILike(credit.Author!.Name, pattern, PatternEscape)));

        return ReadPageAsync(matching, page, cancellationToken);
    }

    public async Task<DomainBook?> FindBySlugAsync(
        string slug,
        CancellationToken cancellationToken)
    {
        var book = await database
            .Books.Where(book =>
                book.Slug == slug && book.PublicationState == PublicationState.Published)
            .Include(book => book.Credits)
            .ThenInclude(credit => credit.Author)
            .Include(book => book.Chapters)
            .AsNoTracking()
            .SingleOrDefaultAsync(cancellationToken);

        // The published filter is in the query rather than applied to the result,
        // so a draft never leaves the database at all. Chapters and authors are
        // put in order by the mapping, which is the one place that decision is
        // made for both the listing and this read.
        return book?.ToDomain();
    }

    public async Task<IReadOnlyList<DomainBook>> FindByIdsAsync(
        IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return [];
        }

        // The same published filter, in the query, and the same includes as
        // FindBySlugAsync, so a book read here is the book its own page reads.
        var books = await Published()
            .Where(book => ids.Contains(book.Id))
            .Include(book => book.Credits)
            .ThenInclude(credit => credit.Author)
            .Include(book => book.Chapters)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return [.. books.Select(book => book.ToDomain())];
    }

    public async Task<IReadOnlyList<DomainBook>> ListRecommendedAsync(
        int limit,
        CancellationToken cancellationToken)
    {
        if (limit <= 0)
        {
            return [];
        }

        // The published filter is in the query, so a marked draft never leaves
        // the database (024 FR-004).
        var found = await Published()
            .Where(book => book.RecommendedPlace != null)
            .OrderBy(book => book.RecommendedPlace)
            .ThenBy(book => book.Slug)
            .Take(limit)
            .Include(book => book.Credits)
            .ThenInclude(credit => credit.Author)
            .Include(book => book.Chapters)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return [.. found.Select(book => book.ToDomain())];
    }

    public async Task<IReadOnlyList<DomainBook>> ListNewestAsync(
        int limit,
        IReadOnlyCollection<Guid> excluding,
        CancellationToken cancellationToken)
    {
        if (limit <= 0)
        {
            return [];
        }

        // Title then slug after the date, because books added in one sync run,
        // as the first four were, share a moment, and the order must not depend
        // on how the database happens to return them (024 R3).
        var found = await Published()
            .Where(book => !excluding.Contains(book.Id))
            .OrderByDescending(book => book.AddedToCatalogue)
            .ThenBy(book => book.Title)
            .ThenBy(book => book.Slug)
            .Take(limit)
            .Include(book => book.Credits)
            .ThenInclude(credit => credit.Author)
            .Include(book => book.Chapters)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return [.. found.Select(book => book.ToDomain())];
    }

    public async Task<IReadOnlyList<string>> SampleTitlesAsync(
        int count,
        CancellationToken cancellationToken)
    {
        if (count <= 0)
        {
            return [];
        }

        // Ordered at random in the database rather than by reading the whole
        // catalogue and shuffling here, so the sample costs one query and stays
        // one query as the catalogue grows.
        return await Published()
            .OrderBy(_ => EF.Functions.Random())
            .Take(count)
            .Select(book => book.Title)
            .AsNoTracking()
            .ToListAsync(cancellationToken);
    }

    private IQueryable<BookDao> Published() =>
        database.Books.Where(book => book.PublicationState == PublicationState.Published);

    /// <summary>
    /// Turns a visitor's term into a literal one.
    /// <para>
    /// A per-cent sign and an underscore are wildcards to LIKE, so a term
    /// containing either would quietly stop being the text the visitor typed:
    /// searching for "%" would match the entire catalogue. FR-013 asks for text
    /// matching, not for a pattern language nobody knew they were writing.
    /// </para>
    /// </summary>
    private static string EscapePattern(string term) =>
        term.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

    /// <summary>
    /// One page of whichever set of books it is given, ordered the one way the
    /// catalogue is ever ordered.
    /// <para>
    /// Shared by the listing and the search rather than written twice, because
    /// the two must agree: the order is by title under the column's Ukrainian
    /// collation and then by slug, and the slug is not decoration. Without it
    /// two books sharing a title are tied, the database may return them in
    /// either order, and paging can then show one twice or not at all.
    /// </para>
    /// </summary>
    private static async Task<PagedResult<DomainBook>> ReadPageAsync(
        IQueryable<BookDao> books,
        PageRequest page,
        CancellationToken cancellationToken)
    {
        var totalCount = await books.CountAsync(cancellationToken);

        var found = await books
            .OrderBy(book => book.Title)
            .ThenBy(book => book.Slug)
            .Skip(page.Skip)
            .Take(page.PageSize)
            .Include(book => book.Credits)
            .ThenInclude(credit => credit.Author)
            .Include(book => book.Chapters)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return new PagedResult<DomainBook>(
            [.. found.Select(book => book.ToDomain())],
            page.Page,
            page.PageSize,
            totalCount);
    }
}
