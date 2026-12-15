namespace VoxLib.Model.Notes;

/// <summary>The sizes a note and a person's notes on a book are held to (011 FR-012, FR-019).</summary>
public static class NoteLimits
{
    /// <summary>Characters in a note's text, after surrounding whitespace is removed.</summary>
    public const int MaxLength = 2000;

    /// <summary>
    /// Notes one account may hold on one book. A guard against abuse rather
    /// than an invariant: two tabs racing at 499 may end at 501.
    /// </summary>
    public const int MaxPerBook = 500;

    /// <summary>Books in one page of the notes across books (021 R8).</summary>
    public const int BooksPerPage = 20;
}
