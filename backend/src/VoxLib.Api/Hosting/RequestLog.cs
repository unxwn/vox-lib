using System.Diagnostics;

namespace VoxLib.Api.Hosting;

/// <summary>
/// One line per request: method, path, status, duration and the client address
/// (research R19, FR-042).
/// <para>
/// The path is logged without its query string, because confirmation and
/// recovery links carry their tokens there and those addresses are served by
/// this host. Nothing else of the request is logged: not a header, a cookie or
/// a body. Signed audio addresses never pass through the API, so they are not
/// here either.
/// </para>
/// </summary>
public static class RequestLog
{
    public static IApplicationBuilder UseRequestLog(this WebApplication app)
    {
        var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("VoxLib.Api.Requests");

        return app.Use(async (context, next) =>
        {
            var started = Stopwatch.GetTimestamp();
            var status = StatusCodes.Status500InternalServerError;

            try
            {
                await next();

                status = context.Response.StatusCode;
            }
            finally
            {
                logger.LogInformation(
                    "{Method} {Path} {Status} {ElapsedMs}ms {Client}",
                    context.Request.Method,
                    context.Request.Path.Value,
                    status,
                    (long)Stopwatch.GetElapsedTime(started).TotalMilliseconds,
                    context.Connection.RemoteIpAddress);
            }
        });
    }
}
