namespace VoxLib.Model.History;

/// <summary>Why playback was moved, for a <see cref="ListeningEventKind.Jump"/> (012 research R1).</summary>
public enum JumpCause
{
    Note,
    Chapter,
    Slider,
    History,
    Back,
    Forward,
}
