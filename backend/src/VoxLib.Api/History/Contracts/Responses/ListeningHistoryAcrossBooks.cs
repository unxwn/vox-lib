using VoxLib.Api.Book.Contracts.Responses;

namespace VoxLib.Api.History.Contracts.Responses;

/// <summary>
/// One entry of the history across books: an event and the slug of the book it
/// belongs to, which names one of <see cref="ListeningHistoryAcrossBooks.Books"/>.
/// </summary>
public sealed record ListeningHistoryAcrossBooksItem(string BookSlug, ListeningEvent Event);

/// <summary>
/// The caller's history across books, newest first by when each event ended,
/// then by id, at most 50 a page and none older than 90 days. Matches
/// specs/021-account-pages/contracts/api.md.
/// </summary>
/// <param name="Items">The page.</param>
/// <param name="Books">Every book named in <c>Items</c>, once, as its own page reads it. No recording address.</param>
/// <param name="Next">Pass as <c>cursor</c> for the next page; null when nothing is older.</param>
public sealed record ListeningHistoryAcrossBooks(
    IReadOnlyList<ListeningHistoryAcrossBooksItem> Items,
    IReadOnlyList<BookDetail> Books,
    string? Next);
