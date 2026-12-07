namespace VoxLib.Model.Feedback;

/// <summary>
/// What a visitor is writing about. Stored as the name, never the ordinal, so
/// reordering the members later cannot change what a stored row means.
/// </summary>
public enum FeedbackKind
{
    Idea,
    BookRequest,
    Bug,
}
