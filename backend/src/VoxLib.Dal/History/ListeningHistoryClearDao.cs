namespace VoxLib.Dal.History;

/// <summary>
/// One row of <c>listening_history_clears</c>: when one person last cleared one
/// book's history. Events that began before it are never stored, so a device
/// that was offline during the clear cannot bring the history back.
/// </summary>
public sealed class ListeningHistoryClearDao
{
    public Guid AccountId { get; set; }

    public Guid BookId { get; set; }

    public DateTimeOffset ClearedAt { get; set; }
}
