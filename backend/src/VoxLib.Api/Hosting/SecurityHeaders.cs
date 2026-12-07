using VoxLib.Platform.Storage;

namespace VoxLib.Api.Hosting;

/// <summary>
/// The response headers every answer carries, and the content policy
/// (contracts/hosting.md section 4, research R8).
/// <para>
/// Written when the response starts rather than before the request runs,
/// because a request that ends in an exception is answered by the exception
/// handler, which clears the response first. Headers set up front would be
/// missing from exactly the responses nobody checks.
/// </para>
/// </summary>
public static class SecurityHeaders
{
    public static IApplicationBuilder UseSecurityHeaders(this WebApplication app)
    {
        var policy = app.Environment.IsDevelopment() ? null : ContentPolicy(app.Configuration);

        return app.Use(async (context, next) =>
        {
            context.Response.OnStarting(
                state =>
                {
                    var headers = ((HttpContext)state).Response.Headers;

                    headers["X-Content-Type-Options"] = "nosniff";
                    headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
                    headers["X-Frame-Options"] = "DENY";
                    headers["Permissions-Policy"] =
                        "camera=(), microphone=(), geolocation=(), payment=(), usb=()";
                    headers["Cross-Origin-Opener-Policy"] = "same-origin";

                    if (policy is not null)
                    {
                        headers["Content-Security-Policy"] = policy;
                    }

                    return Task.CompletedTask;
                },
                context);

            await next();
        });
    }

    /// <summary>
    /// Built once from configuration. Inline scripts are allowed because React
    /// Router writes them into every prerendered page and a static build has no
    /// way to issue a nonce; every origin is still pinned (research R8).
    /// <c>media-src</c> names the audio origin and not <c>'self'</c>, since no
    /// audio ever comes from the site (Principle III). Its origin is the one a
    /// signed address has, which with path style off carries the bucket in the
    /// host name, so it is asked of the storage code rather than worked out here.
    /// </summary>
    private static string ContentPolicy(IConfiguration configuration)
    {
        var covers = OriginOf(configuration["Covers:PublicBaseUrl"]);
        var audio = StorageOrigin.Of(
            configuration.GetSection(AudioStorageOptions.Section).Get<AudioStorageOptions>()
                ?? new AudioStorageOptions());

        // On the local production run the base address is http and so is
        // storage, and upgrading every cover and recording request to https
        // would send them to an address nothing answers.
        var upgrade = configuration["App:BaseAddress"] is { } baseAddress
            && baseAddress.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
            ? "; upgrade-insecure-requests"
            : string.Empty;

        return "default-src 'self'; script-src 'self' 'unsafe-inline'; "
            + "style-src 'self' 'unsafe-inline'; "
            + $"img-src {Join("'self' data:", covers)}; "
            + $"media-src {(audio.Length > 0 ? audio : "'none'")}; "
            + "font-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
            + "base-uri 'self'; form-action 'self'; object-src 'none'"
            + upgrade;
    }

    private static string Join(string sources, string origin) =>
        origin.Length > 0 ? $"{sources} {origin}" : sources;

    /// <summary>Scheme, host and port of an address, or empty when it has none.</summary>
    private static string OriginOf(string? address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri)
            ? uri.GetLeftPart(UriPartial.Authority)
            : string.Empty;
}
