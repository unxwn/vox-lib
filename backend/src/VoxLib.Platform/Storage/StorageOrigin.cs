namespace VoxLib.Platform.Storage;

/// <summary>
/// The origin (scheme, host and port) a browser fetches this bucket's objects
/// from, for a content policy to name.
/// <para>
/// Not the configured service address: with path style off, which is how R2 is
/// configured in production, the bucket is part of the host name
/// (<c>https://vox-lib-audio.account.r2.cloudflarestorage.com</c>), and a
/// policy naming the bare service address would block every recording. It is
/// taken from an address the SDK signs for a placeholder key, so it cannot
/// disagree with the addresses the application hands out. Nothing is sent.
/// </para>
/// </summary>
public static class StorageOrigin
{
    public static string Of(S3StorageOptions options)
    {
        using var bucket = new S3Bucket(options);

        return bucket.IsConfigured
            ? bucket.SignedGetUrl("origin", TimeSpan.FromMinutes(1)).GetLeftPart(UriPartial.Authority)
            : string.Empty;
    }
}
