using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VoxLib.Dal.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class FeedbackMessages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "feedback_messages",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    message = table.Column<string>(type: "text", nullable: true),
                    book_title = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    book_author = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    page = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    reply_email = table.Column<string>(type: "character varying(254)", maxLength: 254, nullable: true),
                    received_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    delivery_state = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    delivery_attempts = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    next_attempt_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    sent_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_feedback_messages", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_feedback_messages_due",
                table: "feedback_messages",
                column: "next_attempt_at",
                filter: "delivery_state = 'Pending'");

            migrationBuilder.CreateIndex(
                name: "ix_feedback_messages_received_at",
                table: "feedback_messages",
                column: "received_at");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "feedback_messages");
        }
    }
}
