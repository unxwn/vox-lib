using Microsoft.AspNetCore.Hosting;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// The application with both limits set low enough to reach: three messages for
/// feedback, five requests for the account policy.
/// <para>
/// A fixture of its own, and one per test, because the shared ones raise both
/// limits out of the way (a whole run comes from one client address) and a fixed
/// window is spent for good: tests sharing this one would depend on the order
/// they ran in. The test class builds one for each test.
/// </para>
/// </summary>
public sealed class TightFeedbackLimitFixture : FeedbackApiFixture
{
    public const int MessagesPerWindow = 3;

    public const int AccountRequestsPerWindow = 5;

    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        base.ConfigureHost(builder);

        builder.UseSetting("RateLimit:FeedbackPerClientWindow", MessagesPerWindow.ToString());
        builder.UseSetting(
            "RateLimit:RequestsPerClientWindow",
            AccountRequestsPerWindow.ToString());
    }
}
