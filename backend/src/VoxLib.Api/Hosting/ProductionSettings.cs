namespace VoxLib.Api.Hosting;

/// <summary>
/// The settings a production instance cannot run without, and the check that
/// names every one that is missing. Specs: contracts/configuration.md, "Required"
/// (FR-013).
/// <para>
/// There is no fallback for any of them in production. Each has a harmless
/// default for development, and a default that quietly applied on the platform
/// would mail links to localhost or sign audio with no credentials.
/// </para>
/// </summary>
public static class ProductionSettings
{
    private static readonly string[] Required =
    [
        "VOXLIB_DB_CONNECTION",
        "App:BaseAddress",
        "AllowedHosts",
        "ReverseProxy:Mode",
        "Covers:ServiceUrl",
        "Covers:PublicBaseUrl",
        "Covers:AccessKey",
        "Covers:SecretKey",
        "Audio:ServiceUrl",
        "Audio:AccessKey",
        "Audio:SecretKey",
        "Smtp:Host",
        "Smtp:User",
        "Smtp:Password",
        "Smtp:FromAddress",
    ];

    /// <summary>
    /// Every required setting that is empty, named as the platform's secrets
    /// name it (<c>Covers__ServiceUrl</c>), so the message can be acted on as
    /// printed.
    /// </summary>
    public static IReadOnlyList<string> Missing(IConfiguration configuration) =>
    [
        .. Required
            .Where(key => IsEmpty(key, configuration[key]))
            .Select(key => key.Replace(":", "__", StringComparison.Ordinal)),
    ];

    // The committed AllowedHosts is "*", which is what an unconfigured
    // production would otherwise run with, so it counts as not set.
    private static bool IsEmpty(string key, string? value) =>
        string.IsNullOrWhiteSpace(value) || (key == "AllowedHosts" && value.Trim() == "*");
}
