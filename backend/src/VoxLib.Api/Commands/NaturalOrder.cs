namespace VoxLib.Api.Commands;

/// <summary>
/// File names in the order a person counts them: runs of digits compare by
/// value, everything else ordinally. <c>2.mp3</c> comes before <c>10.mp3</c>,
/// where plain name order puts it after. Written out rather than taken from
/// the culture's numeric collation, which a globalization-invariant container
/// does not provide.
/// </summary>
public sealed class NaturalOrder : IComparer<string?>
{
    public static NaturalOrder Instance { get; } = new();

    public int Compare(string? x, string? y)
    {
        if (x is null || y is null)
        {
            return (x is null ? 0 : 1) - (y is null ? 0 : 1);
        }

        int i = 0, j = 0;

        while (i < x.Length && j < y.Length)
        {
            if (char.IsAsciiDigit(x[i]) && char.IsAsciiDigit(y[j]))
            {
                var startX = i;
                var startY = j;

                while (i < x.Length && char.IsAsciiDigit(x[i]))
                {
                    i++;
                }

                while (j < y.Length && char.IsAsciiDigit(y[j]))
                {
                    j++;
                }

                // Leading zeros do not count; then a longer number is a larger one.
                var numberX = x.AsSpan(startX, i - startX).TrimStart('0');
                var numberY = y.AsSpan(startY, j - startY).TrimStart('0');

                var byLength = numberX.Length.CompareTo(numberY.Length);

                if (byLength != 0)
                {
                    return byLength;
                }

                var byValue = numberX.CompareTo(numberY, StringComparison.Ordinal);

                if (byValue != 0)
                {
                    return byValue;
                }
            }
            else
            {
                if (x[i] != y[j])
                {
                    return x[i].CompareTo(y[j]);
                }

                i++;
                j++;
            }
        }

        var byRest = (x.Length - i).CompareTo(y.Length - j);

        // 01 and 1 are the same number; the spelling decides only so the order is total.
        return byRest != 0 ? byRest : string.CompareOrdinal(x, y);
    }
}
