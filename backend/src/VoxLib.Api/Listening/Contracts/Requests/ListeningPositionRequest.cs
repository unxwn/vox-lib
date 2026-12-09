namespace VoxLib.Api.Listening.Contracts.Requests;

/// <summary>
/// A listening position as the client reports it. Matches ListeningPosition in
/// specs/005-audio-playback/contracts/listening.yaml, plus the device of 012. Every field is nullable so
/// that a missing one is answered as a validation problem naming it, rather than
/// silently read as zero or false.
/// </summary>
/// <param name="ChapterPosition">The chapter's one-based position in the book.</param>
/// <param name="OffsetSeconds">Whole seconds into the chapter.</param>
/// <param name="Finished">True once the last chapter has played to its end (FR-026).</param>
/// <param name="UpdatedAt">When the client reached this position, by its own clock.</param>
/// <param name="DeviceId">
/// The reporting device (012 contracts/listening-history.md), optional. Text rather than a
/// uuid so that one that is not a uuid is answered as a problem naming this field.
/// </param>
public sealed record ListeningPositionRequest(
    int? ChapterPosition,
    int? OffsetSeconds,
    bool? Finished,
    DateTimeOffset? UpdatedAt,
    string? DeviceId = null);
