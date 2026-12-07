using Microsoft.AspNetCore.Mvc;

namespace VoxLib.Api.Feedback;

/// <summary>
/// The refusal feedback can give besides a field problem, in Ukrainian.
/// </summary>
public static class FeedbackProblems
{
    /// <summary>
    /// Unlike the account answer, this one tells the real wait: nothing about a
    /// message limit has to look like anything else, so the person is told when
    /// they may write again, in whole minutes rounded up (FR-027).
    /// </summary>
    public static ProblemDetails TooManyMessages(TimeSpan retryAfter) =>
        new()
        {
            Type = "https://vox-lib/problems/too-many-messages",
            Title = "Забагато повідомлень",
            Detail =
                "З цієї мережі надіслано забагато повідомлень. Спробуйте ще раз через "
                    + $"{Math.Max(1, (int)Math.Ceiling(retryAfter.TotalMinutes))} хв.",
            Status = StatusCodes.Status429TooManyRequests,
        };
}
