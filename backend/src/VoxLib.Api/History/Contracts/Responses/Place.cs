namespace VoxLib.Api.History.Contracts.Responses;

/// <summary>A point in a book: the chapter's one-based position and whole seconds into it.</summary>
public sealed record Place(int ChapterPosition, int OffsetSeconds);
