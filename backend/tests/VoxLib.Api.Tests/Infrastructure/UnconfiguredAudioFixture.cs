using Microsoft.AspNetCore.Hosting;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// Accounts as usual, and audio storage with no endpoint: the state a server is
/// in before its storage is configured. Nothing can be signed, and the grant
/// endpoint has to say so rather than fail.
/// </summary>
public sealed class UnconfiguredAudioFixture : AccountApiFixture
{
    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        base.ConfigureHost(builder);
        builder.UseSetting("Audio:ServiceUrl", string.Empty);
    }
}
