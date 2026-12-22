using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VoxLib.Dal.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ListeningPositionHidden : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "is_hidden",
                table: "listening_positions",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "is_hidden",
                table: "listening_positions");
        }
    }
}
