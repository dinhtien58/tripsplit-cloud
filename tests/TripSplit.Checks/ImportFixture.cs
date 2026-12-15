using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using TripSplit;

// Test assembly only: no fixture route or provider switch exists in the web app.
public static class ImportFixture
{
    public static async Task Seed(string file,string tripId,string accountId)
    {
        Console.InputEncoding=System.Text.Encoding.UTF8;
        file=Path.GetFullPath(file);var folder=Path.GetDirectoryName(file)!;
        if(!folder.StartsWith(Path.GetFullPath(Path.GetTempPath()),StringComparison.OrdinalIgnoreCase)||
            !(Path.GetFileName(folder).StartsWith("tripsplit-test-")||Path.GetFileName(folder).StartsWith("tripsplit-browser-"))||Path.GetFileName(file)!="tripsplit.db")
            throw new InvalidOperationException("Fixture may only write test-created temporary databases.");
        using var input=JsonDocument.Parse(await Console.In.ReadToEndAsync());
        await using var db=new AppDb(new DbContextOptionsBuilder<AppDb>().UseSqlite($"Data Source={file};Foreign Keys=True").Options);
        using var tx=await BudgetEndpoints.Write(db);
        var trip=await TripQueries.Load(db,tripId,accountId)??throw new InvalidOperationException("Fixture trip not owned/accessible");
        var draft=new ImportDraft {TripId=tripId,AccountId=accountId,SourceName="Isolated provider fixture",SourceHash=Guid.NewGuid().ToString("N"),Fingerprint=ImportEngine.Fingerprint(trip),Json=input.RootElement.GetProperty("extraction").GetRawText()};
        if(input.RootElement.TryGetProperty("expired",out var expired)&&expired.GetBoolean())draft.CreatedAt=DateTime.UtcNow.AddDays(-2);
        db.ImportDrafts.Add(draft);await db.SaveChangesAsync();await tx.CommitAsync();
        Console.WriteLine(JsonSerializer.Serialize(new{id=draft.Id}));
    }
}
