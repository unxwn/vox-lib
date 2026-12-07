using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Feedback;

namespace VoxLib.Dal.Feedback;

/// <summary>
/// Feedback messages in PostgreSQL.
/// </summary>
public sealed class FeedbackStore(VoxLibDbContext database) : IFeedbackStore
{
    public async Task AddAsync(FeedbackMessage message, CancellationToken cancellationToken)
    {
        database.FeedbackMessages.Add(FeedbackMessageDao.FromDomain(message));
        await database.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// One statement, so that two callers (the request and the worker, or two
    /// instances) cannot take the same message. <c>SKIP LOCKED</c> keeps them from
    /// waiting on each other. The rows come back as they are after the lease is
    /// written (research R2).
    /// </summary>
    public async Task<IReadOnlyList<FeedbackMessage>> ClaimDueAsync(
        DateTimeOffset now,
        TimeSpan lease,
        int batchSize,
        CancellationToken cancellationToken)
    {
        var leaseEnd = (now + lease).ToUniversalTime();
        var due = now.ToUniversalTime();

        var rows = await database.FeedbackMessages
            .FromSqlInterpolated(
                $"""
                UPDATE feedback_messages
                   SET next_attempt_at = {leaseEnd}
                 WHERE id IN (SELECT id FROM feedback_messages
                               WHERE delivery_state = 'Pending' AND next_attempt_at <= {due}
                               ORDER BY next_attempt_at
                               LIMIT {batchSize}
                               FOR UPDATE SKIP LOCKED)
                RETURNING *
                """)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return [.. rows.Select(row => row.ToDomain())];
    }

    public async Task SaveDeliveryAsync(
        FeedbackMessage message,
        CancellationToken cancellationToken)
    {
        await database.FeedbackMessages
            .Where(row => row.Id == message.Id)
            .ExecuteUpdateAsync(
                set => set
                    .SetProperty(row => row.DeliveryState, message.DeliveryState)
                    .SetProperty(row => row.DeliveryAttempts, message.DeliveryAttempts)
                    .SetProperty(row => row.NextAttemptAt, message.NextAttemptAt)
                    .SetProperty(row => row.SentAt, message.SentAt),
                cancellationToken);
    }

    public Task<int> DeleteReceivedBeforeAsync(
        DateTimeOffset cutoff,
        CancellationToken cancellationToken) =>
        database.FeedbackMessages
            .Where(row => row.ReceivedAt < cutoff)
            .ExecuteDeleteAsync(cancellationToken);
}
