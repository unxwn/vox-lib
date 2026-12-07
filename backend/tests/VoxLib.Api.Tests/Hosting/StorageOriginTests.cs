using VoxLib.Platform.Storage;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// The origin a browser is sent to for an object must be the one the SDK signs,
/// or the content policy blocks every recording. Production has path style off
/// (research R14), so the bucket is in the host name there.
/// </summary>
public class StorageOriginTests
{
    private static AudioStorageOptions Options(string serviceUrl, bool pathStyle) =>
        new()
        {
            ServiceUrl = serviceUrl,
            AccessKey = "key",
            SecretKey = "secret",
            ForcePathStyle = pathStyle,
        };

    [Fact]
    public void Without_path_style_the_bucket_is_part_of_the_host()
    {
        var origin = StorageOrigin.Of(Options("https://account.r2.cloudflarestorage.com", false));

        Assert.Equal("https://vox-lib-audio.account.r2.cloudflarestorage.com", origin);
    }

    [Fact]
    public void With_path_style_the_origin_is_the_service_address()
    {
        var origin = StorageOrigin.Of(Options("http://localhost:9000", true));

        Assert.Equal("http://localhost:9000", origin);
    }

    [Fact]
    public void No_service_address_is_no_origin()
    {
        Assert.Equal(string.Empty, StorageOrigin.Of(Options("", false)));
    }
}
