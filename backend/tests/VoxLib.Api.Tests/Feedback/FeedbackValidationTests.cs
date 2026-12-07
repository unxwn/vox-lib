using System.Net;
using System.Text.Json;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Model.Feedback;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// FR-007: each refusal is one Ukrainian sentence under the field it concerns,
/// exactly as contracts/ui.md section 5 words it. The browser spec and the page's
/// own rules assert the same table.
/// </summary>
[Collection(FeedbackCollection.Name)]
public class FeedbackValidationTests(FeedbackApiFixture fixture)
{
    private static string Of(int length) => string.Concat(Enumerable.Repeat("а", length));

    public static TheoryData<string, object, string, string> Refusals => new()
    {
        { "no kind", new { message = "x" }, "kind", "Оберіть, про що ви пишете." },
        { "unknown kind", new { kind = "Idea", message = "x" }, "kind", "Оберіть, про що ви пишете." },
        { "idea without message", new { kind = "idea" }, "message", "Напишіть вашу ідею чи пропозицію." },
        { "bug without message", new { kind = "bug", message = " \n " }, "message", "Опишіть, що сталося." },
        {
            "message too long",
            new { kind = "idea", message = Of(FeedbackRules.MessageLimit + 1) },
            "message",
            "Повідомлення задовге: не більше 4000 символів, зараз 4001."
        },
        {
            "message with a control character",
            new { kind = "idea", message = "a\u0007b" },
            "message",
            "Повідомлення містить недопустимі символи."
        },
        { "book without title", new { kind = "bookRequest" }, "bookTitle", "Вкажіть назву книжки." },
        {
            "title too long",
            new { kind = "bookRequest", bookTitle = Of(FeedbackRules.TitleLimit + 1) },
            "bookTitle",
            "Назва задовга: не більше 300 символів, зараз 301."
        },
        {
            "title on two lines",
            new { kind = "bookRequest", bookTitle = "перший\nдругий" },
            "bookTitle",
            "Це поле має бути одним рядком."
        },
        {
            "author too long",
            new { kind = "bookRequest", bookTitle = "Т", bookAuthor = Of(FeedbackRules.AuthorLimit + 1) },
            "bookAuthor",
            "Ім’я автора задовге: не більше 300 символів, зараз 301."
        },
        {
            "author on two lines",
            new { kind = "bookRequest", bookTitle = "Т", bookAuthor = "a\rb" },
            "bookAuthor",
            "Це поле має бути одним рядком."
        },
        {
            "page too long",
            new { kind = "bug", message = "x", page = Of(FeedbackRules.PageLimit + 1) },
            "page",
            "Адреса сторінки задовга: не більше 500 символів, зараз 501."
        },
        {
            "page on two lines",
            new { kind = "bug", message = "x", page = "a\nb" },
            "page",
            "Це поле має бути одним рядком."
        },
        {
            "reply address too long",
            new { kind = "idea", message = "x", replyEmail = Of(FeedbackRules.ReplyEmailLimit + 1) },
            "replyEmail",
            "Адреса задовга: не більше 254 символів."
        },
        {
            "reply address not an address",
            new { kind = "idea", message = "x", replyEmail = "не адреса" },
            "replyEmail",
            "Це не схоже на адресу електронної пошти."
        },
        {
            "reply address on two lines",
            new { kind = "idea", message = "x", replyEmail = "a@example.com\nBcc: b@example.com" },
            "replyEmail",
            "Це поле має бути одним рядком."
        },
    };

    [Theory]
    [MemberData(nameof(Refusals))]
    public async Task A_refusal_is_one_sentence_under_its_field_and_nothing_is_stored_or_sent(
        string name,
        object payload,
        string field,
        string sentence)
    {
        _ = name;
        var stored = (await fixture.StoredAsync()).Count;
        var sent = fixture.Email.Sent.Count;

        var response = await AccountApiFixture.PostAsync(
            fixture.CreateSeparateBrowser(),
            "/api/feedback",
            payload);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal("Перевірте введені дані", problem.GetProperty("title").GetString());
        Assert.Equal("Деякі поля заповнено неправильно.", problem.GetProperty("detail").GetString());

        var errors = problem.GetProperty("errors");
        var property = Assert.Single(errors.EnumerateObject());
        Assert.Equal(field, property.Name);
        Assert.Equal(sentence, Assert.Single(property.Value.EnumerateArray()).GetString());

        Assert.Equal(stored, (await fixture.StoredAsync()).Count);
        Assert.Equal(sent, fixture.Email.Sent.Count);
    }

    [Fact]
    public async Task Several_wrong_fields_are_each_named()
    {
        var response = await AccountApiFixture.PostAsync(
            fixture.CreateSeparateBrowser(),
            "/api/feedback",
            new { kind = "bookRequest", replyEmail = "не адреса" });

        var errors = JsonDocument.Parse(await response.Content.ReadAsStringAsync())
            .RootElement.GetProperty("errors");

        Assert.Equal(
            ["bookTitle", "replyEmail"],
            errors.EnumerateObject().Select(property => property.Name).Order());
    }

    [Fact]
    public async Task A_field_of_another_kind_is_ignored_and_not_stored()
    {
        var token = Guid.NewGuid().ToString("N");

        var response = await AccountApiFixture.PostAsync(
            fixture.CreateSeparateBrowser(),
            "/api/feedback",
            new
            {
                kind = "idea",
                message = token,
                // Wrong for an idea in every way, and refused if it were judged.
                bookTitle = Of(5000),
                bookAuthor = "a\nb",
                page = Of(5000),
            });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);

        var row = Assert.Single(await fixture.StoredAsync(), row => row.Message == token);
        Assert.Null(row.BookTitle);
        Assert.Null(row.BookAuthor);
        Assert.Null(row.Page);
    }

    /// <summary>FR-006: the reply field is judged as the account forms judge an address.</summary>
    [Theory]
    [InlineData("не адреса")]
    [InlineData("reader@")]
    public async Task The_reply_address_sentences_are_the_account_forms_own(string address)
    {
        Assert.Equal(await AccountSentenceAsync(address), await FeedbackSentenceAsync(address));
    }

    [Fact]
    public async Task The_too_long_sentence_is_the_account_forms_own()
    {
        var address = Of(FeedbackRules.ReplyEmailLimit) + "@example.com";

        Assert.Equal(await AccountSentenceAsync(address), await FeedbackSentenceAsync(address));
    }

    private async Task<string?> FeedbackSentenceAsync(string address) =>
        await SentenceAsync(
            "/api/feedback",
            new { kind = "idea", message = "x", replyEmail = address },
            "replyEmail");

    private async Task<string?> AccountSentenceAsync(string address) =>
        await SentenceAsync(
            "/api/account/registrations",
            new { email = address, password = Accounts.Password },
            "email");

    private async Task<string?> SentenceAsync(string path, object payload, string field)
    {
        var response = await AccountApiFixture.PostAsync(fixture.CreateSeparateBrowser(), path, payload);

        return JsonDocument.Parse(await response.Content.ReadAsStringAsync())
            .RootElement.GetProperty("errors").GetProperty(field)[0].GetString();
    }
}
