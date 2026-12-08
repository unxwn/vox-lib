namespace VoxLib.Api.History.Contracts.Responses;

/// <summary>
/// The caller's history of one book, newest first by when each event ended,
/// then by id. At most 500, none older than 90 days. Not paged.
/// </summary>
public sealed record ListeningHistory(IReadOnlyList<ListeningEvent> Items);
