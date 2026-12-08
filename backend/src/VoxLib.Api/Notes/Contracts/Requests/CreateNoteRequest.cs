namespace VoxLib.Api.Notes.Contracts.Requests;

/// <summary>
/// A note as the client writes it. Matches the POST body in
/// specs/011-site-redesign-2/contracts/notes.md. Every field is nullable so that
/// a missing one is answered as a validation problem naming it, rather than
/// silently read as zero or empty.
/// </summary>
/// <param name="ChapterPosition">The chapter's one-based position in the book.</param>
/// <param name="OffsetSeconds">Whole seconds into the chapter.</param>
/// <param name="Text">What was written. Trimmed by the server; 1 to 2000 characters after that.</param>
public sealed record CreateNoteRequest(int? ChapterPosition, int? OffsetSeconds, string? Text);
