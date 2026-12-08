using VoxLib.Model.History;

namespace VoxLib.Api.History.Contracts.Responses;

/// <summary>
/// One event of the caller's history. Matches an item in
/// specs/012-listening-history/contracts/listening-history.md.
/// </summary>
/// <param name="Id">Made by the client.</param>
/// <param name="Kind">What happened.</param>
/// <param name="Cause">Jumps only.</param>
/// <param name="From">Where it began or was left, when it has one.</param>
/// <param name="To">Where playback was after it.</param>
/// <param name="OccurredAt">When it happened (a segment: when it began).</param>
/// <param name="EndedAt">The sort key: when a segment ended so far; otherwise the same as <c>OccurredAt</c>.</param>
/// <param name="DurationSeconds">Segments only: seconds actually playing.</param>
/// <param name="Revision">0 for instant kinds; a segment's grows with each update.</param>
/// <param name="DeviceId">The device that made it, as that device named itself.</param>
public sealed record ListeningEvent(
    Guid Id,
    ListeningEventKind Kind,
    JumpCause? Cause,
    Place? From,
    Place To,
    DateTimeOffset OccurredAt,
    DateTimeOffset EndedAt,
    int? DurationSeconds,
    int Revision,
    Guid DeviceId);
