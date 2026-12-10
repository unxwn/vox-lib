using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// The application as it runs in production: the Production environment, every
/// required setting present, behind the platform's proxy, and serving the small
/// frontend build in <c>Infrastructure/TestSite</c> from <c>Site:Root</c>.
/// <para>
/// A production host does not migrate on start, so the database is migrated
/// here first, which is also what the release step does for the real one.
/// Storage and mail point at addresses nothing answers: no test of the host
/// reaches either.
/// </para>
/// <para>
/// The client limit is low enough to reach, because the proxy tests are about
/// which address the limiter keys on. The site's own files are not limited.
/// </para>
/// </summary>
public class SiteFixture : ApiFixture
{
    public const int RequestsPerWindow = 5;
    public const string Revision = "0123456789abcdef";
    public const string CoversOrigin = "https://covers.example.test";
    public const string AudioOrigin = "https://audio.example.test";

    /// <summary>Where a recording is fetched from: path style is off, so the bucket is in the host.</summary>
    public const string AudioMediaOrigin = "https://vox-lib-audio.audio.example.test";

    public static readonly string SiteRoot =
        Path.Combine(AppContext.BaseDirectory, "Infrastructure", "TestSite");

    public virtual string ProxyMode => "Fly";

    public virtual string BaseAddress => "https://vox-lib.example.test";

    /// <summary>Every setting production requires, with a value that will do.</summary>
    public static IReadOnlyDictionary<string, string> RequiredSettings(string connectionString) =>
        new Dictionary<string, string>
        {
            ["VOXLIB_DB_CONNECTION"] = connectionString,
            ["App:BaseAddress"] = "https://vox-lib.example.test",
            ["AllowedHosts"] = "localhost",
            ["ReverseProxy:Mode"] = "Fly",
            ["Covers:ServiceUrl"] = "https://storage.example.test",
            ["Covers:PublicBaseUrl"] = $"{CoversOrigin}/vox-lib-covers",
            ["Covers:AccessKey"] = "covers-key",
            ["Covers:SecretKey"] = "covers-secret",
            ["Audio:ServiceUrl"] = AudioOrigin,
            ["Audio:AccessKey"] = "audio-key",
            ["Audio:SecretKey"] = "audio-secret",
            ["Smtp:Host"] = "smtp.example.test",
            ["Smtp:User"] = "mailer",
            ["Smtp:Password"] = "mailer-secret",
            ["Smtp:FromAddress"] = "no-reply@vox-lib.example.test",
        };

    protected override async Task BeforeStartAsync()
    {
        await using var database = new VoxLibDbContext(
            new DbContextOptionsBuilder<VoxLibDbContext>().UseNpgsql(ConnectionString).Options);

        await database.Database.MigrateAsync();
    }

    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");

        foreach (var (key, value) in RequiredSettings(ConnectionString))
        {
            builder.UseSetting(key, value);
        }

        builder.UseSetting("ReverseProxy:Mode", ProxyMode);
        builder.UseSetting("App:BaseAddress", BaseAddress);
        builder.UseSetting("Site:Root", SiteRoot);
        builder.UseSetting("SOURCE_REVISION", Revision);
        builder.UseSetting("RateLimit:RequestsPerClientWindow", RequestsPerWindow.ToString());
    }
}

public sealed class NoProxySiteFixture : SiteFixture
{
    public override string ProxyMode => "None";

    public override string BaseAddress => "http://localhost:5090";
}

public sealed class CloudflareSiteFixture : SiteFixture
{
    public override string ProxyMode => "FlyBehindCloudflare";
}

[CollectionDefinition(Name)]
public sealed class SiteCollection : ICollectionFixture<SiteFixture>
{
    public const string Name = "site";
}

[CollectionDefinition(Name)]
public sealed class NoProxySiteCollection : ICollectionFixture<NoProxySiteFixture>
{
    public const string Name = "site-no-proxy";
}

[CollectionDefinition(Name)]
public sealed class CloudflareSiteCollection : ICollectionFixture<CloudflareSiteFixture>
{
    public const string Name = "site-cloudflare";
}
