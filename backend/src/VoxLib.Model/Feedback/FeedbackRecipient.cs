namespace VoxLib.Model.Feedback;

/// <summary>
/// Who receives feedback, from configuration. Without an address messages are
/// still stored and wait; nothing is lost and nothing is sent.
/// </summary>
public sealed record FeedbackRecipient(string? Address)
{
    public bool IsConfigured => !string.IsNullOrWhiteSpace(Address);
}
