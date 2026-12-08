namespace VoxLib.Dal.Notes;

/// <summary>
/// One row of <c>book_notes</c>: one person's note on one moment of one book.
/// </summary>
public sealed class BookNoteDao
{
    public Guid Id { get; set; }

    public Guid AccountId { get; set; }

    public Guid BookId { get; set; }

    public Guid ChapterId { get; set; }

    public int OffsetSeconds { get; set; }

    public string Text { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
