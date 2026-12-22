using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VoxLib.Dal.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRecommendedPlace : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "recommended_place",
                table: "books",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "recommended_place",
                table: "books");
        }
    }
}
