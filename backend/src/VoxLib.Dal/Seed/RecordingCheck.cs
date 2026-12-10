using System.Reflection;
using System.Text.Json;
using VoxLib.Model.Storage;

namespace VoxLib.Dal.Seed;

/// <summary>
/// Whether every recording the repository declares is in audio storage.
/// <para>
/// The build prerenders «Можна слухати» from the declared catalogue, so a
/// declared recording storage lacks would make the pages promise a book that
/// cannot play. The release refuses instead (research R13, FR-032).
/// </para>
/// </summary>
public sealed class RecordingCheck(IAudioStorage storage)
{
    private const string BooksResource = "VoxLib.Dal.Seed.books.json";

    public sealed record MissingRecording(string BookSlug, int Position, string RecordingKey);

    public sealed record Result(int Declared, IReadOnlyList<MissingRecording> Missing);

    /// <summary>
    /// Asks storage about every key in the embedded <c>books.json</c>. An
    /// unconfigured storage holds nothing, so every key is missing.
    /// </summary>
    public async Task<Result> CheckAsync(CancellationToken cancellationToken = default)
    {
        using var stream =
            Assembly.GetExecutingAssembly().GetManifestResourceStream(BooksResource)
            ?? throw new InvalidOperationException(
                $"The seed dataset '{BooksResource}' is not embedded in the assembly.");

        using var books = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);

        var declared = books
            .RootElement.EnumerateArray()
            .SelectMany(book => book
                .GetProperty("chapters")
                .EnumerateArray()
                .Where(chapter => chapter.TryGetProperty("recordingKey", out var key)
                    && key.ValueKind == JsonValueKind.String)
                .Select(chapter => new MissingRecording(
                    book.GetProperty("slug").GetString()!,
                    chapter.GetProperty("position").GetInt32(),
                    chapter.GetProperty("recordingKey").GetString()!)))
            .ToList();

        var missing = new List<MissingRecording>();

        foreach (var recording in declared)
        {
            if (await storage.StoredAtAsync(recording.RecordingKey, cancellationToken) is null)
            {
                missing.Add(recording);
            }
        }

        return new Result(declared.Count, missing);
    }
}
