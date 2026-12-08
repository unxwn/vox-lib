namespace VoxLib.Dal.History;

/// <summary>
/// One row of <c>listening_events</c>: one thing that happened while one person
/// listened to one book. The id is made by the client.
/// </summary>
public sealed class ListeningEventDao
{
    public Guid Id { get; set; }

    public Guid AccountId { get; set; }

    public Guid BookId { get; set; }

    public Guid DeviceId { get; set; }

    /// <summary>The kind's camel-case name: <c>segment</c>, <c>pause</c>, <c>jump</c> and so on.</summary>
    public string Kind { get; set; } = string.Empty;

    /// <summary>Jumps only, as a camel-case name.</summary>
    public string? Cause { get; set; }

    public int? FromChapter { get; set; }

    public int? FromOffset { get; set; }

    public int ToChapter { get; set; }

    public int ToOffset { get; set; }

    public DateTimeOffset OccurredAt { get; set; }

    public DateTimeOffset EndedAt { get; set; }

    public int? DurationSeconds { get; set; }

    public int Revision { get; set; }

    /// <summary>The server's time of the last write, for diagnosis only. Nothing compares it.</summary>
    public DateTimeOffset ReceivedAt { get; set; }
}
