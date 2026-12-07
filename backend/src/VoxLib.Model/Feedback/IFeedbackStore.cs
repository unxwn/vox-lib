namespace VoxLib.Model.Feedback;

/// <summary>
/// Where feedback messages are kept. Implemented in VoxLib.Dal.
/// </summary>
public interface IFeedbackStore
{
    Task AddAsync(FeedbackMessage message, CancellationToken cancellationToken);

    /// <summary>
    /// Takes up to <paramref name="batchSize"/> pending messages that are due,
    /// oldest first, and moves each one's next attempt to
    /// <paramref name="now"/> plus <paramref name="lease"/>, so that nobody else
    /// claims it meanwhile. One statement, so two callers cannot take the same
    /// message (research R2).
    /// </summary>
    Task<IReadOnlyList<FeedbackMessage>> ClaimDueAsync(
        DateTimeOffset now,
        TimeSpan lease,
        int batchSize,
        CancellationToken cancellationToken);

    /// <summary>
    /// Writes the four delivery columns of this message and nothing else, but
    /// only while the row still holds the claim this caller took, that is while
    /// its next attempt is still <paramref name="claimedUntil"/>. A caller whose
    /// lease ran out and whose message another has since claimed, sent or given
    /// up on writes nothing. Returns whether the row was written.
    /// </summary>
    Task<bool> SaveDeliveryAsync(
        FeedbackMessage message,
        DateTimeOffset? claimedUntil,
        CancellationToken cancellationToken);

    /// <summary>Deletes every message received before the cutoff, in any state. Returns how many.</summary>
    Task<int> DeleteReceivedBeforeAsync(DateTimeOffset cutoff, CancellationToken cancellationToken);
}
