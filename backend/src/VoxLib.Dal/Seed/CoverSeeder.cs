using System.Reflection;
using System.Security.Cryptography;
using Microsoft.Extensions.Logging;
using VoxLib.Model.Storage;

namespace VoxLib.Dal.Seed;

/// <summary>
/// Puts the committed cover images into object storage.
/// <para>
/// A second class rather than another responsibility on <see cref="CatalogueSync"/>,
/// because the two compare against different things. The catalogue compares rows;
/// this compares <b>per object</b>, because the database and the bucket are separate
/// volumes with separate lifetimes. A container rebuilt with a surviving database and
/// an empty bucket would get no covers at all from a per-run guard, and that is the
/// common case rather than an exotic one (FR-047).
/// </para>
/// <para>
/// A cover is stored when the digest kept with the stored object is missing or
/// differs from the embedded file's, so a replaced image reaches storage (FR-031).
/// </para>
/// <para>
/// It lives in VoxLib.Dal deliberately: <c>ICoverStorage</c> is in VoxLib.Model,
/// which this project may reference, and the seed folder is the catalogue's
/// bootstrap rather than a repository.
/// </para>
/// </summary>
public sealed class CoverSeeder(ICoverStorage storage, ILogger<CoverSeeder> logger)
{
    /// <summary>What one run did. Nothing is ever removed.</summary>
    public sealed record Result(int Stored, int Unchanged);

    /// <summary>
    /// Stores every embedded cover whose stored digest is missing or differs.
    /// <para>
    /// Storage being unreachable is logged and swallowed. The catalogue still
    /// serves, every book shows the placeholder, and the next start tries again;
    /// refusing to start because an image store is down would make covers a
    /// dependency of reading a book's title.
    /// </para>
    /// <para>
    /// The release step is the exception, because a release that cannot store
    /// its covers must not go live: it passes <paramref name="failOnStorageError"/>
    /// and the failure is thrown instead.
    /// </para>
    /// </summary>
    public async Task<Result> SeedAsync(
        bool failOnStorageError = false,
        CancellationToken cancellationToken = default)
    {
        var assembly = Assembly.GetExecutingAssembly();
        var resources = CatalogueSource.EmbeddedCovers();

        if (resources.Count == 0)
        {
            logger.LogWarning(
                "No cover images are embedded in the assembly, so none can be uploaded. "
                    + "Check the EmbeddedResource glob in VoxLib.Dal.csproj.");
            return new Result(0, 0);
        }

        int stored = 0, unchanged = 0;

        foreach (var resource in resources)
        {
            var objectKey = $"covers/{CatalogueSource.CoverFileName(resource)}";

            try
            {
                await using var stream =
                    assembly.GetManifestResourceStream(resource)
                    ?? throw new InvalidOperationException($"'{resource}' could not be read.");
                using var content = new MemoryStream();
                await stream.CopyToAsync(content, cancellationToken);

                var digest = Convert.ToHexStringLower(SHA256.HashData(content.ToArray()));

                if (string.Equals(
                    await storage.StoredDigestAsync(objectKey, cancellationToken),
                    digest,
                    StringComparison.OrdinalIgnoreCase))
                {
                    unchanged++;
                    continue;
                }

                content.Position = 0;
                await storage.PutAsync(
                    objectKey,
                    content,
                    CoverWidths.ContentType,
                    digest,
                    cancellationToken);

                stored++;
            }
            catch (Exception failure) when (
                failure is not OperationCanceledException && !failOnStorageError)
            {
                logger.LogWarning(
                    failure,
                    "Cover '{ObjectKey}' could not be stored. The catalogue will serve it as "
                        + "the placeholder until storage is reachable.",
                    objectKey);

                // One unreachable store fails every remaining object too, so
                // there is nothing to gain by trying the rest.
                return new Result(stored, unchanged);
            }
        }

        if (stored > 0)
        {
            logger.LogInformation("Stored {Count} cover images.", stored);
        }

        return new Result(stored, unchanged);
    }
}
