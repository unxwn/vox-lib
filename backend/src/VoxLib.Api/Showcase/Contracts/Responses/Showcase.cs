using VoxLib.Api.Book.Contracts.Responses;

namespace VoxLib.Api.Showcase.Contracts.Responses;

/// <summary>
/// The home page's two shelves. Matches Showcase in
/// specs/024-home-showcase/contracts/showcase.yaml.
/// </summary>
/// <param name="Recommended">
/// The published books the owner marked, in the owner's order, at most eight.
/// Empty, never absent.
/// </param>
/// <param name="NewArrivals">
/// The most recently added published books that are not in
/// <paramref name="Recommended"/>, newest first, at most four.
/// </param>
public sealed record Showcase(
    IReadOnlyList<BookSummary> Recommended,
    IReadOnlyList<BookSummary> NewArrivals);
