using TripSplit;

if(args.Length==2 && args[0]=="--mqtt-probe"){await MqttChecks.Probe(args[1]);return;}
if(args.Length==4 && args[0]=="--mqtt-duplicate"){await MqttChecks.Duplicate(args[1],args[2],args[3]);return;}

if (args.Length == 4 && args[0] == "--seed-import")
{ await ImportFixture.Seed(args[1], args[2], args[3]); return; }

var count = 0;
void Check(bool condition, string label) { if (!condition) throw new Exception(label); count++; }
var random = new Random(2026);
for (var i = 0; i < 1000; i++)
{
    var n = random.Next(1, 31); var amount = random.NextInt64(1, Money.Max);
    var ids = Enumerable.Range(0, n).Select(x => x.ToString("D2")).ToArray();
    var split = Money.Split(amount, ids);
    Check(split.Values.Sum() == amount, "Split must conserve total VND");
    Check(split.Values.Max() - split.Values.Min() <= 1, "Equal split differs by at most 1 VND");
    Check(split.OrderBy(x => x.Key).SequenceEqual(Money.Split(amount, ids.Reverse().ToArray()).OrderBy(x => x.Key)), "Remainder must be deterministic");
}
var t = new Trip { Travelers = [new() { Id = "a", Name = "An" }, new() { Id = "b", Name = "Bình" }, new() { Id = "c", Name = "Chi" }] };
void Expense(long amount, string payer, string[] ids) => t.Expenses.Add(new Expense { Amount = amount, PaidBy = payer, Shares = Money.Split(amount, ids).Select(x => new ExpenseShare { TravelerId = x.Key, Amount = x.Value }).ToList() });
Expense(900000, "a", ["a", "b", "c"]); Expense(300000, "b", ["b", "c"]); Expense(150000, "c", ["a", "b", "c"]);
var b = Money.Balances(t);
Check(b.Single(x => x.Id == "a").Net == 550000, "An receives 550000");
Check(b.Single(x => x.Id == "b").Net == -200000, "Binh owes 200000");
Check(b.Single(x => x.Id == "c").Net == -350000, "Chi owes 350000");
Check(b.Sum(x => x.Net) == 0, "Net balances sum to zero");
foreach (var x in Money.Transfers(b)) t.Settlements.Add(new() { FromId = x.FromId, ToId = x.ToId, Amount = x.Amount });
Check(Money.Balances(t).All(x => x.Net == 0), "Settlements clear balances");
Check(Money.Transfers(Money.Balances(t)).Count == 0, "No transfers after settlement");
foreach (var ids in new[] { Array.Empty<string>(), new[] { "a", "a" } })
{
    try { Money.Split(100, ids); throw new Exception("Invalid participants accepted"); } catch (ArgumentException) { count++; }
}
Console.WriteLine($"PASS: {count} money assertions, including 1000 randomized cases and settlement round trip.");
await MigrationChecks.Run();
BudgetChecks.Run();
ItineraryChecks.Run();
await AiChecks.Run();
await PlanReviewChecks.Run();
await ImportChecks.Run();
await MapsChecks.Run();
await MqttChecks.Run();
