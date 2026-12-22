namespace VoxLib.Dal.Listening;

/// <summary>
/// One row of <c>listening_positions</c>: one person's position in one book.
/// </summary>
public sealed class ListeningPositionDao
{
    public Guid AccountId { get; set; }

    public Guid BookId { get; set; }

    public Guid ChapterId { get; set; }

    public TimeSpan Offset { get; set; }

    public bool IsFinished { get; set; }

    /// <summary>The client's time, capped at the server's. Compared for most recent wins.</summary>
    public DateTimeOffset UpdatedAt { get; set; }

    /// <summary>The device whose save this is (012). Null for rows saved before it.</summary>
    public Guid? DeviceId { get; set; }

    /// <summary>True while the book is off «Продовжити слухати» (023). Cleared by any newer report.</summary>
    public bool IsHidden { get; set; }

    /// <summary>The server's time of the write, for diagnosis only. Nothing compares it.</summary>
    public DateTimeOffset ReceivedAt { get; set; }
}
