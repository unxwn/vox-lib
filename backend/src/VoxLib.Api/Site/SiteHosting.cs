using System.IO.Compression;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Net.Http.Headers;

namespace VoxLib.Api.Site;

/// <summary>
/// Serves the built frontend from <c>Site:Root</c>: the middleware of
/// contracts/hosting.md sections 2 and 3, installed only when the setting is
/// present, which is never in development.
/// <para>
/// Written by hand rather than with the static file middleware because the
/// order of answers is the point. A redirect comes first, then a file, then a
/// generated document, then the file-shaped 404, and only then the single-page
/// fallback. The fallback answers everything it is given with a 200, so any
/// rule placed after it can only change a response that has already said the
/// address is fine (research R4, and <c>frontend/site-rules.ts</c>).
/// </para>
/// </summary>
public static class SiteHosting
{
    private const string Immutable = "public, max-age=31536000, immutable";
    private const string ADay = "public, max-age=86400";
    private const string Revalidate = "no-cache";

    private static readonly FileExtensionContentTypeProvider ContentTypes = Create();

    public static IApplicationBuilder UseSiteHosting(this WebApplication app)
    {
        var root = Path.GetFullPath(app.Configuration["Site:Root"]!);
        var rules = SiteRules.Load(root);

        return app.Use(async (context, next) =>
        {
            var path = context.Request.Path;

            // The API and the probe are answered by their endpoints.
            if (path.StartsWithSegments("/api") || path.StartsWithSegments("/health"))
            {
                await next();
                return;
            }

            await ServeAsync(context, root, rules);
        });
    }

    private static async Task ServeAsync(HttpContext context, string root, SiteRules rules)
    {
        var response = context.Response;

        // The whole site is kept out of indexes until the rights to its books are
        // settled (owner, 2026-12-11). Crawling stays allowed in robots.txt, because a
        // crawler that may not fetch a page never sees this header and can still list
        // the address. Reopening is deleting this line; see docs/BACKLOG.md.
        response.Headers["X-Robots-Tag"] = "noindex";

        if (!HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method))
        {
            response.StatusCode = StatusCodes.Status405MethodNotAllowed;
            response.Headers.Allow = "GET, HEAD";
            return;
        }

        var path = context.Request.Path.Value ?? "/";

        // Nothing that could leave the root reaches the file system.
        if (path.Contains("..", StringComparison.Ordinal) || path.Contains('\\'))
        {
            response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }

        if (rules.RedirectFor(path) is { } destination)
        {
            response.StatusCode = StatusCodes.Status301MovedPermanently;
            response.Headers.Location = destination + context.Request.QueryString.Value;
            return;
        }

        // A trailing slash is accepted and answered with the same document.
        var relative = path.Trim('/');
        var file = Path.Combine(root, relative);
        var document = Path.Combine(root, relative, "index.html");

        if (relative.Length > 0 && File.Exists(file))
        {
            await SendAsync(context, file, filePath: path);
        }
        else if (File.Exists(document))
        {
            await SendAsync(context, document, filePath: null);
        }
        else if (SiteRules.LooksLikeAFile(path))
        {
            response.StatusCode = StatusCodes.Status404NotFound;
            response.ContentType = "text/plain; charset=utf-8";
            await response.WriteAsync("Not found");
        }
        else
        {
            // Every screen that is not generated: the account screens, search,
            // sign-in, the not-found page. Kept out of indexes by the header set
            // above, so a screen added later is covered as well (research R9).
            await SendAsync(context, Path.Combine(root, "__spa-fallback.html"), filePath: null);
        }
    }

    /// <summary>
    /// <paramref name="filePath"/> is the request path when the address named the file
    /// itself, and null when a document was served for it (a folder's index, the
    /// fallback). The cache policy follows what was served, so an address under
    /// <c>/assets/</c> that matched no file is not given a year for the fallback.
    /// </summary>
    private static async Task SendAsync(HttpContext context, string file, string? filePath)
    {
        var request = context.Request;
        var response = context.Response;

        var info = new FileInfo(file);

        if (!info.Exists)
        {
            response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        var contentType = file.EndsWith(".html", StringComparison.Ordinal)
            ? "text/html; charset=utf-8"
            : ContentTypes.TryGetContentType(file, out var known) ? known : "application/octet-stream";

        // Only what the server itself compressed is varied on; fonts and images
        // are already compressed and are sent as they are.
        var encoding = IsCompressible(contentType) ? Negotiate(request.Headers.AcceptEncoding) : null;

        var tag = $"\"{info.Length:x}-{info.LastWriteTimeUtc.Ticks:x}{(encoding is null ? "" : "-" + encoding)}\"";

        response.ContentType = contentType;
        response.Headers.CacheControl = filePath is null ? Revalidate : CacheControlFor(filePath);
        response.Headers.ETag = tag;

        if (IsCompressible(contentType))
        {
            response.Headers.Vary = HeaderNames.AcceptEncoding;
        }

        if (request.Headers.IfNoneMatch.Any(value => value is "*" || value?.Contains(tag, StringComparison.Ordinal) == true))
        {
            response.StatusCode = StatusCodes.Status304NotModified;
            return;
        }

        if (encoding is not null)
        {
            response.Headers.ContentEncoding = encoding;
        }
        else
        {
            response.ContentLength = info.Length;
        }

        if (HttpMethods.IsHead(request.Method))
        {
            return;
        }

        if (encoding is null)
        {
            await response.SendFileAsync(file, context.RequestAborted);
            return;
        }

        await using var source = File.OpenRead(file);

        await using Stream compressed = encoding == "br"
            ? new BrotliStream(response.Body, CompressionLevel.Optimal, leaveOpen: true)
            : new GZipStream(response.Body, CompressionLevel.Optimal, leaveOpen: true);

        await source.CopyToAsync(compressed, context.RequestAborted);
    }

    /// <summary>
    /// Hashed build output lives for a year. Documents, route data and the
    /// sitemap are revalidated, so a release shows on the next load (FR-009).
    /// </summary>
    private static string CacheControlFor(string path) =>
        path.StartsWith("/assets/", StringComparison.Ordinal) ? Immutable
        : path.StartsWith("/fonts/", StringComparison.Ordinal) || path == "/favicon.svg" ? ADay
        : Revalidate;

    /// <summary>Brotli, else gzip, for text; and never for what is already compressed.</summary>
    private static bool IsCompressible(string contentType) =>
        contentType.StartsWith("text/", StringComparison.Ordinal)
        || contentType.StartsWith("application/javascript", StringComparison.Ordinal)
        || contentType.StartsWith("application/json", StringComparison.Ordinal)
        || contentType.StartsWith("application/xml", StringComparison.Ordinal)
        || contentType.StartsWith("application/manifest+json", StringComparison.Ordinal)
        || contentType.StartsWith("image/svg+xml", StringComparison.Ordinal);

    private static string? Negotiate(IEnumerable<string?> acceptEncoding)
    {
        var accepted = acceptEncoding
            .SelectMany(value => (value ?? "").Split(','))
            .Select(item => item.Replace(" ", "", StringComparison.Ordinal).Split(';'))
            .Where(item => !item.Skip(1).Any(parameter => parameter is "q=0" or "q=0.0" or "q=0.00" or "q=0.000"))
            .Select(item => item[0])
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        return accepted.Contains("br") ? "br" : accepted.Contains("gzip") ? "gzip" : null;
    }

    private static FileExtensionContentTypeProvider Create()
    {
        var provider = new FileExtensionContentTypeProvider();

        // React Router fetches a route's data from <path>.data on every
        // navigation inside the site. Without a type the default provider
        // refuses the extension, and every click would fail while a full page
        // load kept working (research R4).
        provider.Mappings[".data"] = "text/x-script";
        provider.Mappings[".webmanifest"] = "application/manifest+json";

        return provider;
    }
}
