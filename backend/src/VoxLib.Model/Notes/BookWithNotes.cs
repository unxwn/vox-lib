namespace VoxLib.Model.Notes;

/// <summary>
/// A published book on which an account holds notes, with when the newest of
/// them changed and how many there are (021 data-model §1).
/// </summary>
public sealed record BookWithNotes(Guid BookId, DateTimeOffset LatestChange, int Count);
