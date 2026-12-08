namespace VoxLib.Model.History;

/// <summary>
/// One thing that happened while one person listened to one book (012 data
/// model, "ListeningEvent"). Made only through <see cref="Record"/>, which
/// holds the rules, so no caller can store an event the rules refuse.
/// </summary>
public sealed class ListeningEvent
{
    /// <summary>Made by the client and stable for the event's life, so a delivery can be repeated safely.</summary>
    public required Guid Id { get; init; }

    /// <summary>From the session, never from the request.</summary>
    public required Guid AccountId { get; init; }

    public required Guid BookId { get; init; }

    /// <summary>The device that made it. Not a row anywhere: it only says same or different.</summary>
    public required Guid DeviceId { get; init; }

    public required ListeningEventKind Kind { get; init; }

    /// <summary>Jumps only.</summary>
    public JumpCause? Cause { get; init; }

    /// <summary>The place where it began or was left. Segments and jumps; continuations when known.</summary>
    public Place? From { get; init; }

    /// <summary>The place playback was at after it.</summary>
    public required Place To { get; init; }

    /// <summary>When it happened (a segment: when it began).</summary>
    public required DateTimeOffset OccurredAt { get; init; }

    /// <summary>
    /// A segment: when it ended so far. Every other kind: equal to
    /// <see cref="OccurredAt"/>. The sort key.
    /// </summary>
    public required DateTimeOffset EndedAt { get; init; }

    /// <summary>Segments only: seconds actually playing.</summary>
    public int? DurationSeconds { get; init; }

    /// <summary>0 for instant kinds; a segment's grows with every update of it.</summary>
    public required int Revision { get; init; }

    /// <summary>
    /// An event as a client reports it, or null when it breaks a rule of its
    /// kind. Times are capped at <paramref name="now"/> (as
    /// <c>ListeningPosition.Record</c> caps its own): a device whose clock runs
    /// fast must not sort above everything else.
    /// </summary>
    public static ListeningEvent? Record(
        Guid id,
        Guid accountId,
        Guid bookId,
        Guid deviceId,
        ListeningEventKind kind,
        JumpCause? cause,
        Place? from,
        Place to,
        DateTimeOffset occurredAt,
        DateTimeOffset? endedAt,
        int? durationSeconds,
        int revision,
        DateTimeOffset now)
    {
        if (revision < 0 || !IsPlace(to) || (from is { } start && !IsPlace(start)))
        {
            return null;
        }

        var cappedOccurredAt = Capped(occurredAt, now);
        DateTimeOffset cappedEndedAt;

        switch (kind)
        {
            case ListeningEventKind.Segment:
                if (from is null
                    || cause is not null
                    || endedAt is not { } segmentEnd
                    || segmentEnd < occurredAt
                    || durationSeconds is not (>= 0 and <= HistoryLimits.MaxSegmentSeconds))
                {
                    return null;
                }

                cappedEndedAt = Capped(segmentEnd, now);
                break;

            case ListeningEventKind.Jump:
                if (from is null || cause is null || durationSeconds is not null)
                {
                    return null;
                }

                cappedEndedAt = cappedOccurredAt;
                break;

            case ListeningEventKind.Continued:
                if (cause is not null || durationSeconds is not null)
                {
                    return null;
                }

                cappedEndedAt = cappedOccurredAt;
                break;

            case ListeningEventKind.Pause:
            case ListeningEventKind.TimerStop:
            case ListeningEventKind.ChapterAdvanced:
                if (from is not null || cause is not null || durationSeconds is not null)
                {
                    return null;
                }

                cappedEndedAt = cappedOccurredAt;
                break;

            default:
                return null;
        }

        // An instant kind may omit endedAt or repeat occurredAt, nothing else.
        if (kind != ListeningEventKind.Segment && endedAt is { } given && given != occurredAt)
        {
            return null;
        }

        return new ListeningEvent
        {
            Id = id,
            AccountId = accountId,
            BookId = bookId,
            DeviceId = deviceId,
            Kind = kind,
            Cause = cause,
            From = from,
            To = to,
            OccurredAt = cappedOccurredAt,
            EndedAt = cappedEndedAt,
            DurationSeconds = durationSeconds,
            Revision = revision,
        };
    }

    private static bool IsPlace(Place place) => place.ChapterPosition >= 1 && place.OffsetSeconds >= 0;

    private static DateTimeOffset Capped(DateTimeOffset time, DateTimeOffset now) =>
        (time > now ? now : time).ToUniversalTime();
}
