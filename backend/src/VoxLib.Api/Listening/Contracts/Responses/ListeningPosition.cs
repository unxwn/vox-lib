namespace VoxLib.Api.Listening.Contracts.Responses;

/// <summary>
/// The caller's most recent position in one book. Matches ListeningPosition in
/// specs/005-audio-playback/contracts/listening.yaml.
/// </summary>
/// <param name="ChapterPosition">The chapter's one-based position in the book.</param>
/// <param name="OffsetSeconds">
/// Whole seconds into the chapter. May exceed the recording's actual length; the
/// client then starts that chapter from its beginning.
/// </param>
/// <param name="Finished">True once the last chapter has played to its end (FR-026).</param>
/// <param name="UpdatedAt">When the client reached this position, capped at the server's time.</param>
/// <param name="DeviceId">
/// The device whose save this is (012), or null for one saved before 012 or by a client that
/// named none.
/// </param>
/// <param name="Hidden">
/// True while the caller has taken the book off «Продовжити слухати» (023). The position is kept and
/// still resumable from the book's page; any newer report clears it.
/// </param>
public sealed record ListeningPosition(
    int ChapterPosition,
    int OffsetSeconds,
    bool Finished,
    DateTimeOffset UpdatedAt,
    Guid? DeviceId,
    bool Hidden);
