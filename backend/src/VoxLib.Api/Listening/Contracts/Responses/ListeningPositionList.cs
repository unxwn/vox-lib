namespace VoxLib.Api.Listening.Contracts.Responses;

/// <summary>
/// The caller's listening positions with their books, most recently updated
/// first. Matches ListeningPositionList in
/// specs/008-personal-library/contracts/library.yaml.
/// </summary>
public sealed record ListeningPositionList(IReadOnlyList<ListeningPositionEntry> Items);
