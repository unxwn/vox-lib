using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Library;

namespace VoxLib.Dal.Library;

/// <summary>
/// Saved books in PostgreSQL, one row per person per book.
/// </summary>
public sealed class SavedBookStore(VoxLibDbContext database) : ISavedBookStore
{
    public async Task<SavedBook?> FindAsync(
        Guid accountId,
        Guid bookId,
        CancellationToken cancellationToken)
    {
        var row = await database.SavedBooks
            .AsNoTracking()
            .SingleOrDefaultAsync(
                saved => saved.AccountId == accountId && saved.BookId == bookId,
                cancellationToken);

        return row is null ? null : ToDomain(row);
    }

    public async Task<IReadOnlyList<SavedBook>> ListAsync(
        Guid accountId,
        CancellationToken cancellationToken)
    {
        var rows = await database.SavedBooks
            .AsNoTracking()
            .Where(saved => saved.AccountId == accountId)
            .OrderByDescending(saved => saved.SavedAt)
            .ThenBy(saved => saved.BookId)
            .ToListAsync(cancellationToken);

        return [.. rows.Select(ToDomain)];
    }

    /// <summary>
    /// Raw SQL because EF Core has no insert-if-absent, and one statement
    /// because a read followed by a write would let two tabs saving the same
    /// book at once both insert (research R1). <c>DO NOTHING</c> is what keeps
    /// the first <c>saved_at</c> (FR-029).
    /// </summary>
    public async Task AddAsync(SavedBook saved, CancellationToken cancellationToken)
    {
        // timestamptz accepts only UTC values from Npgsql.
        var savedAt = saved.SavedAt.ToUniversalTime();

        await database.Database.ExecuteSqlInterpolatedAsync(
            $"""
            INSERT INTO saved_books (account_id, book_id, saved_at)
            VALUES ({saved.AccountId}, {saved.BookId}, {savedAt})
            ON CONFLICT (account_id, book_id) DO NOTHING
            """,
            cancellationToken);
    }

    public Task RemoveAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken) =>
        database.SavedBooks
            .Where(saved => saved.AccountId == accountId && saved.BookId == bookId)
            .ExecuteDeleteAsync(cancellationToken);

    private static SavedBook ToDomain(SavedBookDao row) =>
        new()
        {
            AccountId = row.AccountId,
            BookId = row.BookId,
            SavedAt = row.SavedAt,
        };
}
