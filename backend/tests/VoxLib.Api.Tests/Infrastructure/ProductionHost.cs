using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Logging;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// Starts the application in Production for the tests whose subject is whether
/// it starts at all.
/// </summary>
public static class ProductionHost
{
    /// <summary>
    /// The exit code the entry point ended with, or null when it started and
    /// answered <c>/health</c>; and what it logged either way.
    /// </summary>
    public static async Task<(int? ExitCode, string Log)> StartAsync(
        IReadOnlyDictionary<string, string> settings)
    {
        var log = new CapturedLog();

        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Production");

            foreach (var (key, value) in settings)
            {
                builder.UseSetting(key, value);
            }

            builder.UseSetting("Site:Root", settings.GetValueOrDefault("Site:Root", SiteFixture.SiteRoot));
            builder.UseSetting("Audio:SeedDirectory", string.Empty);
            builder.ConfigureLogging(logging => logging.AddProvider(log));
        });

        try
        {
            using var client = factory.CreateClient();
            using var response = await client.GetAsync("/health");

            return (response.IsSuccessStatusCode ? null : -1, log.Text);
        }
        catch (Exception failure)
        {
            return (log.ExitCode ?? -1, log.Text + Environment.NewLine + failure);
        }
    }
}
