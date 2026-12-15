using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TripSplit.Web.Migrations
{
    /// <inheritdoc />
    public partial class GooglePlaceLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "GooglePlaceId",
                table: "Activities",
                type: "TEXT",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "GooglePlaceId",
                table: "Activities");
        }
    }
}
