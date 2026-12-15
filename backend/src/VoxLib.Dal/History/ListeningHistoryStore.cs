using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Book;
using VoxLib.Model.History;

namespace VoxLib.Dal.History;

/// <summary>
/// Listening history in PostgreSQL, many rows per person per book.
/// </summary>
public sealed class ListeningHistoryStore(VoxLibDbContext database, TimeProvider clock)
    : IListeningHistoryStore
{
    public async Task<IReadOnlyList<ListeningEvent>> ListAsync(
        Guid accountId,
        Guid bookId,
        DateTimeOffset since,
        CancellationToken cancellationToken)
    {
        var cutoff = since.ToUniversalTime();

        var rows = await database.ListeningEvents
            .AsNoTracking()
            .Where(row => row.AccountId == accountId && row.BookId == bookId && row.EndedAt >= cutoff)
            .OrderByDescending(row => row.EndedAt)
            .ThenByDescending(row => row.Id)
            .Take(HistoryLimits.MaxPerBook)
            .ToListAsync(cancellationToken);

        return [.. rows.Select(ToDomain)];
    }

    public async Task<IReadOnlyList<ListeningEvent>> ListAcrossBooksAsync(
        Guid accountId,
        DateTimeOffset since,
        HistoryCursor? before,
        int take,
        CancellationToken cancellationToken)
    {
        var cutoff = since.ToUniversalTime();

        // Only published books count, so a withdrawn book's rows stay stored and
        // are not listed (021 contracts/api.md).
        var query = database.ListeningEvents
            .AsNoTracking()
            .Where(row => row.AccountId == accountId && row.EndedAt >= cutoff)
            .Where(row => database.Books.Any(book =>
                book.Id == row.BookId && book.PublicationState == PublicationState.Published));

        if (before is not null)
        {
            // timestamptz accepts only UTC values from Npgsql.
            var endedAt = before.EndedAt.ToUniversalTime();
            var id = before.Id;

            query = query.Where(row => row.EndedAt < endedAt || (row.EndedAt == endedAt && row.Id.CompareTo(id) < 0));
        }

        var rows = await query
            .OrderByDescending(row => row.EndedAt)
            .ThenByDescending(row => row.Id)
            .Take(take)
            .ToListAsync(cancellationToken);

        return [.. rows.Select(ToDomain)];
    }

    /// <summary>
    /// Raw SQL for the reason <c>ListeningPositionStore.SaveIfNewerAsync</c>
    /// gives: EF Core has no upsert, and a read followed by a write would let
    /// two deliveries of one segment interleave (research R8). The <c>WHERE</c>
    /// is the whole of "a higher revision wins": an equal or lower one matches
    /// nothing, so a queue replayed in any order converges, and the account and
    /// the kind must match too, so an id guessed from another account, or
    /// reused for another kind, changes nothing.
    /// </summary>
    public async Task RecordAsync(
        Guid accountId,
        Guid bookId,
        IReadOnlyList<ListeningEvent> events,
        CancellationToken cancellationToken)
    {
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);

        var clearedAt = await database.ListeningHistoryClears
            .AsNoTracking()
            .Where(clear => clear.AccountId == accountId && clear.BookId == bookId)
            .Select(clear => (DateTimeOffset?)clear.ClearedAt)
            .SingleOrDefaultAsync(cancellationToken);
        var receivedAt = clock.GetUtcNow();

        foreach (var item in events)
        {
            // Made before the history was cleared: a device that was offline at
            // the time must not bring it back (research R8).
            if (clearedAt is { } cleared && item.OccurredAt <= cleared)
            {
                continue;
            }

            // timestamptz accepts only UTC values from Npgsql.
            var occurredAt = item.OccurredAt.ToUniversalTime();
            var endedAt = item.EndedAt.ToUniversalTime();
            var kind = Name(item.Kind);
            var cause = item.Cause is { } why ? Name(why) : null;

            await database.Database.ExecuteSqlInterpolatedAsync(
                $"""
                INSERT INTO listening_events
                    (id, account_id, book_id, device_id, kind, cause, from_chapter, from_offset,
                     to_chapter, to_offset, occurred_at, ended_at, duration_seconds, revision, received_at)
                VALUES
                    ({item.Id}, {item.AccountId}, {item.BookId}, {item.DeviceId}, {kind}, {cause},
                     {item.From?.ChapterPosition}, {item.From?.OffsetSeconds},
                     {item.To.ChapterPosition}, {item.To.OffsetSeconds}, {occurredAt}, {endedAt},
                     {item.DurationSeconds}, {item.Revision}, {receivedAt})
                ON CONFLICT (id) DO UPDATE SET
                    to_chapter = EXCLUDED.to_chapter,
                    to_offset = EXCLUDED.to_offset,
                    ended_at = EXCLUDED.ended_at,
                    duration_seconds = EXCLUDED.duration_seconds,
                    revision = EXCLUDED.revision,
                    received_at = EXCLUDED.received_at
                WHERE listening_events.revision < EXCLUDED.revision
                    AND listening_events.account_id = EXCLUDED.account_id
                    AND listening_events.kind = EXCLUDED.kind
                """,
                cancellationToken);
        }

        // The cap: everything beyond the newest MaxPerBook of this person's book.
        await database.Database.ExecuteSqlInterpolatedAsync(
            $"""
            DELETE FROM listening_events
            WHERE account_id = {accountId} AND book_id = {bookId}
                AND id IN (
                    SELECT id FROM listening_events
                    WHERE account_id = {accountId} AND book_id = {bookId}
                    ORDER BY ended_at DESC, id DESC
                    OFFSET {HistoryLimits.MaxPerBook})
            """,
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
    }

    /// <summary>
    /// One transaction, so that no delivery can land between the delete and the
    /// note of when it happened. The upsert is raw SQL for the reason
    /// <see cref="RecordAsync"/> gives; clearing twice moves the time forward and
    /// nothing else.
    /// </summary>
    public async Task ClearAsync(
        Guid accountId,
        Guid bookId,
        DateTimeOffset clearedAt,
        CancellationToken cancellationToken)
    {
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);

        var utc = clearedAt.ToUniversalTime();

        await database.Database.ExecuteSqlInterpolatedAsync(
            $"DELETE FROM listening_events WHERE account_id = {accountId} AND book_id = {bookId}",
            cancellationToken);

        await database.Database.ExecuteSqlInterpolatedAsync(
            $"""
            INSERT INTO listening_history_clears (account_id, book_id, cleared_at)
            VALUES ({accountId}, {bookId}, {utc})
            ON CONFLICT (account_id, book_id) DO UPDATE SET cleared_at = EXCLUDED.cleared_at
            """,
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
    }

    public Task<int> ForgetOlderThanAsync(DateTimeOffset cutoff, CancellationToken cancellationToken)
    {
        var utc = cutoff.ToUniversalTime();

        return database.ListeningEvents
            .Where(row => row.EndedAt < utc)
            .ExecuteDeleteAsync(cancellationToken);
    }

    /// <summary>The camel-case name the wire and the table use: <c>ChapterAdvanced</c> is <c>chapterAdvanced</c>.</summary>
    private static string Name<TEnum>(TEnum value)
        where TEnum : struct, Enum
    {
        var name = value.ToString();

        return char.ToLowerInvariant(name[0]) + name[1..];
    }

    private static ListeningEvent ToDomain(ListeningEventDao row) =>
        new()
        {
            Id = row.Id,
            AccountId = row.AccountId,
            BookId = row.BookId,
            DeviceId = row.DeviceId,
            Kind = Enum.Parse<ListeningEventKind>(row.Kind, ignoreCase: true),
            Cause = row.Cause is null ? null : Enum.Parse<JumpCause>(row.Cause, ignoreCase: true),
            From = row.FromChapter is { } chapter && row.FromOffset is { } offset ? new Place(chapter, offset) : null,
            To = new Place(row.ToChapter, row.ToOffset),
            OccurredAt = row.OccurredAt,
            EndedAt = row.EndedAt,
            DurationSeconds = row.DurationSeconds,
            Revision = row.Revision,
        };
}
