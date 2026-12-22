using VoxLib.Model.Book;

namespace VoxLib.Orchestrator.Book;

/// <summary>
/// What the home page shows first: the owner's recommendations in the owner's
/// order, then the newest additions that the first shelf has not already shown.
/// The endpoint shapes the answer; the limits and the no-repeat rule are here
/// (024 R4).
/// </summary>
public sealed class Showcase(IBookRepository books) : IShowcase
{
    /// <summary>Two rows of cards on a wide screen (024 clarification 1).</summary>
    public const int RecommendedLimit = 8;

    /// <summary>One row of cards, as «Продовжити слухати» shows (024 clarification 1).</summary>
    public const int NewArrivalsLimit = 4;

    public async Task<ShowcaseShelves> ReadAsync(CancellationToken cancellationToken)
    {
        var recommended = await books.ListRecommendedAsync(RecommendedLimit, cancellationToken);

        // Only the books actually on the first shelf are left out: a ninth marked
        // book is not shown there and may appear here, but no book is on both
        // (024 FR-008).
        var newArrivals = await books.ListNewestAsync(
            NewArrivalsLimit,
            [.. recommended.Select(book => book.Id)],
            cancellationToken);

        return new ShowcaseShelves(recommended, newArrivals);
    }
}
