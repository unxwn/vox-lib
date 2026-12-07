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
            catch (Exception failure)
            {
                // The exception handler outside this answers after the throw, so
                // the response has no status yet; say what it will be.
                status = StatusOf(context, failure);
                throw;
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

    /// <summary>
    /// The status an exception ends in: the one the framework gave a malformed
    /// request, 499 when the caller went away first (the response is never read),
    /// otherwise a server fault. Kept in step with the exception handler's selector
    /// in <c>Program.cs</c>.
    /// </summary>
    public static int StatusOf(HttpContext context, Exception failure) =>
        failure switch
        {
            BadHttpRequestException badRequest => badRequest.StatusCode,
            OperationCanceledException when context.RequestAborted.IsCancellationRequested => 499,
            _ => StatusCodes.Status500InternalServerError,
        };
}
