using VoxLib.Api.Book;
using VoxLib.Model.Book;
using VoxLib.Model.Storage;

namespace VoxLib.Api.Showcase;

/// <summary>
/// The home page's shelves as a resource. The handler shapes the answer; which
/// books are on which shelf is decided by <see cref="IShowcase"/>.
/// </summary>
public static class ShowcaseEndpoints
{
    public static IEndpointRouteBuilder MapShowcaseEndpoints(this IEndpointRouteBuilder routes)
    {
        routes
            .MapGet(
                "/api/showcase",
                async (IShowcase showcase, ICoverStorage covers, CancellationToken cancellationToken) =>
                {
                    var shelves = await showcase.ReadAsync(cancellationToken);

                    // The catalogue's own conversion, so a card on a shelf is the
                    // card in the catalogue (024 FR-010).
                    return Results.Ok(
                        new Contracts.Responses.Showcase(
                            [.. shelves.Recommended.Select(book => BookEndpoints.ToSummary(book, covers))],
                            [.. shelves.NewArrivals.Select(book => BookEndpoints.ToSummary(book, covers))]));
                })
            .WithName("GetShowcase")
            .WithSummary("The recommended books and the newest arrivals, for the home page")
            .Produces<Contracts.Responses.Showcase>();

        return routes;
    }
}
