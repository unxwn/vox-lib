using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Account;
using VoxLib.Api.Author;
using VoxLib.Api.Book;
using VoxLib.Api.Commands;
using VoxLib.Api.Feedback;
using VoxLib.Api.History;
using VoxLib.Api.Hosting;
using VoxLib.Api.Library;
using VoxLib.Api.Listening;
using VoxLib.Api.Notes;
using VoxLib.Api.OpenApi;
using VoxLib.Api.Search;
using VoxLib.Api.Showcase;
using VoxLib.Api.Site;
using VoxLib.Dal.Account;
using VoxLib.Dal.Book;
using VoxLib.Dal.Feedback;
using VoxLib.Dal.History;
using VoxLib.Dal.Library;
using VoxLib.Dal.Listening;
using VoxLib.Dal.Notes;
using VoxLib.Dal.Persistence;
using VoxLib.Dal.Seed;
using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.Feedback;
using VoxLib.Model.History;
using VoxLib.Model.Library;
using VoxLib.Model.Listening;
using VoxLib.Model.Messaging;
using VoxLib.Model.Notes;
using VoxLib.Model.Storage;
using VoxLib.Orchestrator.Account;
using VoxLib.Orchestrator.Book;
using VoxLib.Orchestrator.Feedback;
using VoxLib.Orchestrator.History;
using VoxLib.Orchestrator.Library;
using VoxLib.Orchestrator.Listening;
using VoxLib.Orchestrator.Notes;
using VoxLib.Platform.Email;
using VoxLib.Platform.Storage;

var builder = WebApplication.CreateBuilder(args);

// One line per entry: the platform collects standard output line by line, and
// a request log that wraps is a request log nobody can search (research R19).
builder.Logging.AddSimpleConsole(options => options.SingleLine = true);

builder.Services.AddOpenApi(options =>
    options.AddSchemaTransformer<IntegerSchemaTransformer>());
builder.Services.AddProblemDetails();

// CreditRole crosses the wire, and it crosses as its name rather than as an
// ordinal: contracts/catalogue.yaml declares the values "author" and
// "compiler", and a number would tie the contract to the order the enum happens
// to be declared in. Reordering it later would then silently rewrite the
// meaning of every stored and transmitted value.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(
        new JsonStringEnumConverter(System.Text.Json.JsonNamingPolicy.CamelCase)));

// This file is the composition root, and the only place in VoxLib.Api that is
// allowed to name VoxLib.Dal. Endpoints depend on the interfaces in
// VoxLib.Model, so the database stays a detail at the edge.
//
// The connection string is read through configuration rather than straight off
// the environment. Environment variables are already a configuration source, and
// going through it is what lets the test harness point the application at its
// own database.
var connectionString =
    builder.Configuration[DatabaseConnection.EnvironmentVariable] is { Length: > 0 } configured
        ? configured
        : DatabaseConnection.LocalDefault;

builder.Services.AddDbContext<VoxLibDbContext>(options => options.UseNpgsql(connectionString));
builder.Services.AddScoped<IBookRepository, BookRepository>();
builder.Services.AddScoped<IBookCatalogue, BookCatalogue>();
builder.Services.AddScoped<IShowcase, Showcase>();
builder.Services.AddScoped<IAuthorRepository, AuthorRepository>();
builder.Services.AddScoped<IAuthorCatalogue, AuthorCatalogue>();
builder.Services.AddScoped<ICatalogueSuggestions, CatalogueSuggestions>();
builder.Services.AddScoped<CatalogueSync>();

// Cover storage. Singleton because the S3 client is one connection pool, and
// scoping it would build one per request.
builder.Services.Configure<CoverStorageOptions>(
    builder.Configuration.GetSection(CoverStorageOptions.Section));
builder.Services.AddSingleton<ICoverStorage, S3CoverStorage>();
builder.Services.AddScoped<CoverSeeder>();

// Audio storage: a private bucket, separate from covers. Singleton for the same
// reason. Development recordings are uploaded from the directory the generator
// writes, named in appsettings.Development.json and nowhere else.
builder.Services.Configure<AudioStorageOptions>(
    builder.Configuration.GetSection(AudioStorageOptions.Section));
builder.Services.AddSingleton<IAudioStorage, S3AudioStorage>();
builder.Services.AddScoped<RecordingSeeder>();
builder.Services.AddScoped<RecordingCheck>();
builder.Services.AddScoped<RecordingAccess>();
builder.Services.AddScoped<IListeningPositionStore, ListeningPositionStore>();
builder.Services.AddScoped<ListeningProgress>();
builder.Services.AddScoped<ISavedBookStore, SavedBookStore>();
builder.Services.AddScoped<PersonalLibrary>();
builder.Services.AddScoped<INoteStore, BookNoteStore>();
builder.Services.AddScoped<BookNotes>();
builder.Services.AddScoped<IListeningHistoryStore, ListeningHistoryStore>();
builder.Services.AddScoped<ListeningHistory>();
builder.Services.AddScoped<IFeedbackStore, FeedbackStore>();

// Where feedback goes, read once like the site address below. Without it the
// messages are stored and wait: the warning at startup is the only place that is
// said, so it has to be impossible to miss.
var feedbackRecipient = new FeedbackRecipient(builder.Configuration["Feedback:Recipient"]);
builder.Services.AddSingleton(feedbackRecipient);
builder.Services.AddSingleton<FeedbackMail>();
builder.Services.AddScoped<FeedbackDelivery>();
builder.Services.AddScoped<FeedbackIntake>();

// The API's first background service. Tests that are not about delivery switch
// it off, so that no timer runs under a test that asserts a message is pending.
if (builder.Configuration.GetValue("Feedback:DeliveryWorker:Enabled", true))
{
    builder.Services.AddHostedService<FeedbackDeliveryWorker>();
}

// The API's second background service: forgets history older than ninety days.
// Tests switch it off, so that no timer deletes rows under one.
if (builder.Configuration.GetValue("ListeningHistory:PruningWorker:Enabled", true))
{
    builder.Services.AddHostedService<ListeningHistoryPruningWorker>();
}

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHttpContextAccessor();

// The identity component supplies four things and no more: the user store, the
// password hasher, the lockout counter and the link tokens. Not its screens,
// which are not Ukrainian and do not meet the accessibility bar this product is
// held to, and not MapIdentityApi, which returns bearer tokens rather than a
// cookie session and owns wording that several requirements are statements
// about. Hence AddIdentityCore rather than AddIdentity: the role services and
// their three tables would never be read, because permission here is decided
// from a claim.
builder.Services
    .AddIdentityCore<AccountDao>(options =>
    {
        options.User.RequireUniqueEmail = true;

        // FR-002. Length alone, well above the component's default of six.
        // Character-class rules push people toward short passwords full of
        // substitutions and are painful to type on a phone with a screen reader.
        options.Password.RequiredLength = PasswordPolicy.MinimumLength;
        options.Password.RequireDigit = PasswordPolicy.RequiresDigit;
        options.Password.RequireUppercase = PasswordPolicy.RequiresUppercase;
        options.Password.RequireLowercase = PasswordPolicy.RequiresLowercase;
        options.Password.RequireNonAlphanumeric = PasswordPolicy.RequiresNonAlphanumeric;
        options.Password.RequiredUniqueChars = 1;

        // FR-016. Both numbers are stated to the person, so they are
        // requirements rather than tuning.
        options.Lockout.AllowedForNewUsers = true;
        options.Lockout.MaxFailedAccessAttempts = AccountDefaults.MaxFailedAccessAttempts;
        options.Lockout.DefaultLockoutTimeSpan = AccountDefaults.LockoutDuration;
    })
    .AddEntityFrameworkStores<VoxLibDbContext>()
    .AddClaimsPrincipalFactory<ListenerClaimsFactory>()
    .AddDefaultTokenProviders()
    .AddSignInManager();

// FR-024 and the confirmation half of FR-008. Long enough that somebody who
// reads mail on another device and comes back after lunch still has a working
// link, and every flow offers a replacement anyway.
builder.Services.Configure<DataProtectionTokenProviderOptions>(
    options => options.TokenLifespan = AccountDefaults.LinkLifespan);

builder.Services
    .AddAuthentication(IdentityConstants.ApplicationScheme)
    .AddIdentityCookies();

// The session lives on the server; the cookie carries only a key to it. FR-018
// requires that a session captured before signing out be refused afterwards, and
// also that signing out on one device leave another alone. A self-contained
// cookie cannot do the first at all, and the account's security stamp cannot do
// the second, because it belongs to an account rather than to a session.
builder.Services.AddSingleton<ITicketStore, DatabaseTicketStore>();

// Attached here rather than inside ConfigureApplicationCookie, because that
// callback has no service provider to resolve the store from.
builder.Services
    .AddOptions<CookieAuthenticationOptions>(IdentityConstants.ApplicationScheme)
    .Configure<ITicketStore>((options, store) => options.SessionStore = store);

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = AccountDefaults.SessionCookieName;

    // FR-013: a script injected into a page cannot read the session and so
    // cannot carry it elsewhere.
    options.Cookie.HttpOnly = true;

    // Strict rather than Lax, and it costs nothing here. Strict withholds the
    // cookie on a top-level navigation arriving from another site, which would
    // normally show a signed-in person as signed out. The account pages are not
    // generated ahead of time and establish who is signed in after the page
    // loads, and that request is same-site, so the cookie is sent.
    options.Cookie.SameSite = SameSiteMode.Strict;

    // The container's http profile has no https port, so requiring Secure there
    // would mean no session at all in development.
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;

    // FR-012 and SC-004: thirty days, extended by use. Long by general
    // standards and chosen deliberately, because retyping an address and a
    // password is an expensive interruption for someone navigating by screen
    // reader and a short session turns every visit into one.
    options.ExpireTimeSpan = AccountDefaults.SessionLifetime;
    options.SlidingExpiration = true;

    // This is a JSON API. The default handler redirects to a Razor page that
    // does not exist here, which would answer 302 to a fetch and look like
    // success to a caller that follows redirects.
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;

        // Authorization refuses before any endpoint filter runs, so the
        // personal reads' no-store promise has to be kept here as well.
        if (context.Request.Path.StartsWithSegments("/api/account"))
        {
            NoStoreFilter.Apply(context.Response);
        }

        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

// FR-014 and FR-022 both require a session to stop working before it expires,
// and SC-006 measures that on the session's next use. The default here is a
// thirty-minute timer, which would leave whoever took an account signed in for
// up to half an hour after its real owner recovered it. Zero means the check
// happens every request: one indexed read, paid deliberately.
//
// It does a second job for free. Revalidating rebuilds the principal from the
// store, so the beneficiary claim is refreshed on every request rather than
// frozen into a thirty-day cookie.
builder.Services.Configure<SecurityStampValidatorOptions>(
    options => options.ValidationInterval = TimeSpan.Zero);

// The key ring encrypts the session cookie and every confirmation and recovery
// link. Its default store is the file system under the user profile, which this
// container erases on rebuild and which two instances would not share, so losing
// it signs everyone out and voids every unfollowed link. The application name is
// pinned so purpose strings stay stable across restarts.
builder.Services
    .AddDataProtection()
    .PersistKeysToDbContext<VoxLibDbContext>()
    .SetApplicationName(AccountDefaults.ApplicationName);

// Registered now and attached to no endpoint, deliberately. This feature gates
// nothing; the point is that the audio feature adds one line to one endpoint
// rather than migrating how accounts are stored. FR-026.
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(
        AccountDefaults.SignedInPolicy,
        policy => policy.RequireAuthenticatedUser());

    options.AddPolicy(
        AccountDefaults.VerifiedBeneficiaryPolicy,
        policy => policy.RequireClaim(ListenerClaims.Beneficiary));
});

// The session cookie is attached by the browser automatically, so every request
// that changes state has to prove it came from this site. On .NET 10 the
// antiforgery middleware validates only endpoints that read form data, and every
// endpoint here binds JSON, so the token is checked explicitly in the handlers.
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = AccountDefaults.AntiforgeryHeaderName;
    options.Cookie.Name = AccountDefaults.AntiforgeryCookieName;
    options.Cookie.SameSite = SameSiteMode.Strict;
});

// The caller half of FR-017. The address half is keyed by the submitted address,
// which lives in the request body, so it is applied in the handlers instead:
// a middleware partitioner would have to read the body before the endpoint does.
// Configurable so the endpoint tests can raise it out of the way, and so the
// one test that is about the limit itself can lower it. A whole test run shares
// one client address, and a limit tuned for a real caller would refuse the
// tests rather than the attack.
var requestsPerClientWindow = builder.Configuration.GetValue(
    "RateLimit:RequestsPerClientWindow",
    AccountDefaults.RequestsPerClientWindow);

// Feedback has a budget of its own, counted apart from the account one above,
// and configurable for the same reason: the browser suite sends more than ten
// messages from one address.
var feedbackPerClientWindow = builder.Configuration.GetValue(
    "RateLimit:FeedbackPerClientWindow",
    FeedbackDefaults.MessagesPerClientWindow);

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.AddPolicy(
        AccountDefaults.ByClientPolicy,
        context => RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = requestsPerClientWindow,
                Window = AccountDefaults.ClientWindow,
                QueueLimit = 0,
            }));

    options.AddPolicy(
        FeedbackDefaults.ByClientPolicy,
        context => RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = feedbackPerClientWindow,
                Window = FeedbackDefaults.ClientWindow,
                QueueLimit = 0,
            }));

    options.OnRejected = async (context, cancellationToken) =>
    {
        // Feedback speaks for itself. The account answer below is deliberately
        // alike for every refusal so that a limit never reveals a lockout; this
        // one has nothing to hide, and a person writing to the owner is owed the
        // real wait. Keyed on the policy that refused, and the account path
        // beneath is left exactly as it was.
        if (context.HttpContext.GetEndpoint()?.Metadata
                .GetMetadata<EnableRateLimitingAttribute>()?.PolicyName
            == FeedbackDefaults.ByClientPolicy)
        {
            var retryAfter = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var left)
                ? left
                : FeedbackDefaults.ClientWindow;

            NoStoreFilter.Apply(context.HttpContext.Response);
            context.HttpContext.Response.Headers.RetryAfter =
                Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();

            await context.HttpContext.Response.WriteAsJsonAsync(
                FeedbackProblems.TooManyMessages(retryAfter),
                options: null,
                contentType: "application/problem+json",
                cancellationToken);

            return;
        }

        // The same shape a lockout produces, headers included, so that being
        // refused for trying too often never reveals which of the two happened.
        context.HttpContext.Response.Headers.RetryAfter =
            ((int)AccountDefaults.ClientWindow.TotalSeconds).ToString();

        await context.HttpContext.Response.WriteAsJsonAsync(
            AccountProblems.TooManyAttempts(AccountDefaults.ClientWindow),
            cancellationToken);
    };
});

builder.Services.AddScoped<ISessionStore, SessionStore>();
builder.Services.AddScoped<IAccountStore, AccountStore>();
builder.Services.AddScoped<DevAccountSeeder>();
builder.Services.AddScoped<IAccountLinks, AccountLinks>();
builder.Services.AddScoped<IAccountPrincipals, AccountPrincipals>();
builder.Services.AddScoped<IAccountSession, HttpAccountSession>();
builder.Services.AddScoped<IAccountMessages, AccountMessages>();
builder.Services.AddSingleton<IAttemptLimiter, AttemptLimiter>();
builder.Services.AddScoped<Registration>();
builder.Services.AddScoped<EmailConfirmation>();
builder.Services.AddScoped<SignIn>();
builder.Services.AddScoped<PasswordRecovery>();

builder.Services.AddSingleton(
    new SiteAddress(
        builder.Configuration["App:BaseAddress"] is { Length: > 0 } baseAddress
            ? baseAddress
            : "http://localhost:5173"));

builder.Services.Configure<SmtpOptions>(builder.Configuration.GetSection(SmtpOptions.Section));
builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();

// The Vite dev server proxies /api through itself, so CORS is not needed for the
// proxied path. It is here for the case where the browser calls the API directly.
const string DevCors = "dev-frontend";
builder.Services.AddCors(options =>
{
    options.AddPolicy(DevCors, policy => policy
        .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials());
});

// Strict-Transport-Security on HTTPS responses only, which behind the platform's
// proxy means the scheme ClientAddress restored. The defaults skip localhost,
// which a test host and the local production run both are, and nothing on the
// platform needs skipping.
builder.Services.AddHsts(options =>
{
    options.MaxAge = TimeSpan.FromSeconds(
        builder.Configuration.GetValue("Hsts:MaxAgeSeconds", 31536000));
    options.IncludeSubDomains = builder.Configuration.GetValue("Hsts:IncludeSubDomains", false);
    options.ExcludedHosts.Clear();
});

// First, so it is outermost: host filtering is itself a start-up filter and
// has to see the rewritten host (Hosting/HealthHost.cs).
builder.Services.Insert(
    0,
    ServiceDescriptor.Transient<Microsoft.AspNetCore.Hosting.IStartupFilter, HealthHost>());

var app = builder.Build();

// A verb runs and exits without serving, and an instance that must not run says
// so with an exit code. Everything that can refuse happens here, before the
// pipeline is built (contracts/commands.md, contracts/hosting.md section 8).
if (await PrepareAsync(app, args) is { } exitCode)
{
    return exitCode;
}

// After the verbs, so only a serving instance says it: a release never mails.
if (!feedbackRecipient.IsConfigured)
{
    app.Logger.LogWarning(
        "Feedback:Recipient is not configured; feedback is stored and not emailed.");
}

// First, so everything after it sees the real client address and scheme.
app.UseClientAddress();

// A query parameter that will not parse is the caller's mistake, and the
// framework already says so by throwing BadHttpRequestException with a 400 on
// it. Without this selector the handler reports every exception as a 500, so
// "?page=abc" would come back as a server fault.
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = exception =>
        exception is BadHttpRequestException badRequest
            ? badRequest.StatusCode
            : StatusCodes.Status500InternalServerError,
});
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();          // -> /openapi/v1.json
    app.UseCors(DevCors);
}
else
{
    app.UseHsts();

    // Only redirect in non-dev: the container's http profile has no https port,
    // and enabling it there produces "failed to determine the https port" warnings.
    app.UseHttpsRedirection();
}

app.UseSecurityHeaders();
app.UseRequestLog();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

// FR-028 and Principle IV: robots.txt is advisory and is never the protection.
// Every response under /api/ says so, whatever it is: the catalogue's JSON is not
// a page anyone should find in an index, and the pages built from it are
// (research R9).
//
// Set when the response starts rather than now, because a request that ends in
// an exception is answered by the handler above, and that clears the response
// first. Setting the header here would lose it on exactly the responses nobody
// checks.
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.OnStarting(state =>
        {
            ((HttpContext)state).Response.Headers["X-Robots-Tag"] = "noindex";
            return Task.CompletedTask;
        }, context);
    }

    await next();
});

// Installed after the API's own rules and before its endpoints, and only where a
// build output exists (the image). Development has Vite instead.
if (app.Configuration["Site:Root"] is { Length: > 0 })
{
    app.UseSiteHosting();
}

// The image's revision, read once: what the deployment workflow compares to know
// the new release is the one answering (FR-021). Still no database access.
var revision = app.Configuration["SOURCE_REVISION"] is { Length: > 0 } built
    ? built
    : "development";

app.MapGet("/health", () => Results.Ok(new { status = "ok", utc = DateTimeOffset.UtcNow, revision }))
   .WithName("Health");

app.MapBookEndpoints();
app.MapAuthorEndpoints();
app.MapShowcaseEndpoints();
app.MapSearchEndpoints();
app.MapAccountEndpoints();
app.MapSessionEndpoints();
app.MapListeningEndpoints();
app.MapLibraryEndpoints();
app.MapNotesEndpoints();
app.MapListeningHistoryEndpoints();
app.MapFeedbackEndpoints();

app.Run();
return 0;

static async Task<int?> PrepareAsync(WebApplication app, string[] args)
{
    try
    {
        // A bare word that is not a verb is refused rather than ignored, so a typo in
        // the platform's release command cannot start a server instead; configuration
        // arguments such as key=value pass through (Commands/CommandLine.cs).
        switch (CommandLine.Classify(args))
        {
            case CommandLine.Kind.Release:
                return await ReleaseCommand.RunAsync(app.Services, Console.Out);

            case CommandLine.Kind.UploadRecordings:
                // The books path and the owner's folder are relative to the
                // repository root, and dotnet run starts in the project directory.
                Directory.SetCurrentDirectory(
                    UploadRecordingsCommand.RepositoryRoot(Directory.GetCurrentDirectory()));

                return await UploadRecordingsCommand.RunAsync(
                    app.Services.GetRequiredService<IAudioStorage>(),
                    args[1..],
                    UploadRecordingsCommand.DefaultBooksPath,
                    Console.Out);

            case CommandLine.Kind.Unknown:
                Console.Error.WriteLine(
                    $"Unknown command '{args[0]}'. The commands are: {CommandLine.Verbs}.");
                return 1;
        }

        await using var startup = app.Services.CreateAsyncScope();

        if (app.Environment.IsDevelopment())
        {
            // Bring the schema up to date and make the catalogue match the repository before serving.
            await startup.ServiceProvider.GetRequiredService<VoxLibDbContext>().Database.MigrateAsync();
            await startup.ServiceProvider.GetRequiredService<CatalogueSync>().SyncAsync(CatalogueSource.Embedded());

            // Beside the catalogue sync, and guarded per object rather than per run:
            // the bucket and the database are separate volumes with separate lifetimes.
            await startup.ServiceProvider.GetRequiredService<CoverSeeder>().SeedAsync();

            // Relative to the content root, so the same setting works from dotnet watch
            // and from the test host. Empty means there is nothing to upload.
            var recordings = app.Configuration["Audio:SeedDirectory"] is { Length: > 0 } relative
                ? Path.GetFullPath(relative, app.Environment.ContentRootPath)
                : null;
            await startup.ServiceProvider.GetRequiredService<RecordingSeeder>().SeedAsync(recordings);

            // A confirmed account to sign in to, so a fresh worktree's empty database needs no registration.
            await startup.ServiceProvider.GetRequiredService<DevAccountSeeder>().SeedAsync(
                app.Configuration["DevAccount:Email"],
                app.Configuration["DevAccount:Password"]);
        }
        else
        {
            // Production never migrates or seeds on start: the release step does,
            // once, before traffic moves (research R10). A serving machine only
            // refuses to run against a schema older than it expects.
            await StartupChecks.RunAsync(startup.ServiceProvider, app.Configuration, app.Logger);
        }

        // What the pipeline below would otherwise refuse on, said here so that it
        // too becomes an exit code.
        ClientAddress.Validate(app.Configuration);

        if (app.Configuration["Site:Root"] is { Length: > 0 } root)
        {
            SiteRules.Load(Path.GetFullPath(root));
        }

        return null;
    }
    catch (StartupRefused refused)
    {
        app.Logger.LogCritical(
            "Refusing to start, exit code {ExitCode}: {Reason}",
            refused.ExitCode,
            refused.Message);
        return refused.ExitCode;
    }
}

// Exposes the implicit Program class generated from top-level statements so that
// WebApplicationFactory<Program> in the test project can boot the real app.
public partial class Program;
