namespace VoxLib.Api.Listening;

/// <summary>
/// Marks a response as personal and short-lived: no cache may keep it, and no
/// crawler may index it (research R9). A grant expires in minutes, so a cached
/// copy could only ever be replayed.
/// <para>
/// Set when the response starts, so an answer written by the exception handler
/// carries the headers too.
/// </para>
/// </summary>
public sealed class NoStoreFilter : IEndpointFilter
{
    public ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        var response = context.HttpContext.Response;

        response.OnStarting(() =>
        {
            Apply(response);
            return Task.CompletedTask;
        });

        return next(context);
    }

    /// <summary>
    /// The two headers themselves, for a refusal that never reaches an endpoint
    /// and so never meets the filter: a 401 is as personal as the answer it
    /// stands in for.
    /// </summary>
    public static void Apply(HttpResponse response)
    {
        response.Headers.CacheControl = "no-store";
        response.Headers["X-Robots-Tag"] = "noindex";
    }
}
