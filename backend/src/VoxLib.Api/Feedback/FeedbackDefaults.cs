namespace VoxLib.Api.Feedback;

/// <summary>
/// The numbers feedback has to state. Kept apart from the account ones because
/// the two budgets are separate on purpose (research R6).
/// </summary>
public static class FeedbackDefaults
{
    /// <summary>
    /// The largest valid body is under 20 KB (4000 characters as UTF-8 is at
    /// most 12 KB, plus the short fields). Kestrel's default of 30 MB would let
    /// one request hold 30 MB while JSON binding reads it (research R12).
    /// </summary>
    public const int MaxRequestBodyBytes = 32 * 1024;
}
