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
            response.Headers.CacheControl = "no-store";
            response.Headers["X-Robots-Tag"] = "noindex";
            return Task.CompletedTask;
        });

        return next(context);
    }
}
