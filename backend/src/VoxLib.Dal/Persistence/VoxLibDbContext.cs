using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Account;
using VoxLib.Dal.Book;
using VoxLib.Dal.Feedback;
using VoxLib.Dal.History;
using VoxLib.Dal.Library;
using VoxLib.Dal.Listening;
using VoxLib.Dal.Notes;
using VoxLib.Model.Book;

namespace VoxLib.Dal.Persistence;

/// <summary>
/// The schema. The collation and the indexes configured here are not tuning:
/// they are where several requirements are actually enforced, so the migration
/// they generate is worth reading.
/// <para>
/// It derives from the user variant of the identity context rather than the full
/// one, so the three role tables a claims-based access model never reads are not
/// created. Permission here is decided from what is recorded on the account, not
/// from membership of a named group.
/// </para>
/// <para>
/// It also holds the data protection key ring, which encrypts the session cookie
/// and every confirmation and recovery link. The default key store is on the
/// container filesystem, which is erased on rebuild and is not shared between
/// instances, so losing it would sign everyone out and void every unfollowed
/// link. Here it lives beside the accounts it protects.
/// </para>
/// </summary>
public sealed class VoxLibDbContext(DbContextOptions<VoxLibDbContext> options)
    : IdentityUserContext<AccountDao, Guid>(options), IDataProtectionKeyContext
{
    /// <summary>
    /// Deterministic ICU collation. Deterministic is the point: it gives the sort
    /// order FR-015 asks for while leaving pattern matching available, which a
    /// non-deterministic collation would forbid and so would break the substring
    /// search in FR-013.
    /// </summary>
    public const string UkrainianCollation = "uk-UA-x-icu";

    public DbSet<BookDao> Books => Set<BookDao>();

    public DbSet<AuthorDao> Authors => Set<AuthorDao>();

    public DbSet<ChapterDao> Chapters => Set<ChapterDao>();

    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    public DbSet<SessionDao> Sessions => Set<SessionDao>();

    public DbSet<ListeningPositionDao> ListeningPositions => Set<ListeningPositionDao>();

    public DbSet<SavedBookDao> SavedBooks => Set<SavedBookDao>();

    public DbSet<BookNoteDao> BookNotes => Set<BookNoteDao>();

    public DbSet<ListeningEventDao> ListeningEvents => Set<ListeningEventDao>();

    public DbSet<ListeningHistoryClearDao> ListeningHistoryClears => Set<ListeningHistoryClearDao>();

    public DbSet<FeedbackMessageDao> FeedbackMessages => Set<FeedbackMessageDao>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // First, so the identity configuration is in place before the renaming
        // below moves its tables and columns to this schema's conventions.
        base.OnModelCreating(modelBuilder);

        ConfigureAccounts(modelBuilder);

        modelBuilder.Entity<SessionDao>(session =>
        {
            session.ToTable("sessions");
            session.HasKey(s => s.Id);
            session.Property(s => s.Id).HasColumnName("id").HasMaxLength(64);
            session.Property(s => s.Payload).HasColumnName("payload").IsRequired();
            session.Property(s => s.ExpiresAt).HasColumnName("expires_at");

            // Expired rows are swept opportunistically when a session is
            // created, and this is what keeps that sweep cheap.
            session.HasIndex(s => s.ExpiresAt).HasDatabaseName("ix_sessions_expires_at");
        });

        modelBuilder.Entity<DataProtectionKey>(key =>
        {
            key.ToTable("data_protection_keys");
            key.Property(k => k.Id).HasColumnName("id");
            key.Property(k => k.FriendlyName).HasColumnName("friendly_name");
            key.Property(k => k.Xml).HasColumnName("xml");
        });

        modelBuilder.Entity<BookDao>(book =>
        {
            book.ToTable("books");
            book.HasKey(b => b.Id);
            book.Property(b => b.Id).HasColumnName("id");
            book.Property(b => b.Slug).HasColumnName("slug").HasMaxLength(200).IsRequired();
            book.Property(b => b.Title)
                .HasColumnName("title")
                .HasMaxLength(500)
                .UseCollation(UkrainianCollation)
                .IsRequired();
            book.Property(b => b.Description).HasColumnName("description");
            book.Property(b => b.CoverKey).HasColumnName("cover_key").HasMaxLength(200);
            book.Property(b => b.Narrator)
                .HasColumnName("narrator")
                .HasMaxLength(300)
                .UseCollation(UkrainianCollation);
            book.Property(b => b.Language).HasColumnName("language").HasMaxLength(35).IsRequired();
            book.Property(b => b.PublicationState)
                .HasColumnName("publication_state")
                .HasConversion<string>()
                .HasMaxLength(16)
                .IsRequired();
            book.Property(b => b.AddedToCatalogue)
                .HasColumnName("added_to_catalogue_at")
                .IsRequired();

            // A slug identifies at most one book, which is what makes it safe to
            // put in an address.
            book.HasIndex(b => b.Slug).IsUnique().HasDatabaseName("ix_books_slug");

            // Covers the listing exactly as it is read: published books ordered
            // by title and settled by slug. The slug is in the index because the
            // order has to be total, not merely sorted.
            book.HasIndex(b => new { b.PublicationState, b.Title, b.Slug })
                .HasDatabaseName("ix_books_publication_state_title_slug");
        });

        modelBuilder.Entity<AuthorDao>(author =>
        {
            author.ToTable("authors");
            author.HasKey(a => a.Id);
            author.Property(a => a.Id).HasColumnName("id");
            author.Property(a => a.Name)
                .HasColumnName("name")
                .HasMaxLength(300)
                .UseCollation(UkrainianCollation)
                .IsRequired();

            author.Property(a => a.Slug).HasColumnName("slug").HasMaxLength(200).IsRequired();

            // Under the Ukrainian collation because this is the column the index
            // is ordered by, and sorting Ukrainian text under the database's
            // default collation is how Ї ends up after Я.
            author.Property(a => a.SortName)
                .HasColumnName("sort_name")
                .HasMaxLength(300)
                .UseCollation(UkrainianCollation)
                .IsRequired();

            author.HasIndex(a => a.Name).HasDatabaseName("ix_authors_name");

            // A slug identifies at most one person. A collision is an error
            // rather than something to resolve with a number, because an
            // automatic suffix turns two rows for one person into two addresses
            // and buries the defect (FR-038).
            author.HasIndex(a => a.Slug).IsUnique().HasDatabaseName("ix_authors_slug");

            // The index reads in exactly this order: by sort name, settled by
            // slug so the order is total rather than merely sorted.
            author
                .HasIndex(a => new { a.SortName, a.Slug })
                .HasDatabaseName("ix_authors_sort_name_slug");
        });

        modelBuilder.Entity<ChapterDao>(chapter =>
        {
            chapter.ToTable("chapters");
            chapter.HasKey(c => c.Id);
            chapter.Property(c => c.Id).HasColumnName("id");
            chapter.Property(c => c.BookId).HasColumnName("book_id");
            chapter.Property(c => c.Title).HasColumnName("title").HasMaxLength(500).IsRequired();
            chapter.Property(c => c.Position).HasColumnName("position");
            chapter.Property(c => c.RunningTime).HasColumnName("running_time");
            chapter.Property(c => c.RecordingKey).HasColumnName("recording_key").HasMaxLength(200);

            chapter
                .HasOne(c => c.Book)
                .WithMany(b => b.Chapters)
                .HasForeignKey(c => c.BookId)
                // A chapter cannot outlive its book.
                .OnDelete(DeleteBehavior.Cascade);

            // Chapters are ordered and unambiguous within a book: no two share a
            // position, so "in order" is a fact about the data rather than a hope.
            chapter
                .HasIndex(c => new { c.BookId, c.Position })
                .IsUnique()
                .HasDatabaseName("ix_chapters_book_id_position");

            // One object serves one chapter, so a signed address for a chapter
            // can only ever fetch that chapter (FR-014). PostgreSQL treats nulls
            // as distinct, so every unrecorded chapter fits under it.
            chapter
                .HasIndex(c => c.RecordingKey)
                .IsUnique()
                .HasDatabaseName("ix_chapters_recording_key");
        });

        modelBuilder.Entity<BookAuthorDao>(credit =>
        {
            credit.ToTable("book_authors");
            credit.HasKey(c => new { c.BookId, c.AuthorId });
            credit.Property(c => c.BookId).HasColumnName("book_id");
            credit.Property(c => c.AuthorId).HasColumnName("author_id");

            // Stored as its name rather than an ordinal, so the column says what
            // it means and reordering the enum cannot silently rewrite history.
            // The default is Author, so every pairing that says nothing keeps
            // the meaning it already had.
            credit.Property(c => c.Role)
                .HasColumnName("role")
                .HasConversion<string>()
                .HasMaxLength(16)
                .HasDefaultValue(CreditRole.Author)
                .IsRequired();

            credit
                .HasOne(c => c.Book)
                .WithMany(b => b.Credits)
                .HasForeignKey(c => c.BookId)
                .OnDelete(DeleteBehavior.Cascade);

            credit
                .HasOne(c => c.Author)
                .WithMany(a => a.Credits)
                .HasForeignKey(c => c.AuthorId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ListeningPositionDao>(position =>
        {
            position.ToTable("listening_positions");

            // One row per person per book (FR-021). The key is also what the
            // conditional upsert conflicts on, so it is what settles two devices
            // saving at once.
            position.HasKey(p => new { p.AccountId, p.BookId });
            position.Property(p => p.AccountId).HasColumnName("account_id");
            position.Property(p => p.BookId).HasColumnName("book_id");
            position.Property(p => p.ChapterId).HasColumnName("chapter_id");
            position.Property(p => p.Offset).HasColumnName("offset");
            position.Property(p => p.IsFinished).HasColumnName("is_finished").HasDefaultValue(false);
            position.Property(p => p.UpdatedAt).HasColumnName("updated_at");
            position.Property(p => p.ReceivedAt).HasColumnName("received_at");

            // Which device saved it (012 research R10). Null for rows saved
            // before 012; not a key to anything, devices are not rows.
            position.Property(p => p.DeviceId).HasColumnName("device_id");

            // Off «Продовжити слухати» (023 research R1). The default is what a
            // row inserted by the upsert gets, and what the previous release's
            // upsert, which never names the column, leaves in place.
            position.Property(p => p.IsHidden).HasColumnName("is_hidden").HasDefaultValue(false);

            // A position cannot outlive the person, the book or the chapter it
            // names. The chapter cascade is the spec's edge case of a saved
            // position in a chapter that no longer exists: the row goes, and
            // the page offers to start rather than to continue.
            position
                .HasOne<AccountDao>()
                .WithMany()
                .HasForeignKey(p => p.AccountId)
                .OnDelete(DeleteBehavior.Cascade);

            position
                .HasOne<BookDao>()
                .WithMany()
                .HasForeignKey(p => p.BookId)
                .OnDelete(DeleteBehavior.Cascade);

            position
                .HasOne<ChapterDao>()
                .WithMany()
                .HasForeignKey(p => p.ChapterId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SavedBookDao>(saved =>
        {
            saved.ToTable("saved_books");

            // At most one save per person per book. The key is also what the
            // insert-if-absent conflicts on, so it is what settles two tabs
            // saving at once. Every read filters by account, which the key's
            // leading column serves, so no further index (research R1).
            saved.HasKey(s => new { s.AccountId, s.BookId });
            saved.Property(s => s.AccountId).HasColumnName("account_id");
            saved.Property(s => s.BookId).HasColumnName("book_id");
            saved.Property(s => s.SavedAt).HasColumnName("saved_at");

            // A save cannot outlive the person or the book it names (FR-028).
            // These cascades are the whole of account deletion's obligation
            // here: whatever removes an account later removes its saves without
            // knowing they exist. Unpublishing deletes nothing; the save is
            // hidden by the reads and returns with the book.
            saved
                .HasOne<AccountDao>()
                .WithMany()
                .HasForeignKey(s => s.AccountId)
                .OnDelete(DeleteBehavior.Cascade);

            saved
                .HasOne<BookDao>()
                .WithMany()
                .HasForeignKey(s => s.BookId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<BookNoteDao>(note =>
        {
            note.ToTable("book_notes");
            note.HasKey(n => n.Id);
            note.Property(n => n.Id).HasColumnName("id").ValueGeneratedNever();
            note.Property(n => n.AccountId).HasColumnName("account_id");
            note.Property(n => n.BookId).HasColumnName("book_id");
            note.Property(n => n.ChapterId).HasColumnName("chapter_id");
            note.Property(n => n.OffsetSeconds).HasColumnName("offset_seconds");
            note.Property(n => n.Text).HasColumnName("text").HasMaxLength(2000).IsRequired();
            note.Property(n => n.CreatedAt).HasColumnName("created_at");
            note.Property(n => n.UpdatedAt).HasColumnName("updated_at");

            // Every read is one person's notes on one book, and the count that
            // enforces the cap is the same two columns.
            note.HasIndex(n => new { n.AccountId, n.BookId }).HasDatabaseName("ix_book_notes_account_id_book_id");

            // A note cannot outlive the person, the book or the chapter it
            // names. The account cascade is the whole of account deletion's
            // obligation here (011 FR-020), as for saved books.
            note
                .HasOne<AccountDao>()
                .WithMany()
                .HasForeignKey(n => n.AccountId)
                .OnDelete(DeleteBehavior.Cascade);

            note
                .HasOne<BookDao>()
                .WithMany()
                .HasForeignKey(n => n.BookId)
                .OnDelete(DeleteBehavior.Cascade);

            note
                .HasOne<ChapterDao>()
                .WithMany()
                .HasForeignKey(n => n.ChapterId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ListeningEventDao>(history =>
        {
            history.ToTable("listening_events");

            // The id is made by the client (012 research R7), so a delivery can
            // be repeated and the upsert conflicts on the key alone.
            history.HasKey(e => e.Id);
            history.Property(e => e.Id).HasColumnName("id").ValueGeneratedNever();
            history.Property(e => e.AccountId).HasColumnName("account_id");
            history.Property(e => e.BookId).HasColumnName("book_id");
            history.Property(e => e.DeviceId).HasColumnName("device_id");
            history.Property(e => e.Kind).HasColumnName("kind").HasMaxLength(16).IsRequired();
            history.Property(e => e.Cause).HasColumnName("cause").HasMaxLength(16);

            // Places are chapter positions with no key to chapters, so an
            // entry outlives a replaced chapter and keeps its text (012 R8).
            history.Property(e => e.FromChapter).HasColumnName("from_chapter");
            history.Property(e => e.FromOffset).HasColumnName("from_offset");
            history.Property(e => e.ToChapter).HasColumnName("to_chapter");
            history.Property(e => e.ToOffset).HasColumnName("to_offset");
            history.Property(e => e.OccurredAt).HasColumnName("occurred_at");
            history.Property(e => e.EndedAt).HasColumnName("ended_at");
            history.Property(e => e.DurationSeconds).HasColumnName("duration_seconds");
            history.Property(e => e.Revision).HasColumnName("revision");
            history.Property(e => e.ReceivedAt).HasColumnName("received_at");

            // The read and the cap are one person's events on one book by time.
            history
                .HasIndex(e => new { e.AccountId, e.BookId, e.EndedAt })
                .HasDatabaseName("ix_listening_events_account_id_book_id_ended_at");

            // The pruning pass deletes by age across every account.
            history.HasIndex(e => e.EndedAt).HasDatabaseName("ix_listening_events_ended_at");

            // An event cannot outlive the person or the book it names. The
            // account cascade is the whole of account deletion's obligation
            // here, as for notes.
            history
                .HasOne<AccountDao>()
                .WithMany()
                .HasForeignKey(e => e.AccountId)
                .OnDelete(DeleteBehavior.Cascade);

            history
                .HasOne<BookDao>()
                .WithMany()
                .HasForeignKey(e => e.BookId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ListeningHistoryClearDao>(clear =>
        {
            clear.ToTable("listening_history_clears");

            // One row per person per book; the key is what the upsert of a
            // later clear conflicts on.
            clear.HasKey(c => new { c.AccountId, c.BookId });
            clear.Property(c => c.AccountId).HasColumnName("account_id");
            clear.Property(c => c.BookId).HasColumnName("book_id");
            clear.Property(c => c.ClearedAt).HasColumnName("cleared_at");

            clear
                .HasOne<AccountDao>()
                .WithMany()
                .HasForeignKey(c => c.AccountId)
                .OnDelete(DeleteBehavior.Cascade);

            clear
                .HasOne<BookDao>()
                .WithMany()
                .HasForeignKey(c => c.BookId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<FeedbackMessageDao>(feedback =>
        {
            feedback.ToTable("feedback_messages");
            feedback.HasKey(f => f.Id);
            feedback.Property(f => f.Id).HasColumnName("id").ValueGeneratedNever();
            feedback.Property(f => f.Kind)
                .HasColumnName("kind")
                .HasConversion<string>()
                .HasMaxLength(16);
            feedback.Property(f => f.Message).HasColumnName("message");
            feedback.Property(f => f.BookTitle).HasColumnName("book_title").HasMaxLength(300);
            feedback.Property(f => f.BookAuthor).HasColumnName("book_author").HasMaxLength(300);
            feedback.Property(f => f.Page).HasColumnName("page").HasMaxLength(500);
            feedback.Property(f => f.ReplyEmail).HasColumnName("reply_email").HasMaxLength(254);
            feedback.Property(f => f.ReceivedAt).HasColumnName("received_at");
            feedback.Property(f => f.DeliveryState)
                .HasColumnName("delivery_state")
                .HasConversion<string>()
                .HasMaxLength(16);
            feedback.Property(f => f.DeliveryAttempts)
                .HasColumnName("delivery_attempts")
                .HasDefaultValue(0);
            feedback.Property(f => f.NextAttemptAt).HasColumnName("next_attempt_at");
            feedback.Property(f => f.SentAt).HasColumnName("sent_at");

            // The worker reads only due pending rows, and the filter keeps the
            // index the size of the backlog, which is normally empty.
            feedback
                .HasIndex(f => f.NextAttemptAt)
                .HasDatabaseName("ix_feedback_messages_due")
                .HasFilter("delivery_state = 'Pending'");

            // The retention delete.
            feedback
                .HasIndex(f => f.ReceivedAt)
                .HasDatabaseName("ix_feedback_messages_received_at");
        });
    }

    /// <summary>
    /// Moves the identity tables and columns onto this schema's conventions, and
    /// adds the one index that carries a requirement.
    /// </summary>
    private static void ConfigureAccounts(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AccountDao>(account =>
        {
            account.ToTable("accounts");

            account.Property(a => a.IsVerifiedBeneficiary).HasDefaultValue(false);

            // FR-006: one account per address, however many times the same
            // registration arrives, including two that race. The unique index is
            // what settles a race; a read-then-write check in the application
            // cannot.
            //
            // Deliberately not given the Ukrainian collation the catalogue's
            // title and author columns carry. An address is compared for exact
            // equality and never sorted for a reader, and a linguistic collation
            // on an identity column is how two addresses that differ become one
            // account.
            account
                .HasIndex(a => a.NormalizedEmail)
                .IsUnique()
                .HasDatabaseName("ix_accounts_normalized_email");
        });

        // Identity's own table names are AspNetUsers and its columns are
        // PascalCase. The catalogue tables next to them are snake_case, and one
        // database with two conventions is a database people misread.
        var identityTables = new Dictionary<Type, string>
        {
            [typeof(AccountDao)] = "accounts",
            [typeof(IdentityUserClaim<Guid>)] = "account_claims",
            [typeof(IdentityUserLogin<Guid>)] = "account_logins",
            [typeof(IdentityUserToken<Guid>)] = "account_tokens",
        };

        foreach (var (clrType, tableName) in identityTables)
        {
            var entity = modelBuilder.Entity(clrType).Metadata;

            entity.SetTableName(tableName);

            foreach (var property in entity.GetProperties())
            {
                property.SetColumnName(ToSnakeCase(property.Name));
            }
        }
    }

    private static string ToSnakeCase(string name)
    {
        var builder = new System.Text.StringBuilder(name.Length + 8);

        for (var i = 0; i < name.Length; i++)
        {
            if (char.IsUpper(name[i]))
            {
                if (i > 0)
                {
                    builder.Append('_');
                }

                builder.Append(char.ToLowerInvariant(name[i]));
            }
            else
            {
                builder.Append(name[i]);
            }
        }

        return builder.ToString();
    }
}
