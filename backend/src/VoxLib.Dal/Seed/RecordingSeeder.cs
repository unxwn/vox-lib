using Microsoft.Extensions.Logging;
using VoxLib.Model.Storage;

namespace VoxLib.Dal.Seed;

/// <summary>
/// Puts the generated development recordings into audio storage.
/// <para>
/// The recordings are not in the repository (FR-036): <c>generate-recordings.sh</c>
/// writes them to a directory outside it, keyed by the <c>recordingKey</c> each
/// chapter carries in <c>books.json</c>. This uploads whatever it finds there
/// that the bucket does not already hold, or holds an older copy of, guarded per object for the reason
/// <see cref="CoverSeeder"/> is: the database, the bucket and the generated files
/// have separate lifetimes, and an emptied bucket should refill on the next
/// start with no manual step.
/// </para>
/// <para>
/// Development only. Production names no directory, and recordings arrive there
/// by a route this feature does not build.
/// </para>
/// </summary>
public sealed class RecordingSeeder(IAudioStorage storage, ILogger<RecordingSeeder> logger)
{
    /// <summary>The generator writes MP3, and Safari refuses media of a generic type.</summary>
    private const string ContentType = "audio/mpeg";

    /// <summary>
    /// Uploads every recording under <paramref name="directory"/> that storage
    /// does not already hold, or holds an older copy of. A missing directory, or none named, does nothing.
    /// Storage being unreachable is logged and swallowed, as for covers: the
    /// catalogue still serves.
    /// </summary>
    public async Task SeedAsync(string? directory, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(directory))
        {
            return;
        }

        if (!Directory.Exists(directory))
        {
            logger.LogWarning(
                "No development recordings at '{Directory}'. Run "
                    + "backend/src/VoxLib.Dal/Seed/generate-recordings.sh to make them.",
                directory);
            return;
        }

        // Every object would fail alike, and the adapter has already said why.
        if (!storage.IsConfigured)
        {
            return;
        }

        var uploaded = 0;

        foreach (var file in Directory.EnumerateFiles(directory, "*.mp3", SearchOption.AllDirectories))
        {
            var recordingKey = Path.GetRelativePath(directory, file).Replace('\\', '/');

            try
            {
                var storedAt = await storage.StoredAtAsync(recordingKey, cancellationToken);

                // A regenerated file is newer than its stored copy: a changed
                // duration or marker reaches storage without emptying the bucket.
                if (storedAt >= File.GetLastWriteTimeUtc(file))
                {
                    continue;
                }

                await using var content = File.OpenRead(file);
                await storage.PutAsync(recordingKey, content, ContentType, cancellationToken);

                uploaded++;
            }
            catch (HttpRequestException unreachable)
            {
                // No answer from storage at all, which the S3 client surfaces
                // as this rather than as a service error. Every remaining
                // object would fail the same way.
                logger.LogWarning(
                    unreachable,
                    "Audio storage could not be reached at '{RecordingKey}'. No more "
                        + "recordings will be stored until the next start.",
                    recordingKey);
                return;
            }
            catch (Exception failure) when (failure is not OperationCanceledException)
            {
                // Storage answered and refused this one object, or the file
                // could not be read: the rest may still succeed.
                logger.LogWarning(
                    failure,
                    "Recording '{RecordingKey}' could not be stored. It will be tried again "
                        + "on the next start.",
                    recordingKey);
            }
        }

        if (uploaded > 0)
        {
            logger.LogInformation("Stored {Count} recordings.", uploaded);
        }
    }
}
