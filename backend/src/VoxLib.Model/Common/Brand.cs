namespace VoxLib.Model.Common;

/// <summary>
/// The name a person reads: in a message's subject and body, and as the sender
/// it comes from. It is written here and nowhere else on this side of the stack,
/// so renaming the site is a change to this line. The frontend has its own
/// single copy in <c>frontend/src/brand.ts</c>.
/// <para>
/// Not the project's identifiers. The data protection application name, cookie
/// names, bucket names and problem type addresses keep <c>vox-lib</c>, because
/// changing those would sign people out, void every unfollowed link or move
/// stored files.
/// </para>
/// </summary>
public static class Brand
{
    public const string SiteName = "AUDIO library";
}
