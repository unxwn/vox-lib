namespace VoxLib.Model.Feedback;

/// <summary>
/// Whether the owner has been emailed. <see cref="Sent"/> and
/// <see cref="Undelivered"/> are final; only deletion follows them.
/// </summary>
public enum DeliveryState
{
    Pending,
    Sent,
    Undelivered,
}
