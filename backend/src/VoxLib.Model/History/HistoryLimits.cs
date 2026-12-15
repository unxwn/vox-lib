namespace VoxLib.Model.History;

/// <summary>The sizes listening history is held to (012 research R15).</summary>
public static class HistoryLimits
{
    /// <summary>Days an event is kept, counted from the time it ended.</summary>
    public const int RetentionDays = 90;

    /// <summary>Events one account keeps on one book; the oldest go first.</summary>
    public const int MaxPerBook = 500;

    /// <summary>Events in one page of the history across books (021 R8).</summary>
    public const int PageAcrossBooks = 50;

    /// <summary>Events in one request.</summary>
    public const int MaxPerBatch = 100;

    /// <summary>A week of listening in one segment: anything longer is a broken client.</summary>
    public const int MaxSegmentSeconds = 604_800;
}
