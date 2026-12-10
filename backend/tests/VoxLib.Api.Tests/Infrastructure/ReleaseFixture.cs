using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using VoxLib.Dal.Seed;
using VoxLib.Model.Storage;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// The application with the two storage boundaries replaced by doubles, and
/// with every setting production requires present, so the <c>release</c> verb
/// can be run over its services as the platform would run it over the real ones.
/// <para>
/// Development start-up has already migrated and seeded the database by the
/// time a test runs, which is what a second release against a live database
/// looks like. The first-release case is the same steps over an empty database,
/// and the verb's own migration step is covered by the pending-migration test of
/// the production start check.
/// </para>
/// </summary>
public class ReleaseFixture : ApiFixture
{
    public InMemoryAudioStorage Audio { get; } = new();

    public InMemoryCoverStorage Covers { get; } = new();

    /// <summary>False leaves the settings the development files do not supply empty.</summary>
    protected virtual bool SettingsPresent => true;

    public IServiceProvider ServicesForRelease => Services;

    /// <summary>Every recording key the repository declares, read as the check reads them.</summary>
    public static IReadOnlyList<string> DeclaredKeys()
    {
        using var stream = typeof(RecordingCheck).Assembly
            .GetManifestResourceStream("VoxLib.Dal.Seed.books.json")!;
        using var books = JsonDocument.Parse(stream);

        return
        [
            .. books.RootElement.EnumerateArray()
                .SelectMany(book => book.GetProperty("chapters").EnumerateArray())
                .Where(chapter => chapter.TryGetProperty("recordingKey", out var key)
                    && key.ValueKind == JsonValueKind.String)
                .Select(chapter => chapter.GetProperty("recordingKey").GetString()!),
        ];
    }

    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        if (SettingsPresent)
        {
            // What production would supply and the development files do not.
            builder.UseSetting("AllowedHosts", "localhost");
            builder.UseSetting("ReverseProxy:Mode", "None");
            builder.UseSetting("Smtp:User", "mailer");
            builder.UseSetting("Smtp:Password", "mailer-secret");
        }

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IAudioStorage>();
            services.AddSingleton<IAudioStorage>(Audio);
            services.RemoveAll<ICoverStorage>();
            services.AddSingleton<ICoverStorage>(Covers);
        });
    }
}

public sealed class UnconfiguredReleaseFixture : ReleaseFixture
{
    protected override bool SettingsPresent => false;
}

[CollectionDefinition(Name)]
public sealed class ReleaseCollection : ICollectionFixture<ReleaseFixture>
{
    public const string Name = "release";
}

[CollectionDefinition(Name)]
public sealed class UnconfiguredReleaseCollection : ICollectionFixture<UnconfiguredReleaseFixture>
{
    public const string Name = "release-unconfigured";
}
