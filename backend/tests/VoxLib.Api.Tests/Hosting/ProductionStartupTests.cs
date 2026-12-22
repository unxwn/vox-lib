using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Persistence;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// contracts/hosting.md section 8: what a production instance refuses to do at
/// start, and the one thing it does not refuse over.
/// </summary>
public class ProductionStartupTests : IAsyncLifetime
{
    private readonly string _connectionString = new NpgsqlConnectionStringBuilder(
        DatabaseConnection.Resolve())
    {
        Database = $"voxlib_test_{Guid.NewGuid():N}",
    }.ConnectionString;

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync()
    {
        NpgsqlConnection.ClearAllPools();

        await using var database = Database(_connectionString);
        await database.Database.EnsureDeletedAsync();
    }

    private static VoxLibDbContext Database(string connectionString) =>
        new(new DbContextOptionsBuilder<VoxLibDbContext>().UseNpgsql(connectionString).Options);

    /// <summary>
    /// Starts the real application in Production with the settings given, and
    /// returns the exit code <c>Program</c> ended with, or null when it started
    /// and is serving. Run as a process would run it: the entry point itself.
    /// </summary>
    private async Task<(int? ExitCode, string Log)> StartAsync(
        Action<Dictionary<string, string>> change)
    {
        var settings = SiteFixture.RequiredSettings(_connectionString).ToDictionary();
        change(settings);

        return await ProductionHost.StartAsync(settings);
    }

    [Fact]
    public async Task An_empty_required_setting_is_refused_with_code_2_naming_it()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var (code, log) = await StartAsync(settings =>
        {
            settings["Covers:AccessKey"] = "";
            settings["Smtp:Password"] = "";
        });

        Assert.Equal(2, code);
        Assert.Contains("Covers__AccessKey", log);
        Assert.Contains("Smtp__Password", log);
        Assert.DoesNotContain("Covers__SecretKey", log);
    }

    [Fact]
    public async Task The_committed_wildcard_for_allowed_hosts_counts_as_not_set()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var (code, log) = await StartAsync(settings => settings["AllowedHosts"] = "*");

        Assert.Equal(2, code);
        Assert.Contains("AllowedHosts", log);
    }

    [Fact]
    public async Task A_missing_proxy_mode_is_refused_so_that_no_one_shares_a_rate_limit()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var (code, log) = await StartAsync(settings => settings.Remove("ReverseProxy:Mode"));

        Assert.Equal(2, code);
        Assert.Contains("ReverseProxy__Mode", log);
    }

    [Fact]
    public async Task A_proxy_mode_that_is_not_one_of_the_three_is_refused()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var (code, log) = await StartAsync(settings => settings["ReverseProxy:Mode"] = "Cloudflare");

        Assert.Equal(2, code);
        Assert.Contains("'Cloudflare'", log);
    }

    [Fact]
    public async Task A_database_one_migration_behind_is_refused_with_code_3_naming_it()
    {
        await using (var database = Database(_connectionString))
        {
            var migrations = database.GetService<IMigrationsAssembly>().Migrations.Keys.Order().ToList();
            Assert.True(migrations.Count >= 2, "The test needs a previous migration to stop at.");

            await database.GetService<IMigrator>().MigrateAsync(migrations[^2]);

            var (code, log) = await StartAsync(_ => { });

            Assert.Equal(3, code);
            Assert.Contains(migrations[^1], log);
        }
    }

    [Fact]
    public async Task Production_never_creates_the_development_account_even_when_it_is_configured()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var (code, _) = await StartAsync(settings =>
        {
            settings["DevAccount:Email"] = "dev@vox-lib.test";
            settings["DevAccount:Password"] = "a password long enough to pass";
        });

        Assert.Null(code);

        await using var database = Database(_connectionString);

        Assert.False(await database.Users.AnyAsync(account => account.Email == "dev@vox-lib.test"));
    }

    [Fact]
    public async Task An_unreachable_database_does_not_stop_the_site_from_starting()
    {
        var unreachable = new NpgsqlConnectionStringBuilder(_connectionString)
        {
            Host = "localhost",
            Port = 1,
            Timeout = 2,
        }.ConnectionString;

        var settings = SiteFixture.RequiredSettings(unreachable).ToDictionary();

        var (code, _) = await ProductionHost.StartAsync(settings);

        Assert.Null(code);
    }

    [Fact]
    public async Task A_site_root_without_its_rules_is_refused_with_code_2()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var empty = Directory.CreateTempSubdirectory("site-without-rules").FullName;

        try
        {
            var (code, log) = await StartAsync(settings => settings["Site:Root"] = empty);

            Assert.Equal(2, code);
            Assert.Contains("site-rules.json", log);
        }
        finally
        {
            Directory.Delete(empty, recursive: true);
        }
    }

    [Fact]
    public async Task A_fully_configured_current_database_starts_and_answers_health()
    {
        await Database(_connectionString).Database.MigrateAsync();

        var (code, _) = await StartAsync(_ => { });

        Assert.Null(code);
    }
}
