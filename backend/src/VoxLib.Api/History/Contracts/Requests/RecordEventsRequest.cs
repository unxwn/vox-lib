namespace VoxLib.Api.History.Contracts.Requests;

/// <summary>
/// A delivery of one to a hundred events on one book, from one device. The
/// device id is a string so that one that is not a uuid is answered as a
/// validation problem naming it, rather than as a body that could not be read.
/// </summary>
/// <param name="DeviceId">This browser's random id for the signed-in account (012 research R9).</param>
/// <param name="Events">One to <c>HistoryLimits.MaxPerBatch</c> events.</param>
public sealed record RecordEventsRequest(string? DeviceId, IReadOnlyList<ListeningEventRequest?>? Events);
