namespace VoxLib.Api.Library.Contracts.Requests;

/// <summary>
/// The optional body of a save. Without it, or without a time, the book is saved now.
/// </summary>
/// <param name="SavedAt">
/// When the person first saved the book, sent by the undo of a removal so the book returns to its
/// place in «Збережені» (023 research R3). Capped at the server's time; ignored for a book already
/// saved, which keeps its own.
/// </param>
public sealed record SaveBookRequest(DateTimeOffset? SavedAt);
