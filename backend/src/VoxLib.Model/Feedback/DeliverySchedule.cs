namespace VoxLib.Model.Feedback;

/// <summary>
/// When a message is tried again, and when it is given up on or forgotten.
/// The delays follow each failure, so the six attempts span about 32 hours.
/// </summary>
public static class DeliverySchedule
{
    private static readonly TimeSpan[] Delays =
    [
        TimeSpan.FromMinutes(5),
        TimeSpan.FromMinutes(30),
        TimeSpan.FromHours(2),
        TimeSpan.FromHours(6),
        TimeSpan.FromHours(24),
    ];

    /// <summary>
    /// What one attempt may take. MailKit's own default is two minutes, which
    /// would hold a visitor's confirmation for that long whenever the provider
    /// hangs, and that is exactly the outage this feature is built for
    /// (research R1).
    /// </summary>
    public static readonly TimeSpan AttemptBudget = TimeSpan.FromSeconds(10);

    /// <summary>How many due messages one pass takes, so a long outage drains over a few ticks.</summary>
    public const int BatchSize = 20;

    /// <summary>
    /// How long an attempt is held for before another may claim the message:
    /// the request's own first attempt, and each pass of the worker. A pass
    /// sends its messages one after another, so the last of them is still under
    /// the first one's lease when its turn comes: the lease is the whole batch's
    /// worst case, and a minute over for the writes.
    /// </summary>
    public static readonly TimeSpan Lease = (AttemptBudget * BatchSize) + TimeSpan.FromMinutes(1);

    /// <summary>The attempt that fails this many times marks the message undelivered.</summary>
    public const int MaxAttempts = 6;

    public static readonly TimeSpan RetentionPeriod = TimeSpan.FromDays(90);

    /// <summary>
    /// When to try again after <paramref name="attemptsMade"/> attempts, all of
    /// which failed, or null when no attempt is left.
    /// </summary>
    public static DateTimeOffset? NextAttemptAfter(int attemptsMade, DateTimeOffset now) =>
        attemptsMade >= MaxAttempts ? null : now + Delays[attemptsMade - 1];
}
