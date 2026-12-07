using Microsoft.AspNetCore.Hosting;

namespace VoxLib.Api.Hosting;

/// <summary>
/// Lets <c>/health</c> through host filtering, which production turns on by
/// naming the public host in <c>AllowedHosts</c>.
/// <para>
/// The platform's health check is sent to the machine, not to the site, so its
/// <c>Host</c> header is not the public name and host filtering would answer it
/// 400: the release would be reported unhealthy. Filtering runs before every
/// middleware the application adds, so the only place to act is ahead of it, in
/// a start-up filter registered first. The path is not a security boundary, but
/// the host is not either for this one answer: it holds no database access and
/// says only the revision, which the public site already shows.
/// </para>
/// <para>
/// The request is rewritten to the first configured host rather than answered
/// here, so <c>/health</c> stays one endpoint. Every other path keeps the host it
/// came with and is still refused when that host is not allowed.
/// </para>
/// </summary>
public sealed class HealthHost(IConfiguration configuration) : IStartupFilter
{
    private const string Path = "/health";

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        var host = FirstNamedHost(configuration["AllowedHosts"]);

        return app =>
        {
            if (host is not null)
            {
                app.Use(async (context, continuation) =>
                {
                    if (context.Request.Path.Equals(Path, StringComparison.Ordinal))
                    {
                        context.Request.Host = new HostString(host);
                    }

                    await continuation();
                });
            }

            next(app);
        };
    }

    /// <summary>The first entry that names a host, not a wildcard; null when none does.</summary>
    private static string? FirstNamedHost(string? allowedHosts) =>
        allowedHosts?
            .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .FirstOrDefault(entry => !entry.Contains('*'));
}
