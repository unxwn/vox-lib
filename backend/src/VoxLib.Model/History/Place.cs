namespace VoxLib.Model.History;

/// <summary>
/// A point in a book as the listening-position contract numbers it: the
/// chapter's one-based position and whole seconds into it. Not a chapter id,
/// so an entry keeps its text when a chapter is replaced (012 research R8).
/// </summary>
public readonly record struct Place(int ChapterPosition, int OffsetSeconds);
