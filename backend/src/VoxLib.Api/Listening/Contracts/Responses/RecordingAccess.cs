namespace VoxLib.Api.Listening.Contracts.Responses;

/// <summary>
/// A short-lived address for one chapter's recording. Matches RecordingAccess in
/// specs/005-audio-playback/contracts/listening.yaml.
/// </summary>
/// <param name="Url">
/// A presigned GET. Opaque to the client: it goes into the audio element and is
/// never parsed, stored or logged.
/// </param>
/// <param name="ExpiresInSeconds">
/// Relative rather than a timestamp, so a device whose clock is wrong still
/// refreshes in time.
/// </param>
public sealed record RecordingAccess(string Url, int ExpiresInSeconds);
