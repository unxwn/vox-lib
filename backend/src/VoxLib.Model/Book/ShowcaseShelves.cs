namespace VoxLib.Model.Book;

/// <summary>
/// The two shelves of the home page, each possibly empty, with no book on both
/// (024 FR-008).
/// </summary>
public sealed record ShowcaseShelves(
    IReadOnlyList<Book> Recommended,
    IReadOnlyList<Book> NewArrivals);
