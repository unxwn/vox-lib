using VoxLib.Api.Account;
using VoxLib.Api.Book;
using VoxLib.Api.Library.Contracts.Requests;
using VoxLib.Api.Listening;
using VoxLib.Model.Account;
using VoxLib.Model.Storage;
using VoxLib.Orchestrator.Library;
using SavedBookResponse = VoxLib.Api.Library.Contracts.Responses.SavedBook;
using SavedBooksResponse = VoxLib.Api.Library.Contracts.Responses.SavedBooks;

namespace VoxLib.Api.Library;

/// <summary>
/// The personal library's HTTP surface. The handlers parse, ask the
/// orchestrator and shape the answer; what may be saved is decided there.
/// <para>
/// Signed-in only, only ever the caller's own (the account comes from the
/// session, and nothing in the address or the body can name another), never
/// cached or indexed, and outside the account rate limit for the reason
/// listening is (008 research R5).
/// </para>
/// </summary>
public static class LibraryEndpoints
{
    public static IEndpointRouteBuilder MapLibraryEndpoints(this IEndpointRouteBuilder routes)
    {
        var library = routes
            .MapGroup("/api/account/saved-books")
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>();

        library
            .MapGet(
                "",
                async (
                    PersonalLibrary personal,
                    IAccountSession session,
                    ICoverStorage covers,
                    CancellationToken cancellationToken) =>
                {
                    var saved = await personal.ListAsync(session.Current, cancellationToken);

                    return Results.Ok(
                        new SavedBooksResponse([.. saved.Select(entry => ToResponse(entry, covers))]));
                })
            .WithName("ListSavedBooks")
            .WithSummary("List the caller's saved books")
            .Produces<SavedBooksResponse>()
            .Produces(StatusCodes.Status401Unauthorized);

        library
            .MapGet(
                "/{bookSlug}",
                async (
                    string bookSlug,
                    PersonalLibrary personal,
                    IAccountSession session,
                    ICoverStorage covers,
                    CancellationToken cancellationToken) =>
                {
                    var saved = await personal.FindAsync(session.Current, bookSlug, cancellationToken);

                    // One answer for not saved and no listed book: the client
                    // treats both as "not saved".
                    return saved is null
                        ? Results.Problem(
                            title: "Not saved",
                            detail: $"'{bookSlug}' is not in the library.",
                            statusCode: StatusCodes.Status404NotFound)
                        : Results.Ok(ToResponse(saved, covers));
                })
            .WithName("GetSavedBook")
            .WithSummary("Read whether the caller has saved one book")
            .Produces<SavedBookResponse>()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        library
            .MapPut(
                "/{bookSlug}",
                async (
                    string bookSlug,
                    PersonalLibrary personal,
                    IAccountSession session,
                    CancellationToken cancellationToken,
                    SaveBookRequest? request = null) =>
                {
                    var outcome = await personal.SaveAsync(
                        session.Current,
                        bookSlug,
                        request?.SavedAt,
                        cancellationToken);

                    return outcome switch
                    {
                        SaveOutcome.Saved => Results.NoContent(),
                        SaveOutcome.NotSignedIn => Results.Unauthorized(),
                        _ => Results.Problem(
                            title: "No such book",
                            detail: $"The catalogue has no book '{bookSlug}' to save.",
                            statusCode: StatusCodes.Status404NotFound),
                    };
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("PutSavedBook")
            .WithSummary("Save one book to the caller's library")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        library
            .MapDelete(
                "/{bookSlug}",
                async (
                    string bookSlug,
                    PersonalLibrary personal,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var outcome = await personal.RemoveAsync(session.Current, bookSlug, cancellationToken);

                    return outcome is RemoveOutcome.NotSignedIn
                        ? Results.Unauthorized()
                        : Results.NoContent();
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("DeleteSavedBook")
            .WithSummary("Remove one book from the caller's library")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .Produces(StatusCodes.Status401Unauthorized);

        return routes;
    }

    private static SavedBookResponse ToResponse(SavedBookEntry entry, ICoverStorage covers) =>
        new(BookEndpoints.ToSummary(entry.Book, covers), entry.SavedAt);
}
