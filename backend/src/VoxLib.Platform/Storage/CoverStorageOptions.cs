namespace VoxLib.Platform.Storage;

/// <summary>
/// Where cover storage is and how to reach it.
/// <para>
/// <see cref="PublicBaseUrl"/> is separate from the service address because in
/// production they are genuinely different addresses: writes go to the R2
/// endpoint with credentials, reads come from a public hostname with none.
/// Collapsing them into one would work in development and quietly hand every
/// visitor a credentialed endpoint in production.
/// </para>
/// </summary>
public sealed class CoverStorageOptions : S3StorageOptions
{
    public const string Section = "Covers";

    public CoverStorageOptions() => Bucket = "vox-lib-covers";

    /// <summary>The public address reads come from, with no trailing slash.</summary>
    public string PublicBaseUrl { get; set; } = string.Empty;
}
