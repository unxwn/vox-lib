namespace VoxLib.Model.Listening;

/// <summary>
/// A short-lived address for one chapter's recording. Issued per request, never
/// stored, and never logged with its query string, because the query string is
/// the credential.
/// </summary>
/// <param name="Url">A presigned GET for exactly one recording.</param>
/// <param name="ValidFor">How long from now the address works.</param>
public sealed record RecordingGrant(Uri Url, TimeSpan ValidFor)
{
    /// <summary>FR-010. The ceiling, and the value used.</summary>
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(15);
}
