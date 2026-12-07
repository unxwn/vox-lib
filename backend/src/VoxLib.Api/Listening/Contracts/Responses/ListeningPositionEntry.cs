using VoxLib.Api.Book.Contracts.Responses;

namespace VoxLib.Api.Listening.Contracts.Responses;

/// <summary>
/// One book the caller has started, with where they got to. Matches
/// ListeningPositionEntry in specs/008-personal-library/contracts/library.yaml.
/// </summary>
/// <param name="Book">
/// The whole book, as its own page reads it, so a card can resume it without a
/// second request. It carries no recording key or address.
/// </param>
/// <param name="Position">Exactly what the per-book position read returns.</param>
public sealed record ListeningPositionEntry(BookDetail Book, ListeningPosition Position);
