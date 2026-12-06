namespace VoxLib.Dal.Library;

/// <summary>
/// One row of <c>saved_books</c>: one person's save of one book.
/// </summary>
public sealed class SavedBookDao
{
    public Guid AccountId { get; set; }

    public Guid BookId { get; set; }

    /// <summary>The server's time of the first save.</summary>
    public DateTimeOffset SavedAt { get; set; }
}
