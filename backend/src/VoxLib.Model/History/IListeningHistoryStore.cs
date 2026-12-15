namespace VoxLib.Model.History;

/// <summary>
/// Where listening history is kept. Implemented in VoxLib.Dal. Every read and
/// write is scoped to an account, so an event id alone never reaches another
/// person's event.
/// </summary>
public interface IListeningHistoryStore
{
    /// <summary>
    /// This account's events on this book whose <see cref="ListeningEvent.EndedAt"/>
    /// is at or after <paramref name="since"/>, newest first by that time and
    /// then by id, at most <see cref="HistoryLimits.MaxPerBook"/>.
    /// </summary>
    Task<IReadOnlyList<ListeningEvent>> ListAsync(
        Guid accountId,
        Guid bookId,
        DateTimeOffset since,
        CancellationToken cancellationToken);

    /// <summary>
    /// This account's events on published books, across books, whose
    /// <see cref="ListeningEvent.EndedAt"/> is at or after <paramref name="since"/>
    /// and strictly after <paramref name="before"/> when given, newest first by
    /// that time and then by id, at most <paramref name="take"/> (021 R8).
    /// </summary>
    Task<IReadOnlyList<ListeningEvent>> ListAcrossBooksAsync(
        Guid accountId,
        DateTimeOffset since,
        HistoryCursor? before,
        int take,
        CancellationToken cancellationToken);

    /// <summary>
    /// In one transaction: skips events that began at or before the book's last
    /// clear, stores the rest (an event whose id is already this account's, of
    /// the same kind, is replaced only by a higher revision), and trims the
    /// book to its newest <see cref="HistoryLimits.MaxPerBook"/>.
    /// </summary>
    Task RecordAsync(
        Guid accountId,
        Guid bookId,
        IReadOnlyList<ListeningEvent> events,
        CancellationToken cancellationToken);

    /// <summary>
    /// Removes every event of this account on this book and keeps the time of
    /// the clear, so an event made before it and delivered later is not stored.
    /// </summary>
    Task ClearAsync(Guid accountId, Guid bookId, DateTimeOffset clearedAt, CancellationToken cancellationToken);

    /// <summary>Removes every event, of every account, that ended before the cutoff. Returns how many.</summary>
    Task<int> ForgetOlderThanAsync(DateTimeOffset cutoff, CancellationToken cancellationToken);
}
