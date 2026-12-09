namespace VoxLib.Api.Notes.Contracts.Requests;

/// <summary>
/// A note as the client now holds it: the chapter, the moment and the text,
/// which a change replaces together. Matches the PUT body in
/// specs/013-note-moments/contracts/notes.md. Every field is nullable so that a
/// missing one is answered as a validation problem naming it, rather than
/// silently read as zero or empty.
/// </summary>
/// <param name="ChapterPosition">The chapter's one-based position in the book.</param>
/// <param name="OffsetSeconds">Whole seconds into the chapter.</param>
/// <param name="Text">What is written now. Trimmed by the server; 1 to 2000 characters after that.</param>
public sealed record ChangeNoteRequest(int? ChapterPosition, int? OffsetSeconds, string? Text);
