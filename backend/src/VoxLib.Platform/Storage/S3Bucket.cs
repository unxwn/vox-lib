using System.Net;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;

namespace VoxLib.Platform.Storage;

/// <summary>
/// One bucket over the S3 API: the part cover storage and audio storage share.
/// One implementation for SeaweedFS and for Cloudflare R2, with nothing but
/// configuration between them.
/// <para>
/// The S3 SDK rather than a provider's own client, deliberately: it is what
/// Cloudflare's R2 documentation targets, so R2 is the production case and the
/// development store the stand-in, not the other way round.
/// </para>
/// </summary>
internal sealed class S3Bucket : IDisposable
{
    private readonly string _bucket;
    private readonly IAmazonS3? _client;
    private readonly Protocol _protocol;

    /// <summary>
    /// No endpoint configured is a valid state rather than a failure: a
    /// constructor that threw would make storage a startup dependency of the
    /// whole API. Callers check <see cref="IsConfigured"/> and say what that
    /// means for them.
    /// </summary>
    public S3Bucket(S3StorageOptions options)
    {
        _bucket = options.Bucket;

        if (string.IsNullOrWhiteSpace(options.ServiceUrl))
        {
            return;
        }

        // AWSSDK.S3 writes https:// into a presigned URL whatever scheme the
        // endpoint has, so an http endpoint gets an address nothing answers.
        // Taken from the configured address, never from the environment name.
        _protocol = new Uri(options.ServiceUrl).Scheme == Uri.UriSchemeHttp
            ? Protocol.HTTP
            : Protocol.HTTPS;

        _client = new AmazonS3Client(
            new BasicAWSCredentials(options.AccessKey, options.SecretKey),
            new AmazonS3Config
            {
                ServiceURL = options.ServiceUrl,
                ForcePathStyle = options.ForcePathStyle,

                // Required by the SDK even where the provider ignores it. R2
                // uses "auto"; SeaweedFS does not care.
                AuthenticationRegion = "auto",
            });
    }

    public bool IsConfigured => _client is not null;

    /// <summary>When the object was last stored, or null when there is none.</summary>
    public async Task<DateTimeOffset?> StoredAtAsync(string key, CancellationToken cancellationToken) =>
        await GetObjectMetadataAsync(key, cancellationToken) is { } metadata
            ? metadata.LastModified is { } stored
                ? new DateTimeOffset(stored.ToUniversalTime())
                : DateTimeOffset.MinValue
            : null;

    /// <summary>The value stored under one user metadata name, or null when there is none.</summary>
    public async Task<string?> StoredMetadataAsync(
        string key,
        string name,
        CancellationToken cancellationToken) =>
        await GetObjectMetadataAsync(key, cancellationToken) is { } metadata
            && metadata.Metadata[name] is { Length: > 0 } value
            ? value
            : null;

    /// <summary>The object's metadata, or null on a 404 or when no endpoint is configured.</summary>
    private async Task<GetObjectMetadataResponse?> GetObjectMetadataAsync(
        string key,
        CancellationToken cancellationToken)
    {
        if (_client is null)
        {
            return null;
        }

        try
        {
            return await _client.GetObjectMetadataAsync(_bucket, key, cancellationToken);
        }
        catch (AmazonS3Exception missing) when (missing.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public async Task PutAsync(
        string key,
        Stream content,
        string contentType,
        string? cacheControl,
        IReadOnlyDictionary<string, string>? metadata,
        CancellationToken cancellationToken)
    {
        if (_client is null)
        {
            throw new InvalidOperationException(
                $"Storage for '{_bucket}' has no ServiceUrl configured, so nothing can be stored.");
        }

        var request = new PutObjectRequest
        {
            BucketName = _bucket,
            Key = key,
            InputStream = content,
            ContentType = contentType,

            // Not DisablePayloadSigning: R2 accepts signed payloads and so does
            // SeaweedFS, and turning it off to suit one of them is the kind of
            // development-only branch this adapter exists without.
            DisableDefaultChecksumValidation = true,

            // R2 refuses aws-chunked streaming signatures with "STREAMING-AWS4-
            // HMAC-SHA256-PAYLOAD not implemented". Unchunked, the SDK hashes
            // the whole (seekable) stream first and the payload stays signed;
            // SeaweedFS accepts both, so this is no development-only branch.
            UseChunkEncoding = false,
        };

        if (cacheControl is not null)
        {
            request.Headers.CacheControl = cacheControl;
        }

        foreach (var (name, value) in metadata ?? new Dictionary<string, string>())
        {
            request.Metadata[name] = value;
        }

        await _client.PutObjectAsync(request, cancellationToken);
    }

    /// <summary>
    /// A presigned GET for one object. Computed from the credentials and the
    /// clock alone, without a request to storage.
    /// </summary>
    public Uri SignedGetUrl(string key, TimeSpan lifetime)
    {
        if (_client is null)
        {
            throw new InvalidOperationException(
                $"Storage for '{_bucket}' has no ServiceUrl configured, so nothing can be signed.");
        }

        return new Uri(
            _client.GetPreSignedURL(
                new GetPreSignedUrlRequest
                {
                    BucketName = _bucket,
                    Key = key,
                    Verb = HttpVerb.GET,
                    Protocol = _protocol,
                    Expires = DateTime.UtcNow.Add(lifetime),
                }));
    }

    public void Dispose() => _client?.Dispose();
}
