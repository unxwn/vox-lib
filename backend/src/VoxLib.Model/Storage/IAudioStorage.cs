namespace VoxLib.Model.Storage;

/// <summary>
/// Where recordings live: a private bucket, implemented once in VoxLib.Platform
/// against S3-compatible storage. Deliberately not a generalisation of
/// <see cref="ICoverStorage"/>: a cover is public and cacheable, a recording is
/// signed and never cached.
/// <para>
/// The absences are the contract. No public URL, so nothing can hand out an
/// unsigned address by mistake; no <c>GetAsync</c>, because the API never
/// proxies audio bytes; no delete, no list, no bucket administration.
/// </para>
/// </summary>
public interface IAudioStorage
{
    /// <summary>
    /// False when no endpoint is configured. Nothing can be signed then, and no
    /// book can be listened to; the catalogue still serves.
    /// </summary>
    bool IsConfigured { get; }

    /// <summary>
    /// A presigned GET for one recording, valid for <paramref name="lifetime"/>.
    /// Pure computation over the credentials and the clock: it touches no
    /// network, so it cannot fail because storage is slow. The caller owns the
    /// lifetime; the adapter never decides how long an address lives.
    /// </summary>
    Uri SignedUrl(string recordingKey, TimeSpan lifetime);

    /// <summary>
    /// When a recording was last stored, or null when it is not. Used by
    /// seeding, never by a read path: a file generated after that moment
    /// replaces the stored one.
    /// </summary>
    Task<DateTimeOffset?> StoredAtAsync(string recordingKey, CancellationToken cancellationToken);

    /// <summary>
    /// Stores one recording. Used by seeding, never by a read path.
    /// </summary>
    Task PutAsync(
        string recordingKey,
        Stream content,
        string contentType,
        CancellationToken cancellationToken);
}
