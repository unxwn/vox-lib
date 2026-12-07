using Microsoft.AspNetCore.Hosting;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>A <see cref="FeedbackApiFixture"/> with nowhere to send feedback (FR-019).</summary>
public sealed class UnconfiguredRecipientFixture : FeedbackApiFixture
{
    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        base.ConfigureHost(builder);

        builder.UseSetting("Feedback:Recipient", string.Empty);
    }
}

[CollectionDefinition(Name)]
public sealed class UnconfiguredRecipientCollection : ICollectionFixture<UnconfiguredRecipientFixture>
{
    public const string Name = "feedback-unconfigured";
}
