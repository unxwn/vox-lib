using System.Buffers.Text;
using System.Globalization;
using System.Text;
using VoxLib.Model.History;

namespace VoxLib.Api.History;

/// <summary>
/// The cursor of the history across books as it travels: base64url of
/// <c>&lt;EndedAt UTC ticks&gt;:&lt;Id&gt;</c> (021 data-model §1). Opaque to
/// clients; anything this API did not issue is refused.
/// </summary>
public static class HistoryCursorText
{
    public static string Encode(HistoryCursor cursor) =>
        Base64Url.EncodeToString(
            Encoding.ASCII.GetBytes(
                string.Create(
                    CultureInfo.InvariantCulture,
                    $"{cursor.EndedAt.UtcTicks}:{cursor.Id}")));

    public static bool TryParse(string? text, out HistoryCursor? cursor)
    {
        cursor = null;

        if (string.IsNullOrEmpty(text) || !Base64Url.IsValid(text))
        {
            return false;
        }

        var decoded = Encoding.ASCII.GetString(Base64Url.DecodeFromChars(text));
        var parts = decoded.Split(':');

        if (parts.Length != 2
            || !long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var ticks)
            || ticks > DateTime.MaxValue.Ticks
            || !Guid.TryParse(parts[1], out var id))
        {
            return false;
        }

        cursor = new HistoryCursor(new DateTimeOffset(ticks, TimeSpan.Zero), id);

        return true;
    }
}
