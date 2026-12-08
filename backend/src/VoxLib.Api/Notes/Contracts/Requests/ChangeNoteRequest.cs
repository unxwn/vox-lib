namespace VoxLib.Api.Notes.Contracts.Requests;

/// <summary>
/// The new text of a note: all that can change. Matches the PUT body in
/// specs/011-site-redesign-2/contracts/notes.md.
/// </summary>
/// <param name="Text">What is written now. Trimmed by the server; 1 to 2000 characters after that.</param>
public sealed record ChangeNoteRequest(string? Text);
