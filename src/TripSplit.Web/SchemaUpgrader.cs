using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Operations;

namespace TripSplit;

public static class SchemaUpgrader
{
    public static async Task Initialize(AppDb db, string dataDirectory)
    {
        await db.Database.OpenConnectionAsync();
        var connection = (SqliteConnection)db.Database.GetDbConnection();
        var tables = await Tables(connection);
        var applied = (await db.Database.GetAppliedMigrationsAsync()).ToArray();
        var hasDataSchema = tables.Contains("Accounts");
        var legacy = hasDataSchema && applied.Length == 0;
        if (!hasDataSchema && tables.Any(x => !x.StartsWith("__EF") && x != "sqlite_sequence"))
            throw new InvalidOperationException("Unrecognized database schema. Migration stopped without replacing data.");
        if (legacy)
        {
            var assembly = db.GetService<IMigrationsAssembly>();
            var initial = assembly.Migrations.Single(m => m.Key.EndsWith("_InitialV1", StringComparison.Ordinal));
            var migration = assembly.CreateMigration(initial.Value, db.Database.ProviderName!);
            // Only adopt the exact v1 table shapes. Unknown or partly modified databases fail closed.
            foreach (var table in migration.UpOperations.OfType<CreateTableOperation>())
            {
                if (!tables.Contains(table.Name)) throw new InvalidOperationException("Legacy schema incomplete; automatic adoption refused.");
                using var command = connection.CreateCommand();
                command.CommandText = "PRAGMA table_info(\"" + table.Name.Replace("\"", "\"\"") + "\");";
                using var reader = await command.ExecuteReaderAsync();
                var columns = new Dictionary<string, (string Type, bool Nullable, int PrimaryKey)>();
                while (await reader.ReadAsync()) columns.Add(reader.GetString(1), (reader.GetString(2), reader.GetInt64(3) == 0, reader.GetInt32(5)));
                if (columns.Count != table.Columns.Count || table.Columns.Any(c => !columns.TryGetValue(c.Name, out var found) ||
                    !string.Equals(found.Type, c.ColumnType, StringComparison.OrdinalIgnoreCase) || found.Nullable != c.IsNullable))
                    throw new InvalidOperationException("Legacy schema differs from v1; review a backup before upgrading.");
                var primaryKey = columns.Where(c => c.Value.PrimaryKey > 0).OrderBy(c => c.Value.PrimaryKey).Select(c => c.Key);
                if (!primaryKey.SequenceEqual(table.PrimaryKey?.Columns ?? [])) throw new InvalidOperationException("Legacy primary key differs; upgrade refused.");
            }
            Backup(connection, dataDirectory);
            using var tx = connection.BeginTransaction(deferred: false);
            using var baseline = connection.CreateCommand(); baseline.Transaction = tx;
            baseline.CommandText = "CREATE TABLE IF NOT EXISTS \"__EFMigrationsHistory\" (\"MigrationId\" TEXT NOT NULL CONSTRAINT \"PK___EFMigrationsHistory\" PRIMARY KEY, \"ProductVersion\" TEXT NOT NULL);" +
                "INSERT OR IGNORE INTO \"__EFMigrationsHistory\" (\"MigrationId\",\"ProductVersion\") VALUES ($id,$version);";
            baseline.Parameters.AddWithValue("$id", initial.Key); baseline.Parameters.AddWithValue("$version", "10.0.16");
            await baseline.ExecuteNonQueryAsync(); await tx.CommitAsync();
        }
        var pending = (await db.Database.GetPendingMigrationsAsync()).ToArray();
        if (pending.Length > 0 && hasDataSchema && !legacy) Backup(connection, dataDirectory);
        await db.Database.MigrateAsync();
        await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;");
    }
    private static async Task<HashSet<string>> Tables(SqliteConnection connection)
    {
        using var command = connection.CreateCommand(); command.CommandText = "SELECT name FROM sqlite_master WHERE type='table';";
        using var reader = await command.ExecuteReaderAsync(); var result = new HashSet<string>();
        while (await reader.ReadAsync()) result.Add(reader.GetString(0)); return result;
    }
    private static void Backup(SqliteConnection connection, string dataDirectory)
    {
        var folder = Path.Combine(dataDirectory, "migration-backups"); Directory.CreateDirectory(folder);
        var file = Path.Combine(folder, $"before-migration-{DateTime.UtcNow:yyyyMMddTHHmmssfff}-{Guid.NewGuid():N}.db");
        using var destination = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = file }.ToString());
        destination.Open(); connection.BackupDatabase(destination);
        using var check = destination.CreateCommand(); check.CommandText = "PRAGMA integrity_check;";
        if (!string.Equals(check.ExecuteScalar()?.ToString(), "ok", StringComparison.Ordinal)) throw new InvalidOperationException("Migration backup integrity check failed.");
        if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(file, UnixFileMode.UserRead | UnixFileMode.UserWrite);
    }
}
