namespace VoxLib.Api.Library.Contracts.Responses;

/// <summary>
/// The caller's saved books, newest first. Not paged: a library cannot hold
/// more books than the catalogue. Matches SavedBooks in
/// specs/008-personal-library/contracts/library.yaml.
/// </summary>
public sealed record SavedBooks(IReadOnlyList<SavedBook> Items);
