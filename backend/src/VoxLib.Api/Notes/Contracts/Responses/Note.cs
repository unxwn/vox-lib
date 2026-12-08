namespace VoxLib.Api.Notes.Contracts.Responses;

/// <summary>
/// One note. Matches an item in specs/011-site-redesign-2/contracts/notes.md.
/// </summary>
/// <param name="Id">Names the note in its own address.</param>
/// <param name="ChapterPosition">The chapter's one-based position, as a listening position names it.</param>
/// <param name="ChapterTitle">The chapter's title, so a list reads without the book.</param>
/// <param name="OffsetSeconds">Whole seconds into the chapter, where the note was started.</param>
/// <param name="Text">What was written, trimmed.</param>
/// <param name="CreatedAt">When the note was written, by the server's clock.</param>
/// <param name="UpdatedAt">When its text last changed, by the server's clock.</param>
public sealed record Note(
    Guid Id,
    int ChapterPosition,
    string ChapterTitle,
    int OffsetSeconds,
    string Text,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);
