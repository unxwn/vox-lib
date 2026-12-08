namespace VoxLib.Api.Notes.Contracts.Responses;

/// <summary>
/// The caller's notes on one book in book order: chapter, then moment, then the
/// time they were written. Not paged: the book holds at most 500.
/// </summary>
public sealed record Notes(IReadOnlyList<Note> Items);
