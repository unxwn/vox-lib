namespace VoxLib.Api.History.Contracts.Requests;

/// <summary>
/// A place as the client sends it, in the numbering of the listening-position
/// contract. Every field is nullable so that a place with a missing number is
/// read as malformed rather than as zero.
/// </summary>
/// <param name="ChapterPosition">The chapter's one-based position in the book.</param>
/// <param name="OffsetSeconds">Whole seconds into the chapter.</param>
public sealed record PlaceRequest(int? ChapterPosition, int? OffsetSeconds);
