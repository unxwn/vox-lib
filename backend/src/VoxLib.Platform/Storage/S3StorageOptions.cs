namespace VoxLib.Platform.Storage;

/// <summary>
/// Where one S3-compatible bucket is and how to reach it. Covers and audio each
/// have their own section, bucket and credentials, and share this shape.
/// </summary>
public abstract class S3StorageOptions
{
    /// <summary>The endpoint requests go to. Empty disables the storage entirely.</summary>
    public string ServiceUrl { get; set; } = string.Empty;

    public string Bucket { get; set; } = string.Empty;

    public string AccessKey { get; set; } = string.Empty;

    public string SecretKey { get; set; } = string.Empty;

    /// <summary>
    /// True for SeaweedFS, false for R2. Path style puts the bucket in the path
    /// rather than in the hostname, which is what a container-local endpoint
    /// with no wildcard DNS needs.
    /// </summary>
    public bool ForcePathStyle { get; set; }
}
