namespace VoxLib.Model.History;

/// <summary>What happened (012 research R5).</summary>
public enum ListeningEventKind
{
    /// <summary>One continuous stretch of listening, updated by revisions while it lasts.</summary>
    Segment,

    /// <summary>Playback paused and did not resume at the same place within the merge window.</summary>
    Pause,

    /// <summary>Playback was moved on purpose, with a <see cref="JumpCause"/>.</summary>
    Jump,

    /// <summary>The next chapter started by itself.</summary>
    ChapterAdvanced,

    /// <summary>The sleep timer stopped playback.</summary>
    TimerStop,

    /// <summary>Playback continued from a position another device had saved.</summary>
    Continued,
}
