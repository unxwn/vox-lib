namespace VoxLib.Model.History;

/// <summary>
/// Where one page of the across-books history ended (021 data-model §1). The
/// next page holds the events strictly after it in the order the history is
/// listed: newest first by <see cref="EndedAt"/>, ties by <see cref="Id"/>
/// descending.
/// </summary>
/// <param name="EndedAt">The end time of the last event of the previous page.</param>
/// <param name="Id">That event's id.</param>
public sealed record HistoryCursor(DateTimeOffset EndedAt, Guid Id);
