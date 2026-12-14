using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TripSplit.Web.Migrations
{
    /// <inheritdoc />
    public partial class SmartBudget : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "BudgetVersion",
                table: "Trips",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "Category",
                table: "Expenses",
                type: "TEXT",
                nullable: false,
                defaultValue: "other");

            migrationBuilder.AddColumn<string>(
                name: "CostPlanId",
                table: "Expenses",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Day",
                table: "Expenses",
                type: "INTEGER",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<string>(
                name: "Scope",
                table: "Expenses",
                type: "TEXT",
                nullable: false,
                defaultValue: "shared");

            migrationBuilder.AddColumn<string>(
                name: "Category",
                table: "Activities",
                type: "TEXT",
                nullable: false,
                defaultValue: "activities");

            migrationBuilder.CreateTable(
                name: "BudgetAllocations",
                columns: table => new
                {
                    Id = table.Column<string>(type: "TEXT", nullable: false),
                    TripId = table.Column<string>(type: "TEXT", nullable: false),
                    Dimension = table.Column<string>(type: "TEXT", nullable: false),
                    Key = table.Column<string>(type: "TEXT", nullable: false),
                    Amount = table.Column<long>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BudgetAllocations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BudgetAllocations_Trips_TripId",
                        column: x => x.TripId,
                        principalTable: "Trips",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "CostPlans",
                columns: table => new
                {
                    Id = table.Column<string>(type: "TEXT", nullable: false),
                    TripId = table.Column<string>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", nullable: false),
                    Amount = table.Column<long>(type: "INTEGER", nullable: false),
                    Day = table.Column<int>(type: "INTEGER", nullable: false),
                    Category = table.Column<string>(type: "TEXT", nullable: false),
                    Scope = table.Column<string>(type: "TEXT", nullable: false),
                    ParticipantIdsJson = table.Column<string>(type: "TEXT", nullable: false),
                    ActivityId = table.Column<string>(type: "TEXT", nullable: true),
                    Notes = table.Column<string>(type: "TEXT", nullable: false),
                    CreatedBy = table.Column<string>(type: "TEXT", nullable: false),
                    RequestId = table.Column<string>(type: "TEXT", nullable: false),
                    Version = table.Column<int>(type: "INTEGER", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CostPlans", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CostPlans_Activities_ActivityId",
                        column: x => x.ActivityId,
                        principalTable: "Activities",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CostPlans_Trips_TripId",
                        column: x => x.TripId,
                        principalTable: "Trips",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Expenses_CostPlanId",
                table: "Expenses",
                column: "CostPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_Expenses_TripId_Day_Category",
                table: "Expenses",
                columns: new[] { "TripId", "Day", "Category" });

            migrationBuilder.CreateIndex(
                name: "IX_BudgetAllocations_TripId_Dimension_Key",
                table: "BudgetAllocations",
                columns: new[] { "TripId", "Dimension", "Key" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CostPlans_ActivityId",
                table: "CostPlans",
                column: "ActivityId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CostPlans_TripId_RequestId",
                table: "CostPlans",
                columns: new[] { "TripId", "RequestId" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Expenses_CostPlans_CostPlanId",
                table: "Expenses",
                column: "CostPlanId",
                principalTable: "CostPlans",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Expenses_CostPlans_CostPlanId",
                table: "Expenses");

            migrationBuilder.DropTable(
                name: "BudgetAllocations");

            migrationBuilder.DropTable(
                name: "CostPlans");

            migrationBuilder.DropIndex(
                name: "IX_Expenses_CostPlanId",
                table: "Expenses");

            migrationBuilder.DropIndex(
                name: "IX_Expenses_TripId_Day_Category",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "BudgetVersion",
                table: "Trips");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "CostPlanId",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "Day",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "Scope",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "Activities");
        }
    }
}
