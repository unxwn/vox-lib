using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;

namespace VoxLib.Api.Hosting;

/// <summary>
/// What a production instance verifies before it serves, in place of the
/// migrating and seeding development does (contracts/hosting.md, section 8).
/// The schema is changed by the release step and never by a serving machine
/// (research R10), so all this does is refuse to run against the wrong one.
/// </summary>
public static class StartupChecks
{
    /// <exception cref="StartupRefused">
    /// Code 2 for missing settings, 3 for pending migrations.
    /// </exception>
    public static async Task RunAsync(
        IServiceProvider services,
        IConfiguration configuration,
        ILogger logger,
        CancellationToken cancellationToken = default)
    {
        var missing = ProductionSettings.Missing(configuration);

        if (missing.Count > 0)
        {
            throw new StartupRefused(
                2,
                $"Required settings are empty: {string.Join(", ", missing)}.");
        }

        IReadOnlyList<string> pending;

        try
        {
            pending =
            [
                .. await services
                    .GetRequiredService<VoxLibDbContext>()
                    .Database.GetPendingMigrationsAsync(cancellationToken),
            ];
        }
        catch (Exception failure) when (failure is not OperationCanceledException)
        {
            // A database that is asleep or briefly unreachable must not take
            // the site down with it: /health stays up and data requests fail as
            // an unavailable service, which says what is wrong.
            logger.LogWarning(
                failure,
                "The database could not be reached to check for pending migrations. "
                    + "Starting anyway.");
            return;
        }

        if (pending.Count > 0)
        {
            throw new StartupRefused(
                3,
                $"The database is behind this release: pending migrations {string.Join(", ", pending)}. "
                    + "Run the release step before starting.");
        }
    }
}
