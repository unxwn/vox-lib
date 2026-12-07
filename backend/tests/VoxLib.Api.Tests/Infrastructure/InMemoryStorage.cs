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

    public bool IsConfigured => true;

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
    }
}

/// <summary>
/// Cover storage that keeps what it is given, and can be told to refuse every
/// write, which is how a test reaches the release step's covers failure.
/// </summary>
public sealed class InMemoryCoverStorage : ICoverStorage
{
    private readonly ConcurrentDictionary<string, byte[]> _stored = new();

    /// <summary>When true, every write fails as an unreachable bucket would.</summary>
    public bool RefuseWrites { get; set; }

    public IReadOnlyCollection<string> Keys => [.. _stored.Keys];

    public void Clear() => _stored.Clear();

    public Uri PublicUrl(string coverKey, int width) =>
        new($"https://covers.example.test/covers/{coverKey}-{width}.webp");

    public Task<bool> ExistsAsync(string objectKey, CancellationToken cancellationToken) =>
        Task.FromResult(_stored.ContainsKey(objectKey));

    public async Task PutAsync(
        string objectKey,
        Stream content,
        string contentType,
        CancellationToken cancellationToken)
    {
        if (RefuseWrites)
        {
            throw new HttpRequestException("The cover bucket refused the write.");
        }

        using var copy = new MemoryStream();
        await content.CopyToAsync(copy, cancellationToken);
        _stored[objectKey] = copy.ToArray();
    }
}
