using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Listening;

namespace VoxLib.Dal.Listening;

/// <summary>
/// Listening positions in PostgreSQL, one row per person per book.
/// </summary>
public sealed class ListeningPositionStore(VoxLibDbContext database, TimeProvider clock)
    : IListeningPositionStore
{
    public async Task<ListeningPosition?> FindAsync(
        Guid accountId,
        Guid bookId,
        CancellationToken cancellationToken)
    {
        var row = await database.ListeningPositions
            .AsNoTracking()
            .SingleOrDefaultAsync(
                position => position.AccountId == accountId && position.BookId == bookId,
                cancellationToken);

        return row is null ? null : ToDomain(row);
    }

    public async Task<IReadOnlyList<ListeningPosition>> ListAsync(
        Guid accountId,
        CancellationToken cancellationToken)
    {
        var rows = await database.ListeningPositions
            .AsNoTracking()
            .Where(position => position.AccountId == accountId)
            .OrderByDescending(position => position.UpdatedAt)
            .ToListAsync(cancellationToken);

        return [.. rows.Select(ToDomain)];
    }

    /// <summary>
    /// Raw SQL because EF Core has no upsert, and one statement because a read
    /// followed by a write would let two devices saving at once interleave
    /// (research R7). The <c>WHERE</c> on the update is the whole of most recent
    /// wins: an older or equal report matches nothing and changes nothing, so a
    /// queue of offline reports replayed in any order converges (FR-023, FR-024).
    /// </summary>
    public async Task SaveIfNewerAsync(
        ListeningPosition position,
        CancellationToken cancellationToken)
    {
        // timestamptz accepts only UTC values from Npgsql.
        var updatedAt = position.UpdatedAt.ToUniversalTime();
        var receivedAt = clock.GetUtcNow();

        // "offset" is a reserved word in PostgreSQL, hence the quotes.
        await database.Database.ExecuteSqlInterpolatedAsync(
            $"""
            INSERT INTO listening_positions
                (account_id, book_id, chapter_id, "offset", is_finished, updated_at, received_at, device_id)
            VALUES
                ({position.AccountId}, {position.BookId}, {position.ChapterId}, {position.Offset},
                 {position.IsFinished}, {updatedAt}, {receivedAt}, {position.DeviceId})
            ON CONFLICT (account_id, book_id) DO UPDATE SET
                chapter_id = EXCLUDED.chapter_id,
                "offset" = EXCLUDED."offset",
                is_finished = EXCLUDED.is_finished,
                updated_at = EXCLUDED.updated_at,
                received_at = EXCLUDED.received_at,
                device_id = EXCLUDED.device_id
            WHERE listening_positions.updated_at < EXCLUDED.updated_at
            """,
            cancellationToken);
    }

    private static ListeningPosition ToDomain(ListeningPositionDao row) =>
        new()
        {
            AccountId = row.AccountId,
            BookId = row.BookId,
            ChapterId = row.ChapterId,
            Offset = row.Offset,
            IsFinished = row.IsFinished,
            UpdatedAt = row.UpdatedAt,
            DeviceId = row.DeviceId,
        };
}
