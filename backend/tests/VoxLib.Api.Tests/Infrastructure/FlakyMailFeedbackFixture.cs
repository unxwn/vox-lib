using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using VoxLib.Model.Messaging;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// A <see cref="FeedbackApiFixture"/> whose mail provider is
/// <see cref="SwitchableEmailSender"/> and starts out down.
/// </summary>
public sealed class FlakyMailFeedbackFixture : FeedbackApiFixture
{
    public SwitchableEmailSender Sender { get; } = new();

    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        base.ConfigureHost(builder);

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(Sender);
        });
    }

    /// <summary>
    /// Provider down, nothing sent, nothing stored. Each test starts here,
    /// because the rows a test leaves pending would be claimed by the next one's
    /// delivery pass.
    /// </summary>
    public async Task ResetAsync()
    {
        Sender.Works = false;
        Sender.Clear();

        await ReadAsync(database => database.FeedbackMessages.ExecuteDeleteAsync());
    }
}

[CollectionDefinition(Name)]
public sealed class FlakyMailFeedbackCollection : ICollectionFixture<FlakyMailFeedbackFixture>
{
    public const string Name = "feedback-flaky-mail";
}
