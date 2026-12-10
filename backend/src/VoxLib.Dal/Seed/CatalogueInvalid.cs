namespace VoxLib.Dal.Seed;

/// <summary>
/// The catalogue source breaks a rule. Carries every problem found rather than
/// the first, so one run names them all and the fix is one edit, not a loop.
/// Nothing has been written when this is thrown.
/// </summary>
public sealed class CatalogueInvalid(IReadOnlyList<string> problems)
    : Exception(
        $"The catalogue source has {problems.Count} problem(s):"
            + string.Concat(problems.Select(problem => $"{Environment.NewLine}{problem}")))
{
    public IReadOnlyList<string> Problems { get; } = problems;
}
