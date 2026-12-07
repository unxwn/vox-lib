using VoxLib.Api.Book.Contracts.Responses;

namespace VoxLib.Api.Library.Contracts.Responses;

/// <summary>
/// One book in the caller's library. Matches SavedBook in
/// specs/008-personal-library/contracts/library.yaml.
/// </summary>
/// <param name="Book">The book as a list shows it; no link to a recording.</param>
/// <param name="SavedAt">When the book was first saved, by the server's clock.</param>
public sealed record SavedBook(BookSummary Book, DateTimeOffset SavedAt);
