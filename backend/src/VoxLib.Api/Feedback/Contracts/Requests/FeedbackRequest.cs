namespace VoxLib.Api.Feedback.Contracts.Requests;

/// <summary>
/// A message as the page sends it. Matches FeedbackRequest in
/// specs/007-feedback-form/contracts/feedback.yaml.
/// <para>
/// Every property is nullable so that a missing field is a field problem with
/// its sentence rather than a binding failure. <c>Kind</c> is a string and not
/// <c>FeedbackKind</c> for the same reason: the camelCase enum converter would
/// refuse an unknown name with a bare 400 before the handler ran, and the
/// person would lose the sentence that tells them what to correct (FR-007).
/// </para>
/// </summary>
/// <param name="Kind"><c>idea</c>, <c>bookRequest</c> or <c>bug</c>.</param>
/// <param name="Extra">The hidden field. Anything but empty marks a script (research R5).</param>
public sealed record FeedbackRequest(
    string? Kind,
    string? Message,
    string? BookTitle,
    string? BookAuthor,
    string? Page,
    string? ReplyEmail,
    string? Extra);
