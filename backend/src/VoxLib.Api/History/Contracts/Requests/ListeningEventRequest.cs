namespace VoxLib.Api.History.Contracts.Requests;

/// <summary>
/// One event as the client delivers it. Matches the event in
/// specs/012-listening-history/contracts/listening-history.md. Every field is
/// nullable and <c>Kind</c> and <c>Cause</c> are strings, so that a missing
/// field or an unknown name rejects this event alone instead of the whole batch.
/// </summary>
/// <param name="Id">A uuid made by the client, stable for the event's life. A string, so that an event whose id is not one is skipped rather than failing the batch.</param>
/// <param name="Kind">segment, pause, jump, chapterAdvanced, timerStop or continued.</param>
/// <param name="Cause">Jumps only: note, chapter, slider, history, back or forward.</param>
/// <param name="From">Where it began or was left.</param>
/// <param name="To">Where playback was after it.</param>
/// <param name="OccurredAt">When it happened, by the client's clock; a segment: when it began.</param>
/// <param name="EndedAt">A segment: when it ended so far. Other kinds omit it or repeat <c>OccurredAt</c>.</param>
/// <param name="DurationSeconds">Segments only: seconds actually playing.</param>
/// <param name="Revision">0 when omitted; a segment's grows with each update of it.</param>
public sealed record ListeningEventRequest(
    string? Id,
    string? Kind,
    string? Cause,
    PlaceRequest? From,
    PlaceRequest? To,
    DateTimeOffset? OccurredAt,
    DateTimeOffset? EndedAt,
    int? DurationSeconds,
    int? Revision);
