using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Book;
using VoxLib.Model.Notes;

namespace VoxLib.Dal.Notes;

/// <summary>
/// Book notes in PostgreSQL, many rows per person per book.
/// </summary>
public sealed class BookNoteStore(VoxLibDbContext database) : INoteStore
{
    public async Task<IReadOnlyList<BookNote>> ListAsync(
        Guid accountId,
        Guid bookId,
        CancellationToken cancellationToken)
    {
        // Book order needs the chapter's position, which the note does not
        // carry, so the order is written here against the chapters table.
        var rows = await database.BookNotes
            .AsNoTracking()
            .Where(note => note.AccountId == accountId && note.BookId == bookId)
            .OrderBy(note => database.Chapters
                .Where(chapter => chapter.Id == note.ChapterId)
                .Select(chapter => chapter.Position)
                .First())
            .ThenBy(note => note.OffsetSeconds)
            .ThenBy(note => note.CreatedAt)
            .ThenBy(note => note.Id)
            .ToListAsync(cancellationToken);

        return [.. rows.Select(ToDomain)];
    }

    public async Task<IReadOnlyList<BookWithNotes>> ListBooksWithNotesAsync(
        Guid accountId,
        int skip,
        int take,
        CancellationToken cancellationToken)
    {
        var groups = await database.BookNotes
            .AsNoTracking()
            .Where(note => note.AccountId == accountId)
            .Where(note => database.Books.Any(book =>
                book.Id == note.BookId && book.PublicationState == PublicationState.Published))
            .GroupBy(note => note.BookId)
            .Select(group => new
            {
                BookId = group.Key,
                LatestChange = group.Max(note => note.UpdatedAt),
                Count = group.Count(),
            })
            .OrderByDescending(group => group.LatestChange)
            .ThenBy(group => group.BookId)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);

        return [.. groups.Select(group => new BookWithNotes(group.BookId, group.LatestChange, group.Count))];
    }

    public async Task<IReadOnlyList<BookNote>> ListForBooksAsync(
        Guid accountId,
        IReadOnlyCollection<Guid> bookIds,
        CancellationToken cancellationToken)
    {
        if (bookIds.Count == 0)
        {
            return [];
        }

        // Book order inside each book, as ListAsync gives it; the caller groups.
        var rows = await database.BookNotes
            .AsNoTracking()
            .Where(note => note.AccountId == accountId && bookIds.Contains(note.BookId))
            .OrderBy(note => database.Chapters
                .Where(chapter => chapter.Id == note.ChapterId)
                .Select(chapter => chapter.Position)
                .First())
            .ThenBy(note => note.OffsetSeconds)
            .ThenBy(note => note.CreatedAt)
            .ThenBy(note => note.Id)
            .ToListAsync(cancellationToken);

        return [.. rows.Select(ToDomain)];
    }

    public async Task<BookNote?> FindAsync(Guid accountId, Guid noteId, CancellationToken cancellationToken)
    {
        var row = await database.BookNotes
            .AsNoTracking()
            .SingleOrDefaultAsync(note => note.AccountId == accountId && note.Id == noteId, cancellationToken);

        return row is null ? null : ToDomain(row);
    }

    public Task<int> CountAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken) =>
        database.BookNotes.CountAsync(
            note => note.AccountId == accountId && note.BookId == bookId,
            cancellationToken);

    public async Task AddAsync(BookNote note, CancellationToken cancellationToken)
    {
        database.BookNotes.Add(
            new BookNoteDao
            {
                Id = note.Id,
                AccountId = note.AccountId,
                BookId = note.BookId,
                ChapterId = note.ChapterId,
                OffsetSeconds = note.OffsetSeconds,
                Text = note.Text,
                // timestamptz accepts only UTC values from Npgsql.
                CreatedAt = note.CreatedAt.ToUniversalTime(),
                UpdatedAt = note.UpdatedAt.ToUniversalTime(),
            });

        await database.SaveChangesAsync(cancellationToken);
    }

    public async Task<BookNote?> UpdateAsync(
        Guid accountId,
        Guid noteId,
        Guid chapterId,
        int offsetSeconds,
        string text,
        DateTimeOffset updatedAt,
        CancellationToken cancellationToken)
    {
        var row = await database.BookNotes
            .SingleOrDefaultAsync(note => note.AccountId == accountId && note.Id == noteId, cancellationToken);

        if (row is null)
        {
            return null;
        }

        row.ChapterId = chapterId;
        row.OffsetSeconds = offsetSeconds;
        row.Text = text;
        row.UpdatedAt = updatedAt.ToUniversalTime();

        await database.SaveChangesAsync(cancellationToken);

        return ToDomain(row);
    }

    public Task RemoveAsync(Guid accountId, Guid bookId, Guid noteId, CancellationToken cancellationToken) =>
        database.BookNotes
            .Where(note => note.AccountId == accountId && note.BookId == bookId && note.Id == noteId)
            .ExecuteDeleteAsync(cancellationToken);

    private static BookNote ToDomain(BookNoteDao row) =>
        new()
        {
            Id = row.Id,
            AccountId = row.AccountId,
            BookId = row.BookId,
            ChapterId = row.ChapterId,
            OffsetSeconds = row.OffsetSeconds,
            Text = row.Text,
            CreatedAt = row.CreatedAt,
            UpdatedAt = row.UpdatedAt,
        };
}
