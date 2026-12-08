using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VoxLib.Dal.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ListeningHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "device_id",
                table: "listening_positions",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "listening_events",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    account_id = table.Column<Guid>(type: "uuid", nullable: false),
                    book_id = table.Column<Guid>(type: "uuid", nullable: false),
                    device_id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    cause = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                    from_chapter = table.Column<int>(type: "integer", nullable: true),
                    from_offset = table.Column<int>(type: "integer", nullable: true),
                    to_chapter = table.Column<int>(type: "integer", nullable: false),
                    to_offset = table.Column<int>(type: "integer", nullable: false),
                    occurred_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ended_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    duration_seconds = table.Column<int>(type: "integer", nullable: true),
                    revision = table.Column<int>(type: "integer", nullable: false),
                    received_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_listening_events", x => x.id);
                    table.ForeignKey(
                        name: "FK_listening_events_accounts_account_id",
                        column: x => x.account_id,
                        principalTable: "accounts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_listening_events_books_book_id",
                        column: x => x.book_id,
                        principalTable: "books",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "listening_history_clears",
                columns: table => new
                {
                    account_id = table.Column<Guid>(type: "uuid", nullable: false),
                    book_id = table.Column<Guid>(type: "uuid", nullable: false),
                    cleared_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_listening_history_clears", x => new { x.account_id, x.book_id });
                    table.ForeignKey(
                        name: "FK_listening_history_clears_accounts_account_id",
                        column: x => x.account_id,
                        principalTable: "accounts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_listening_history_clears_books_book_id",
                        column: x => x.book_id,
                        principalTable: "books",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_listening_events_account_id_book_id_ended_at",
                table: "listening_events",
                columns: new[] { "account_id", "book_id", "ended_at" });

            migrationBuilder.CreateIndex(
                name: "IX_listening_events_book_id",
                table: "listening_events",
                column: "book_id");

            migrationBuilder.CreateIndex(
                name: "ix_listening_events_ended_at",
                table: "listening_events",
                column: "ended_at");

            migrationBuilder.CreateIndex(
                name: "IX_listening_history_clears_book_id",
                table: "listening_history_clears",
                column: "book_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "listening_events");

            migrationBuilder.DropTable(
                name: "listening_history_clears");

            migrationBuilder.DropColumn(
                name: "device_id",
                table: "listening_positions");
        }
    }
}
