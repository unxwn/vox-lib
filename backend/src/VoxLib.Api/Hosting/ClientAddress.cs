using System.Net;

namespace VoxLib.Api.Hosting;

/// <summary>
/// Who is really calling, and over what scheme, behind the proxies in front of
/// the application (research R6, contracts/hosting.md section 6).
/// <para>
/// Behind the platform's proxy every connection arrives from the proxy, over
/// plain HTTP. Left alone, the rate limiter would give every visitor one shared
/// budget, the log would name the proxy, and HSTS and the antiforgery cookie's
/// Secure flag would never see HTTPS.
/// </para>
/// <para>
/// Hand written rather than <c>UseForwardedHeaders</c>, whose trust is a list of
/// proxy addresses this platform does not publish. One header it sets itself is
/// read, <c>X-Forwarded-For</c> never is (a client can start that list
/// themselves), and Cloudflare's header is believed only when the platform's
/// header says the connection came from Cloudflare.
/// </para>
/// </summary>
public static class ClientAddress
{
    public static IApplicationBuilder UseClientAddress(this WebApplication app)
    {
        var mode = ParseMode(app.Configuration["ReverseProxy:Mode"]);

        if (mode == ReverseProxyMode.None)
        {
            return app;
        }

        var cloudflare =
            (app.Configuration.GetSection("ReverseProxy:CloudflareRanges").Get<string[]>() ?? [])
            .Select(range => IPNetwork.Parse(range))
            .ToArray();

        return app.Use(async (context, next) =>
        {
            var headers = context.Request.Headers;

            if (IPAddress.TryParse(headers["Fly-Client-IP"].ToString(), out var client))
            {
                if (mode == ReverseProxyMode.FlyBehindCloudflare
                    && cloudflare.Any(range => range.Contains(client))
                    && IPAddress.TryParse(headers["CF-Connecting-IP"].ToString(), out var visitor))
                {
                    client = visitor;
                }

                context.Connection.RemoteIpAddress = client;
            }

            var scheme = headers["X-Forwarded-Proto"].ToString();

            if (scheme is "http" or "https")
            {
                context.Request.Scheme = scheme;
            }

            await next();
        });
    }

    /// <summary>Refuses a mode that is not one of the three, before the pipeline is built.</summary>
    public static void Validate(IConfiguration configuration) =>
        ParseMode(configuration["ReverseProxy:Mode"]);

    /// <summary>
    /// Unset is <see cref="ReverseProxyMode.None"/>, which is right for
    /// development and the test host. Production refuses to start without a
    /// value (<see cref="ProductionSettings"/>), so a deployment behind a proxy
    /// cannot forget it.
    /// </summary>
    private static ReverseProxyMode ParseMode(string? value) =>
        string.IsNullOrWhiteSpace(value) ? ReverseProxyMode.None
        : Enum.TryParse<ReverseProxyMode>(value, ignoreCase: false, out var mode)
            && Enum.IsDefined(mode) ? mode
        : throw new StartupRefused(
            2,
            $"ReverseProxy__Mode is '{value}', which is not one of "
                + $"{string.Join(", ", Enum.GetNames<ReverseProxyMode>())}.");

    private enum ReverseProxyMode
    {
        None,
        Fly,
        FlyBehindCloudflare,
    }
}
