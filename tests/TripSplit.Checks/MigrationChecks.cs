using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TripSplit;

public static class MigrationChecks
{
    public static async Task Run()
    {
        var folder = Directory.CreateTempSubdirectory("tripsplit-migration-").FullName;
        var file = Path.Combine(folder, "tripsplit.db"); int checks = 0;
        void Check(bool value, string message) { if (!value) throw new Exception(message); checks++; }
        try
        {
            using (var old = new SqliteConnection($"Data Source={file};Foreign Keys=True"))
            {
                old.Open(); using var command = old.CreateCommand();
                command.CommandText = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "fixtures", "v1-schema.sql")); command.ExecuteNonQuery();
                command.CommandText = """
                    DROP TABLE __EFMigrationsHistory;
                    INSERT INTO Accounts VALUES ('owner','owner@example.test','Owner','old-password-hash-preserved');
                    INSERT INTO Trips VALUES ('trip','owner','Legacy trip','Dalat','2027-01-01',3,1000000,'LEGACY-INVITE','2026-12-14 00:00:00');
                    INSERT INTO Travelers VALUES ('a','trip','An',25,'Nature','balanced',30,'','');
                    INSERT INTO Travelers VALUES ('b','trip','Binh',60,'Rest','relaxed',15,'','');
                    INSERT INTO Activities VALUES ('act','trip',1,'09:00','Legacy activity','Demo location','','',90000,'["a","b"]','manual');
                    INSERT INTO Expenses VALUES ('expense','trip',NULL,'Legacy expense',100001,'a','owner','legacy-expense','2026-12-14 00:00:00');
                    INSERT INTO Shares VALUES ('expense','a',50001);
                    INSERT INTO Shares VALUES ('expense','b',50000);
                    INSERT INTO Settlements VALUES ('settlement','trip','b','a',10000,'legacy-payment','2026-12-14 00:00:00');
                    """;
                command.ExecuteNonQuery();
            }
            var options = new DbContextOptionsBuilder<AppDb>().UseSqlite($"Data Source={file};Foreign Keys=True").Options;
            await using (var db = new AppDb(options))
            {
                await SchemaUpgrader.Initialize(db, folder);
                var t = await TripQueries.Load(db, "trip", "owner") ?? throw new Exception("Legacy trip lost");
                Check(t.Travelers.Count == 2 && t.Expenses.Count == 1 && t.Settlements.Count == 1, "Legacy rows preserved");
                Check(t.InviteCode == "LEGACY-INVITE" && t.Budget == 1000000, "Trip preserved");
                Check((await db.Accounts.SingleAsync()).PasswordHash == "old-password-hash-preserved", "Password hash unchanged");
                Check(Money.Balances(t).Single(x => x.Id == "a").Net == 40000 && Money.Balances(t).Sum(x => x.Net) == 0, "Legacy ledger and settlement exact");
                Check(t.Expenses[0].Category == "other" && t.Expenses[0].Day == 1 && t.Expenses[0].Scope == "shared", "Legacy expense metadata defaults");
                Check(t.Activities[0].Category == "activities", "Legacy activity default category");
                Check((await db.Database.GetAppliedMigrationsAsync()).Count() == 6, "Baseline, budget, itinerary and import migrations recorded");
                Check(t.Activities[0].Status == "planned" && t.Activities[0].Kind == "activity" && t.Activities[0].Version == 1 && !t.Activities[0].Locked, "Legacy itinerary defaults preserve behavior");
                Check(!db.Database.HasPendingModelChanges(), "Snapshot matches model");
                Check(t.Activities[0].GooglePlaceId == "", "Legacy activities have no invented Place ID");
                db.Checklist.Add(new() { Id="legacy-task", TripId="trip", CreatedBy="owner", Title="Keep private task", Visibility="personal" });
                db.Wallet.Add(new() { Id="legacy-doc", TripId="trip", CreatedBy="owner", Title="Keep booking", BookingCode="DEMO" });
                await db.SaveChangesAsync();
                Check(Directory.GetFiles(Path.Combine(folder, "migration-backups"), "*.db").Length == 1, "Backup before adoption");
                await SchemaUpgrader.Initialize(db, folder);
                Check(Directory.GetFiles(Path.Combine(folder, "migration-backups"), "*.db").Length == 1, "Upgrade is idempotent");
            }
            await using (var reopened = new AppDb(options))
            {
                await SchemaUpgrader.Initialize(reopened, folder); Check(await reopened.Expenses.CountAsync() == 1, "Data survives a new DbContext/restart");
                Check((await reopened.Checklist.SingleAsync()).Visibility == "personal" && (await reopened.Wallet.SingleAsync()).BookingCode == "DEMO", "Travel metadata survives restart after legacy upgrade");
            }
            var backup = Directory.GetFiles(Path.Combine(folder, "migration-backups"), "*.db").Single();
            using (var snapshot = new SqliteConnection($"Data Source={backup}"))
            { snapshot.Open(); using var c = snapshot.CreateCommand(); c.CommandText = "SELECT Amount FROM Expenses WHERE Id='expense';"; Check(Convert.ToInt64(c.ExecuteScalar()) == 100001, "Backup contains original expense"); c.CommandText = "PRAGMA integrity_check;"; Check((string)c.ExecuteScalar()! == "ok", "Backup integrity"); }
            // Also upgrade an installation that already adopted Smart Budget.
            var budgetFolder = Directory.CreateDirectory(Path.Combine(folder, "budget-v2")).FullName;
            var budgetFile = Path.Combine(budgetFolder, "tripsplit.db");
            var budgetOptions = new DbContextOptionsBuilder<AppDb>().UseSqlite($"Data Source={budgetFile};Foreign Keys=True").Options;
            await using (var v2 = new AppDb(budgetOptions))
            {
                await v2.GetService<IMigrator>().MigrateAsync("20261214163600_SmartBudget");
                await v2.Database.ExecuteSqlRawAsync("""
                    INSERT INTO Accounts VALUES ('owner','budget@example.test','Owner','same-hash');
                    INSERT INTO Trips (Id,OwnerId,Name,Destination,StartDate,Days,Budget,InviteCode,CreatedAt,BudgetVersion)
                    VALUES ('trip','owner','Budget upgrade','Dalat','2027-01-01',3,1000000,'BUDGET-INVITE','2026-12-14 00:00:00',7);
                    INSERT INTO BudgetAllocations VALUES ('cap','trip','category','lodging',600000);
                    INSERT INTO CostPlans VALUES ('plan','trip','Hotel',600000,1,'lodging','shared','[]',NULL,'keep note','owner','keep-request',3,'2026-12-14 00:00:00');
                    """);
                await SchemaUpgrader.Initialize(v2, budgetFolder);
                var upgraded = await TripQueries.Load(v2, "trip", "owner") ?? throw new Exception("Budget trip lost");
                Check(upgraded.BudgetVersion == 7 && upgraded.BudgetAllocations.Single().Amount == 600000, "Existing budget revision and cap preserved");
                Check(upgraded.CostPlans.Single().Version == 3 && upgraded.CostPlans.Single().RequestId == "keep-request", "Existing commitment/retry key preserved");
                Check(Directory.GetFiles(Path.Combine(budgetFolder,"migration-backups"),"*.db").Length == 1, "Backup before budget-to-itinerary upgrade");
                Check((await v2.Database.GetAppliedMigrationsAsync()).Count() == 6, "Budget-to-import migration recorded");
            }
            var badFile = Path.Combine(folder, "unknown.db");
            using (var bad = new SqliteConnection($"Data Source={badFile}"))
            { bad.Open(); using var c = bad.CreateCommand(); c.CommandText = "CREATE TABLE Accounts (Id TEXT); INSERT INTO Accounts VALUES ('keep-me');"; c.ExecuteNonQuery(); }
            await using (var badDb = new AppDb(new DbContextOptionsBuilder<AppDb>().UseSqlite($"Data Source={badFile}").Options))
            {
                bool refused = false; try { await SchemaUpgrader.Initialize(badDb, folder); } catch (InvalidOperationException) { refused = true; }
                Check(refused, "Unknown schema upgrade refused");
                using var c = badDb.Database.GetDbConnection().CreateCommand(); c.CommandText = "SELECT Id FROM Accounts;"; Check((string)c.ExecuteScalar()! == "keep-me", "Unknown database untouched");
            }
            Console.WriteLine($"PASS: {checks} populated v1 adoption/backup/migration/restart assertions.");
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            if (Path.GetFullPath(folder).StartsWith(Path.GetFullPath(Path.GetTempPath()), StringComparison.OrdinalIgnoreCase) && Path.GetFileName(folder).StartsWith("tripsplit-migration-")) Directory.Delete(folder, true);
        }
    }
}
