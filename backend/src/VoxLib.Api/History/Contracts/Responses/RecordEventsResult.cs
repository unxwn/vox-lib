namespace VoxLib.Api.History.Contracts.Responses;

/// <summary>What a delivery came to.</summary>
/// <param name="Rejected">
/// The ids of the events that broke a rule and were not stored. The others were
/// stored, or already were, or were old or cleared and are not kept.
/// </param>
public sealed record RecordEventsResult(IReadOnlyList<Guid> Rejected);
