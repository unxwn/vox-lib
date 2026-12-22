namespace VoxLib.Model.Listening;

/// <summary>
/// Where one person has got to in one book: a chapter and a point in it. One per
/// person per book (FR-021), and the most recently reached wins (FR-024).
/// </summary>
public sealed class ListeningPosition
{
    /// <summary>From the session, never from the request (FR-027).</summary>
    public required Guid AccountId { get; init; }

    public required Guid BookId { get; init; }

    /// <summary>A chapter of <see cref="BookId"/>.</summary>
    public required Guid ChapterId { get; init; }

    /// <summary>
    /// Never negative, and with no upper bound: the recording's actual length may
    /// differ from the declared one, and the client resolves "beyond the end".
    /// </summary>
    public required TimeSpan Offset { get; init; }

    /// <summary>Set by the client when the last chapter ends (FR-026).</summary>
    public required bool IsFinished { get; init; }

    /// <summary>
    /// When the client reached this position, by its own clock, but never later
    /// than the server's. The comparison key for most recent wins.
    /// </summary>
    public required DateTimeOffset UpdatedAt { get; init; }

    /// <summary>
    /// The device whose save is this position (012 research R10). Null for a
    /// position saved before 012 or by a client that named none.
    /// </summary>
    public Guid? DeviceId { get; init; }

    /// <summary>
    /// True while the person has taken the book off «Продовжити слухати» (023).
    /// The position itself is untouched, so the book page still resumes from it.
    /// Any newer report clears the flag, because playing the book again is the
    /// person asking for it back; <see cref="Record"/> therefore always makes a
    /// position that is shown.
    /// </summary>
    public bool IsHidden { get; init; }

    /// <summary>
    /// A position as a client reports it, with the rules a report has to meet.
    /// <para>
    /// The time is capped at <paramref name="now"/> (research R7). A device whose
    /// clock runs an hour fast would otherwise win every comparison for an hour
    /// and pin the position; capping keeps queued offline reports, which are in
    /// the past, in their proper order.
    /// </para>
    /// </summary>
    public static ListeningPosition Record(
        Guid accountId,
        Guid bookId,
        Guid chapterId,
        TimeSpan offset,
        bool isFinished,
        DateTimeOffset reportedAt,
        DateTimeOffset now,
        Guid? deviceId)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(offset, TimeSpan.Zero);

        return new ListeningPosition
        {
            AccountId = accountId,
            BookId = bookId,
            ChapterId = chapterId,
            Offset = offset,
            IsFinished = isFinished,
            UpdatedAt = (reportedAt > now ? now : reportedAt).ToUniversalTime(),
            DeviceId = deviceId,
        };
    }
}
