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

    public const string ByClientPolicy = "feedback-by-client";

    /// <summary>
    /// Counted per client address and apart from the account budget: sharing
    /// one would let a junk sender spend a school's sign-in allowance, and would
    /// stop a person locked out of signing in from reporting it (research R6).
    /// </summary>
    public const int MessagesPerClientWindow = 10;

    public static readonly TimeSpan ClientWindow = TimeSpan.FromHours(1);
}
