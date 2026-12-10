using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Hosting;
using VoxLib.Dal.Persistence;
using VoxLib.Dal.Seed;

namespace VoxLib.Api.Commands;

/// <summary>
/// <c>VoxLib.Api.dll release</c>: what the platform runs on a temporary machine,
/// with the new image and the real settings, before any traffic moves to it. A
/// non-zero exit abandons the release and the old machine keeps serving
/// (contracts/commands.md, research R10).
/// <para>
/// Steps run in order and stop at the first failure; each prints one line. The
/// exit code says which step failed: 2 settings, 3 migrations, 4 catalogue,
/// 5 covers, 6 recordings. The catalogue is validated first but written last, so a
/// release refused for covers or recordings has changed nothing readers see
/// (the migrations excepted, which are compatible with the previous release). Written to <paramref name="output"/> rather than to
/// the logger because the platform shows this command's standard output as the
/// release's log, and a person reads it there.
/// </para>
/// </summary>
public static class ReleaseCommand
{
    public static async Task<int> RunAsync(
        IServiceProvider services,
        TextWriter output,
        CatalogueSource? source = null,
        CancellationToken cancellationToken = default)
    {
        var missing = ProductionSettings.Missing(services.GetRequiredService<IConfiguration>());

        if (missing.Count > 0)
        {
            output.WriteLine($"release: required settings are empty: {string.Join(", ", missing)}.");
            return 2;
        }

        output.WriteLine("release: settings ok");

        await using var scope = services.CreateAsyncScope();
        var provider = scope.ServiceProvider;

        // Before the catalogue, because a release may add a column the
        // catalogue step writes.
        var pending = new List<string>();

        try
        {
            var database = provider.GetRequiredService<VoxLibDbContext>().Database;

            pending.AddRange(await database.GetPendingMigrationsAsync(cancellationToken));
            await database.MigrateAsync(cancellationToken);

            output.WriteLine(
                pending.Count == 0
                    ? "release: migrations applied: none"
                    : $"release: migrations applied: {string.Join(", ", pending)} ({pending.Count})");
        }
        catch (Exception failure) when (failure is not OperationCanceledException)
        {
            output.WriteLine(
                $"release: migrating failed (pending: {string.Join(", ", pending)}): {failure.Message}");
            return 3;
        }

        var catalogue = source ?? CatalogueSource.Embedded();

        try
        {
            CatalogueSync.Validate(catalogue);
        }
        catch (CatalogueInvalid invalid)
        {
            output.WriteLine("release: the catalogue source is invalid, nothing was written:");

            foreach (var problem in invalid.Problems)
            {
                output.WriteLine($"release:   {problem}");
            }

            return 4;
        }

        try
        {
            var covers = await provider
                .GetRequiredService<CoverSeeder>()
                .SeedAsync(failOnStorageError: true, cancellationToken);

            output.WriteLine($"release: covers stored: {covers.Stored}, unchanged: {covers.Unchanged}");
        }
        catch (Exception failure) when (failure is not OperationCanceledException)
        {
            output.WriteLine($"release: cover storage refused a cover: {failure.Message}");
            return 5;
        }

        try
        {
            var recordings = await provider
                .GetRequiredService<RecordingCheck>()
                .CheckAsync(cancellationToken);

            if (recordings.Missing.Count > 0)
            {
                output.WriteLine(
                    $"release: {recordings.Missing.Count} of {recordings.Declared} declared "
                        + "recordings are not in storage:");

                foreach (var recording in recordings.Missing)
                {
                    output.WriteLine(
                        $"release:   {recording.RecordingKey} ({recording.BookSlug}, "
                            + $"chapter {recording.Position})");
                }

                return 6;
            }

            output.WriteLine(
                $"release: recordings present: {recordings.Declared} of {recordings.Declared}");
        }
        catch (Exception failure) when (failure is not OperationCanceledException)
        {
            output.WriteLine($"release: audio storage could not be checked: {failure.Message}");
            return 6;
        }

        // Last, because it is the one step that changes what readers see: every
        // check that can refuse the release has run, and the covers it uploaded
        // are idempotent by digest, so a refusal above leaves the live catalogue
        // as it was.
        try
        {
            var report = await provider
                .GetRequiredService<CatalogueSync>()
                .SyncAsync(catalogue, cancellationToken);

            output.WriteLine($"release: {report.Line}");
        }
        catch (Exception failure) when (failure is not OperationCanceledException)
        {
            output.WriteLine($"release: the catalogue could not be written: {failure.Message}");
            return 4;
        }

        return 0;
    }
}
