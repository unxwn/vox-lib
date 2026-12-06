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
    /// Writes only if no position is stored for the account and book, or the
    /// stored one has an older <see cref="ListeningPosition.UpdatedAt"/>. One
    /// statement, so two devices saving at once cannot interleave a read and a
    /// write (research R7).
    /// </summary>
    Task SaveIfNewerAsync(ListeningPosition position, CancellationToken cancellationToken);
}
