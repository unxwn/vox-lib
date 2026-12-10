namespace VoxLib.Api.Site;

/// <summary>
/// Where the built frontend is. Set in production (the image puts it at
/// <c>/app/site</c>) and unset in development, where Vite serves the frontend
/// and proxies <c>/api</c> to this application.
/// </summary>
public sealed class SiteOptions
{
    public const string Section = "Site";

    /// <summary>The directory the frontend build wrote to. Empty means none.</summary>
    public string Root { get; set; } = string.Empty;
}
