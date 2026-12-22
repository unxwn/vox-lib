namespace VoxLib.Model.Listening;

/// <summary>
/// Where listening positions are kept. Implemented in VoxLib.Dal.
/// </summary>
public interface IListeningPositionStore
{
    /// <summary>This account's position in this book, or null when there is none.</summary>
    Task<ListeningPosition?> FindAsync(
        Guid accountId,
        Guid bookId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Every position of this account, <see cref="ListeningPosition.UpdatedAt"/>
    /// newest first. Includes positions in books that are not listed; the
    /// orchestrator drops those when it resolves the books.
    /// </summary>
    Task<IReadOnlyList<ListeningPosition>> ListAsync(
        Guid accountId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Writes only if no position is stored for the account and book, or the
    /// stored one has an older <see cref="ListeningPosition.UpdatedAt"/>. One
    /// statement, so two devices saving at once cannot interleave a read and a
    /// write (research R7).
    /// </summary>
    Task SaveIfNewerAsync(ListeningPosition position, CancellationToken cancellationToken);

    /// <summary>
    /// Sets <see cref="ListeningPosition.IsHidden"/> on the stored position and
    /// nothing else: <c>updated_at</c>, <c>received_at</c> and <c>device_id</c>
    /// stay, so hiding never counts as a listen. False when there is no position.
    /// </summary>
    Task<bool> SetHiddenAsync(
        Guid accountId,
        Guid bookId,
        bool hidden,
        CancellationToken cancellationToken);
}
