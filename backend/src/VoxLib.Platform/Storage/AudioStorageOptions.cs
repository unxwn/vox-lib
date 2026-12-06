namespace VoxLib.Platform.Storage;

/// <summary>
/// Where audio storage is and how to reach it. There is no public address, unlike
/// covers: the bucket is private, and R2 honours a signed URL only on its S3
/// endpoint, so the address that signs is the address the browser fetches.
/// </summary>
public sealed class AudioStorageOptions : S3StorageOptions
{
    public const string Section = "Audio";

    public AudioStorageOptions() => Bucket = "vox-lib-audio";
}
