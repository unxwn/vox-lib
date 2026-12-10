using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using VoxLib.Model.Storage;

namespace VoxLib.Platform.Storage;

/// <summary>
/// Audio storage over the S3 API, on a private bucket: SeaweedFS in development,
/// Cloudflare R2 in production.
/// Contract: specs/005-audio-playback/contracts/audio-storage.md.
/// </summary>
public sealed class S3AudioStorage : IAudioStorage, IDisposable
{
    /// <summary>
    /// Keeps chapters out of the browser's HTTP cache (FR-013). A signed URL
    /// expires in minutes, so a cached copy could only ever be replayed.
    /// </summary>
    private const string NoStore = "no-store";

    private readonly S3Bucket _bucket;

    public S3AudioStorage(
        IOptions<AudioStorageOptions> options,
        ILogger<S3AudioStorage> logger)
    {
        _bucket = new S3Bucket(options.Value);

        if (!_bucket.IsConfigured)
        {
            logger.LogWarning(
                "Audio storage has no ServiceUrl configured. Recordings will not be "
                    + "stored, and no book can be listened to.");
        }
    }

    public bool IsConfigured => _bucket.IsConfigured;

    /// <summary>The key is passed through untouched: it is opaque here too.</summary>
    public Uri SignedUrl(string recordingKey, TimeSpan lifetime) =>
        _bucket.SignedGetUrl(recordingKey, lifetime);

    public Task<DateTimeOffset?> StoredAtAsync(string recordingKey, CancellationToken cancellationToken) =>
        _bucket.StoredAtAsync(recordingKey, cancellationToken);

    public Task PutAsync(
        string recordingKey,
        Stream content,
        string contentType,
        CancellationToken cancellationToken) =>
        _bucket.PutAsync(recordingKey, content, contentType, NoStore, metadata: null, cancellationToken);

    public void Dispose() => _bucket.Dispose();
}
