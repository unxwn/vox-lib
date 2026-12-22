namespace VoxLib.Model.Book;

/// <summary>
/// The books the home page shows before anything else: the owner's choice and
/// the most recent additions. Implemented in VoxLib.Orchestrator.
/// </summary>
public interface IShowcase
{
    Task<ShowcaseShelves> ReadAsync(CancellationToken cancellationToken);
}
