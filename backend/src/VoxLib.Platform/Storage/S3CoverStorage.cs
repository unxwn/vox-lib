using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using VoxLib.Model.Storage;

namespace VoxLib.Platform.Storage;

/// <summary>
/// Cover storage over the S3 API, on SeaweedFS in development and Cloudflare R2
/// in production, with nothing but configuration between them. That is what
/// makes changing provider a configuration change rather than a data migration
/// (FR-043).
/// </summary>
public sealed class S3CoverStorage : ICoverStorage, IDisposable
{
    /// <summary>
    /// A day, so a replaced cover looks stale for at most that long (research R12).
    /// </summary>
    private const string CacheControl = "public, max-age=86400";

    /// <summary>The user metadata name that holds the digest, sent as <c>x-amz-meta-sha256</c>.</summary>
    private const string DigestName = "sha256";

    private readonly CoverStorageOptions _options;
    private readonly S3Bucket _bucket;

    public S3CoverStorage(
        IOptions<CoverStorageOptions> options,
        ILogger<S3CoverStorage> logger)
    {
        _options = options.Value;
        _bucket = new S3Bucket(_options);

        // The catalogue still serves without storage, and every book shows the
        // placeholder (FR-051).
        if (!_bucket.IsConfigured)
        {
            logger.LogWarning(
                "Cover storage has no ServiceUrl configured. Covers will not be stored "
                    + "or served, and every book will show the placeholder.");
        }
    }

    /// <summary>
    /// Composition only. It touches no network and cannot fail, which is the
    /// whole reason a catalogue response never fails because of storage.
    /// </summary>
    public Uri PublicUrl(string coverKey, int width) =>
        new($"{_options.PublicBaseUrl.TrimEnd('/')}/{CoverWidths.ObjectKey(coverKey, width)}");

    public Task<string?> StoredDigestAsync(string objectKey, CancellationToken cancellationToken) =>
        _bucket.StoredMetadataAsync(objectKey, DigestName, cancellationToken);

    public Task PutAsync(
        string objectKey,
        Stream content,
        string contentType,
        string sha256,
        CancellationToken cancellationToken) =>
        _bucket.PutAsync(
            objectKey,
            content,
            contentType,
            CacheControl,
            new Dictionary<string, string> { [DigestName] = sha256 },
            cancellationToken);

    public void Dispose() => _bucket.Dispose();
}
