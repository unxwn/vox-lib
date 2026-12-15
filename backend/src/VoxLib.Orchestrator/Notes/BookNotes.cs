using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.Notes;
using DomainBook = VoxLib.Model.Book.Book;

namespace VoxLib.Orchestrator.Notes;

/// <summary>
/// A note as the wire names it: the chapter by its one-based position and
/// title, not by its identity.
/// </summary>
public sealed record NoteInBook(BookNote Note, int ChapterPosition, string ChapterTitle);

/// <summary>What listing a book's notes came to.</summary>
public abstract record ListNotesOutcome
{
    private ListNotesOutcome()
    {
    }

    public sealed record Listed(IReadOnlyList<NoteInBook> Notes) : ListNotesOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : ListNotesOutcome;

    /// <summary>No listed book with that slug.</summary>
    public sealed record NoSuchBook : ListNotesOutcome;
}

/// <summary>One book of the notes across books: the book, the newest change and its notes in book order.</summary>
public sealed record NotesOfBook(DomainBook Book, DateTimeOffset LatestChange, IReadOnlyList<NoteInBook> Notes);

/// <summary>What listing the notes across books came to.</summary>
public abstract record ListNotesAcrossBooksOutcome
{
    private ListNotesAcrossBooksOutcome()
    {
    }

    /// <summary>One page of books, the one changed last first; a page past the end is empty.</summary>
    public sealed record Listed(IReadOnlyList<NotesOfBook> Groups, bool HasMore) : ListNotesAcrossBooksOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : ListNotesAcrossBooksOutcome;
}

/// <summary>What writing a note came to, whether it was made or changed.</summary>
public abstract record WriteNoteOutcome
{
    private WriteNoteOutcome()
    {
    }

    /// <summary>Stored: made, or its chapter, moment and text changed.</summary>
    public sealed record Written(NoteInBook Note) : WriteNoteOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : WriteNoteOutcome;

    /// <summary>No listed book with that slug.</summary>
    public sealed record NoSuchBook : WriteNoteOutcome;

    /// <summary>The book has no chapter at that position, on a create or on a change.</summary>
    public sealed record NoSuchChapter : WriteNoteOutcome;

    /// <summary>
    /// The note to change is not there: it does not exist, is another
    /// account's, or is on another book. One outcome for all three, so an id
    /// tells a caller nothing about anyone else.
    /// </summary>
    public sealed record NoSuchNote : WriteNoteOutcome;

    /// <summary>The text is empty after trimming, or longer than <see cref="NoteLimits.MaxLength"/>.</summary>
    public sealed record InvalidText : WriteNoteOutcome;

    /// <summary>The account already holds <see cref="NoteLimits.MaxPerBook"/> notes on the book.</summary>
    public sealed record LimitReached : WriteNoteOutcome;
}

/// <summary>What removing a note came to.</summary>
public abstract record RemoveNoteOutcome
{
    private RemoveNoteOutcome()
    {
    }

    /// <summary>Not there now, whether or not it was before, and whoever it belonged to.</summary>
    public sealed record Removed : RemoveNoteOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : RemoveNoteOutcome;
}

/// <summary>
/// A person's notes on the books they listen to (011 research R11). Books are
/// resolved through <see cref="IBookRepository"/>, which returns listed books
/// only, so a note on an unlisted book is absent from every answer and returns
/// with the book. The limits are enforced here, not in the handlers, and the
/// account is always the listener's own, taken from the session.
/// </summary>
public sealed class BookNotes(
    IBookRepository books,
    INoteStore notes,
    TimeProvider clock)
{
    public async Task<ListNotesOutcome> ListAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new ListNotesOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null)
        {
            return new ListNotesOutcome.NoSuchBook();
        }

        var stored = await notes.ListAsync(accountId, book.Id, cancellationToken);

        return new ListNotesOutcome.Listed([.. stored.Select(note => InBook(book, note)).OfType<NoteInBook>()]);
    }

    /// <summary>
    /// The listener's notes on every listed book, grouped by book, the book
    /// whose newest note changed last first, <see cref="NoteLimits.BooksPerPage"/>
    /// books a page (021 R8). Reads one more book than a page to decide
    /// <c>HasMore</c>; a book that did not come back is dropped.
    /// </summary>
    public async Task<ListNotesAcrossBooksOutcome> ListAcrossBooksAsync(
        Listener listener,
        int page,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new ListNotesAcrossBooksOutcome.NotSignedIn();
        }

        var read = await notes.ListBooksWithNotesAsync(
            accountId,
            (page - 1) * NoteLimits.BooksPerPage,
            NoteLimits.BooksPerPage + 1,
            cancellationToken);

        var shown = read.Take(NoteLimits.BooksPerPage).ToList();
        var hasMore = read.Count > NoteLimits.BooksPerPage;

        var ids = shown.Select(item => item.BookId).ToList();
        var found = (await books.FindByIdsAsync(ids, cancellationToken)).ToDictionary(book => book.Id);
        var stored = (await notes.ListForBooksAsync(accountId, ids, cancellationToken))
            .ToLookup(note => note.BookId);

        var groups = new List<NotesOfBook>();

        foreach (var item in shown)
        {
            if (!found.TryGetValue(item.BookId, out var book))
            {
                continue;
            }

            groups.Add(
                new NotesOfBook(
                    book,
                    item.LatestChange,
                    [.. stored[item.BookId].Select(note => InBook(book, note)).OfType<NoteInBook>()]));
        }

        return new ListNotesAcrossBooksOutcome.Listed(groups, hasMore);
    }

    public async Task<WriteNoteOutcome> CreateAsync(
        Listener listener,
        string slug,
        int chapterPosition,
        int offsetSeconds,
        string? text,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new WriteNoteOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null)
        {
            return new WriteNoteOutcome.NoSuchBook();
        }

        var chapter = book.Chapters.FirstOrDefault(chapter => chapter.Position == chapterPosition);

        if (chapter is null)
        {
            return new WriteNoteOutcome.NoSuchChapter();
        }

        if (BookNote.NormaliseText(text) is not { } normalised)
        {
            return new WriteNoteOutcome.InvalidText();
        }

        if (await notes.CountAsync(accountId, book.Id, cancellationToken) >= NoteLimits.MaxPerBook)
        {
            return new WriteNoteOutcome.LimitReached();
        }

        var now = Stored(clock.GetUtcNow());
        var note = new BookNote
        {
            Id = Guid.NewGuid(),
            AccountId = accountId,
            BookId = book.Id,
            ChapterId = chapter.Id,
            OffsetSeconds = offsetSeconds,
            Text = normalised,
            CreatedAt = now,
            UpdatedAt = now,
        };

        await notes.AddAsync(note, cancellationToken);

        return new WriteNoteOutcome.Written(new NoteInBook(note, chapter.Position, chapter.Title));
    }

    public async Task<WriteNoteOutcome> ChangeAsync(
        Listener listener,
        string slug,
        Guid noteId,
        int chapterPosition,
        int offsetSeconds,
        string? text,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new WriteNoteOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);
        var existing = book is null ? null : await notes.FindAsync(accountId, noteId, cancellationToken);

        if (book is null || existing is null || existing.BookId != book.Id)
        {
            return new WriteNoteOutcome.NoSuchNote();
        }

        var chapter = book.Chapters.FirstOrDefault(chapter => chapter.Position == chapterPosition);

        if (chapter is null)
        {
            return new WriteNoteOutcome.NoSuchChapter();
        }

        if (BookNote.NormaliseText(text) is not { } normalised)
        {
            return new WriteNoteOutcome.InvalidText();
        }

        var changed = await notes.UpdateAsync(
            accountId,
            noteId,
            chapter.Id,
            offsetSeconds,
            normalised,
            Stored(clock.GetUtcNow()),
            cancellationToken);

        return changed is not null && InBook(book, changed) is { } entry
            ? new WriteNoteOutcome.Written(entry)
            : new WriteNoteOutcome.NoSuchNote();
    }

    public async Task<RemoveNoteOutcome> RemoveAsync(
        Listener listener,
        string slug,
        Guid noteId,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new RemoveNoteOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is not null)
        {
            await notes.RemoveAsync(accountId, book.Id, noteId, cancellationToken);
        }

        return new RemoveNoteOutcome.Removed();
    }

    /// <summary>
    /// The time as PostgreSQL will keep it, to the microsecond, so what a write
    /// answers is what a later read answers.
    /// </summary>
    private static DateTimeOffset Stored(DateTimeOffset time) =>
        time.ToUniversalTime().AddTicks(-(time.Ticks % 10));

    /// <summary>The note as the wire names it, or null when its chapter is gone.</summary>
    private static NoteInBook? InBook(DomainBook book, BookNote note)
    {
        var chapter = book.Chapters.FirstOrDefault(chapter => chapter.Id == note.ChapterId);

        return chapter is null ? null : new NoteInBook(note, chapter.Position, chapter.Title);
    }
}
