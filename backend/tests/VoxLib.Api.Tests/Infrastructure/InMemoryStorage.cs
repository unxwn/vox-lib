using System.Collections.Concurrent;
using VoxLib.Model.Storage;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// Audio storage that keeps what it is given, standing in for the bucket as
/// <see cref="RecordingEmailSender"/> stands in for the mail server: the one
/// boundary a test of the release step cannot cross for real.
/// </summary>
public sealed class InMemoryAudioStorage : IAudioStorage
{
    private readonly ConcurrentDictionary<string, byte[]> _stored = new();
    private readonly ConcurrentDictionary<string, string> _contentTypes = new();

    public bool IsConfigured => true;

    /// <summary>What a stored object holds, or null when there is none.</summary>
    public byte[]? Content(string recordingKey) =>
        _stored.TryGetValue(recordingKey, out var content) ? content : null;

    /// <summary>The content type an object was stored with, or null.</summary>
    public string? ContentTypeOf(string recordingKey) =>
        _contentTypes.TryGetValue(recordingKey, out var type) ? type : null;

    public IReadOnlyCollection<string> Keys => [.. _stored.Keys];

    public void Add(string recordingKey) => _stored[recordingKey] = [];

    public void Remove(string recordingKey) => _stored.TryRemove(recordingKey, out _);

    public void Clear() => _stored.Clear();

    public Uri SignedUrl(string recordingKey, TimeSpan lifetime) =>
        new($"https://audio.example.test/{recordingKey}?expires={lifetime.TotalSeconds}");

    public Task<DateTimeOffset?> StoredAtAsync(string recordingKey, CancellationToken cancellationToken) =>
        Task.FromResult<DateTimeOffset?>(
            _stored.ContainsKey(recordingKey) ? DateTimeOffset.UtcNow : null);

    public async Task PutAsync(
        string recordingKey,
        Stream content,
        string contentType,
        CancellationToken cancellationToken)
    {
        using var copy = new MemoryStream();
        await content.CopyToAsync(copy, cancellationToken);
        _stored[recordingKey] = copy.ToArray();
        _contentTypes[recordingKey] = contentType;
    }
}

/// <summary>
/// Cover storage that keeps what it is given, and can be told to refuse every
/// write, which is how a test reaches the release step's covers failure.
/// </summary>
public sealed class InMemoryCoverStorage : ICoverStorage
{
    private readonly ConcurrentDictionary<string, (byte[] Content, string Sha256)> _stored = new();

    /// <summary>When true, every write fails as an unreachable bucket would.</summary>
    public bool RefuseWrites { get; set; }

    public IReadOnlyCollection<string> Keys => [.. _stored.Keys];

    public void Clear() => _stored.Clear();

    public Uri PublicUrl(string coverKey, int width) =>
        new($"https://covers.example.test/covers/{coverKey}-{width}.webp");

    /// <summary>How many writes it has taken, which a test of "not stored again" reads.</summary>
    public int Writes { get; private set; }

    /// <summary>What a stored object holds, or null when there is none.</summary>
    public (byte[] Content, string Sha256)? Stored(string objectKey) =>
        _stored.TryGetValue(objectKey, out var stored) ? stored : null;

    /// <summary>Overwrites a stored object, as an older cover would be.</summary>
    public void Put(string objectKey, byte[] content, string sha256) =>
        _stored[objectKey] = (content, sha256);

    public Task<string?> StoredDigestAsync(string objectKey, CancellationToken cancellationToken) =>
        Task.FromResult(_stored.TryGetValue(objectKey, out var stored) ? stored.Sha256 : null);

    public async Task PutAsync(
        string objectKey,
        Stream content,
        string contentType,
        string sha256,
        CancellationToken cancellationToken)
    {
        if (RefuseWrites)
        {
            throw new HttpRequestException("The cover bucket refused the write.");
        }

        using var copy = new MemoryStream();
        await content.CopyToAsync(copy, cancellationToken);
        _stored[objectKey] = (copy.ToArray(), sha256);
        Writes++;
    }
}
