using VoxLib.Api.Book.Contracts.Responses;

namespace VoxLib.Api.Notes.Contracts.Responses;

/// <summary>One book with the caller's notes on it, in book order.</summary>
/// <param name="Book">The book, as its own page reads it.</param>
/// <param name="LatestChange">The newest <c>UpdatedAt</c> among the notes.</param>
/// <param name="Count">How many notes the caller holds on the book.</param>
/// <param name="Notes">Every one of them.</param>
public sealed record NotesOfBook(BookDetail Book, DateTimeOffset LatestChange, int Count, IReadOnlyList<Note> Notes);

/// <summary>
/// The caller's notes grouped by book, the book changed last first, 20 books a
/// page. Matches specs/021-account-pages/contracts/api.md.
/// </summary>
public sealed record NotesAcrossBooks(IReadOnlyList<NotesOfBook> Items, bool HasMore);
