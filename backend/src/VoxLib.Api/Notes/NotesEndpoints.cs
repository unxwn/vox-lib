using VoxLib.Api.Account;
using VoxLib.Api.Book;
using VoxLib.Api.Listening;
using VoxLib.Api.Notes.Contracts.Requests;
using VoxLib.Model.Account;
using VoxLib.Model.Notes;
using VoxLib.Model.Storage;
using VoxLib.Orchestrator.Notes;
using NoteResponse = VoxLib.Api.Notes.Contracts.Responses.Note;
using NotesAcrossBooksResponse = VoxLib.Api.Notes.Contracts.Responses.NotesAcrossBooks;
using NotesOfBookResponse = VoxLib.Api.Notes.Contracts.Responses.NotesOfBook;
using NotesResponse = VoxLib.Api.Notes.Contracts.Responses.Notes;

namespace VoxLib.Api.Notes;

/// <summary>
/// Book notes' HTTP surface. The handlers parse, ask the orchestrator and shape
/// the answer; what a note may hold is decided there.
/// <para>
/// Signed-in only, only ever the caller's own (the account comes from the
/// session, and nothing in the address or the body can name another), never
/// cached or indexed, and outside the account rate limit for the reason
/// listening and the library are: it exists to slow down guessing credentials,
/// which nothing here accepts, and the browser suite shares one address.
/// </para>
/// </summary>
public static class NotesEndpoints
{
    private const string TextField = "text";

    public static IEndpointRouteBuilder MapNotesEndpoints(this IEndpointRouteBuilder routes)
    {
        // The caller's notes across books (021 R8): the same rules as the
        // per-book group, without a book in the address.
        routes
            .MapGroup("/api/account/notes")
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .MapGet(
                "",
                async (
                    int? page,
                    BookNotes book,
                    IAccountSession session,
                    ICoverStorage covers,
                    CancellationToken cancellationToken) =>
                {
                    if (page is < 1)
                    {
                        return Results.ValidationProblem(
                            new Dictionary<string, string[]> { ["page"] = ["A page from 1 is required."] },
                            title: "Invalid notes query",
                            detail: "The page does not fit this collection.");
                    }

                    // Past what an offset can express, so past the end: the skip below would overflow.
                    if (page > int.MaxValue / NoteLimits.BooksPerPage)
                    {
                        return Results.Ok(new NotesAcrossBooksResponse([], false));
                    }

                    var outcome = await book.ListAcrossBooksAsync(session.Current, page ?? 1, cancellationToken);

                    return outcome switch
                    {
                        ListNotesAcrossBooksOutcome.Listed listed => Results.Ok(
                            new NotesAcrossBooksResponse(
                                [
                                    .. listed.Groups.Select(group => new NotesOfBookResponse(
                                        BookEndpoints.ToDetail(group.Book, covers),
                                        group.LatestChange,
                                        group.Notes.Count,
                                        [.. group.Notes.Select(ToResponse)])),
                                ],
                                listed.HasMore)),
                        _ => Results.Unauthorized(),
                    };
                })
            .WithName("ListNotesAcrossBooks")
            .WithSummary("List the caller's notes grouped by book, the book changed last first")
            .Produces<NotesAcrossBooksResponse>()
            .ProducesValidationProblem()
            .Produces(StatusCodes.Status401Unauthorized);

        var notes = routes
            .MapGroup("/api/account/notes/{bookSlug}")
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>();

        notes
            .MapGet(
                "",
                async (
                    string bookSlug,
                    BookNotes book,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var outcome = await book.ListAsync(session.Current, bookSlug, cancellationToken);

                    return outcome switch
                    {
                        ListNotesOutcome.Listed listed => Results.Ok(
                            new NotesResponse([.. listed.Notes.Select(ToResponse)])),
                        ListNotesOutcome.NotSignedIn => Results.Unauthorized(),
                        _ => NoSuchBook(bookSlug),
                    };
                })
            .WithName("ListBookNotes")
            .WithSummary("List the caller's notes on one book, in book order")
            .Produces<NotesResponse>()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        notes
            .MapPost(
                "",
                async (
                    string bookSlug,
                    CreateNoteRequest request,
                    BookNotes book,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var errors = Validate(request.ChapterPosition, request.OffsetSeconds, request.Text);

                    if (errors.Count > 0)
                    {
                        return InvalidNote(errors);
                    }

                    var outcome = await book.CreateAsync(
                        session.Current,
                        bookSlug,
                        request.ChapterPosition!.Value,
                        request.OffsetSeconds!.Value,
                        request.Text,
                        cancellationToken);

                    return outcome switch
                    {
                        WriteNoteOutcome.Written written => Results.Created(
                            $"/api/account/notes/{bookSlug}/{written.Note.Note.Id}",
                            ToResponse(written.Note)),

                        WriteNoteOutcome.NotSignedIn => Results.Unauthorized(),

                        WriteNoteOutcome.InvalidText => InvalidNote(TextProblem()),

                        WriteNoteOutcome.LimitReached => Results.Problem(
                            title: "Note limit reached",
                            detail: $"You already have {NoteLimits.MaxPerBook} notes on this book.",
                            statusCode: StatusCodes.Status409Conflict),

                        WriteNoteOutcome.NoSuchChapter => Results.Problem(
                            title: "No such chapter",
                            detail: $"'{bookSlug}' has no chapter at position {request.ChapterPosition}.",
                            statusCode: StatusCodes.Status404NotFound),

                        _ => NoSuchBook(bookSlug),
                    };
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("CreateBookNote")
            .WithSummary("Write a note at a chapter and moment of one book")
            .Produces<NoteResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        notes
            .MapPut(
                "/{noteId:guid}",
                async (
                    string bookSlug,
                    Guid noteId,
                    ChangeNoteRequest request,
                    BookNotes book,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var errors = Validate(request.ChapterPosition, request.OffsetSeconds, request.Text);

                    if (errors.Count > 0)
                    {
                        return InvalidNote(errors);
                    }

                    var outcome = await book.ChangeAsync(
                        session.Current,
                        bookSlug,
                        noteId,
                        request.ChapterPosition!.Value,
                        request.OffsetSeconds!.Value,
                        request.Text,
                        cancellationToken);

                    return outcome switch
                    {
                        WriteNoteOutcome.Written written => Results.Ok(ToResponse(written.Note)),
                        WriteNoteOutcome.NotSignedIn => Results.Unauthorized(),
                        WriteNoteOutcome.InvalidText => InvalidNote(TextProblem()),

                        // A 400 and not a 404: the address names a note that
                        // exists, and a 404 would read as "the note is gone".
                        WriteNoteOutcome.NoSuchChapter => InvalidNote(
                            new Dictionary<string, string[]>
                            {
                                ["chapterPosition"] = ["The book has no chapter at that position."],
                            }),

                        // One answer for no such note, another account's and
                        // another book's, so an id tells nothing about anyone.
                        _ => Results.Problem(
                            title: "No such note",
                            detail: "There is no note of yours with that address.",
                            statusCode: StatusCodes.Status404NotFound),
                    };
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("ChangeBookNote")
            .WithSummary("Change the chapter, moment and text of one of the caller's notes")
            .Produces<NoteResponse>()
            .ProducesValidationProblem()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        notes
            .MapDelete(
                "/{noteId:guid}",
                async (
                    string bookSlug,
                    Guid noteId,
                    BookNotes book,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var outcome = await book.RemoveAsync(session.Current, bookSlug, noteId, cancellationToken);

                    return outcome is RemoveNoteOutcome.NotSignedIn
                        ? Results.Unauthorized()
                        : Results.NoContent();
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("DeleteBookNote")
            .WithSummary("Remove one of the caller's notes")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .Produces(StatusCodes.Status401Unauthorized);

        return routes;
    }

    private static NoteResponse ToResponse(NoteInBook entry) =>
        new(
            entry.Note.Id,
            entry.ChapterPosition,
            entry.ChapterTitle,
            entry.Note.OffsetSeconds,
            entry.Note.Text,
            entry.Note.CreatedAt,
            entry.Note.UpdatedAt);

    /// <summary>
    /// The shape every field has to have before the book is looked at. Whether
    /// the chapter exists is the book's question, and whether the text fits is
    /// the note's; both are answered in the orchestrator.
    /// </summary>
    private static Dictionary<string, string[]> Validate(int? chapterPosition, int? offsetSeconds, string? text)
    {
        var errors = new Dictionary<string, string[]>();

        if (chapterPosition is not >= 1)
        {
            errors["chapterPosition"] = ["A chapter position of 1 or more is required."];
        }

        if (offsetSeconds is not >= 0)
        {
            errors["offsetSeconds"] = ["An offset of 0 seconds or more is required."];
        }

        if (text is null)
        {
            errors[TextField] = TextProblem()[TextField];
        }

        return errors;
    }

    private static Dictionary<string, string[]> TextProblem() =>
        new()
        {
            [TextField] = [$"A note of 1 to {NoteLimits.MaxLength} characters is required."],
        };

    private static IResult InvalidNote(Dictionary<string, string[]> errors) =>
        Results.ValidationProblem(
            errors,
            title: "Invalid note",
            detail: "The note does not fit what a note can hold.");

    private static IResult NoSuchBook(string bookSlug) =>
        Results.Problem(
            title: "No such book",
            detail: $"The catalogue has no book '{bookSlug}'.",
            statusCode: StatusCodes.Status404NotFound);
}
