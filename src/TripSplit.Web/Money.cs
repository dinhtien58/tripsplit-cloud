namespace TripSplit;

public static class Money
{
    public const long Max = 1_000_000_000_000;
    public static Dictionary<string, long> Split(long amount, string[] ids)
    {
        if (amount <= 0 || amount > Max || ids.Length == 0 || ids.Distinct().Count() != ids.Length)
            throw new ArgumentException("Số tiền hoặc danh sách người chia không hợp lệ.");
        // Stable ordering makes remainder allocation deterministic, always in whole VND.
        var ordered = ids.OrderBy(x => x, StringComparer.Ordinal).ToArray();
        return ordered.Select((id, i) => (id, value: amount / ids.Length + (i < amount % ids.Length ? 1 : 0)))
            .ToDictionary(x => x.id, x => x.value);
    }
    public static List<Balance> Balances(Trip t) => t.Travelers.Select(p =>
    {
        var paid = t.Expenses.Where(x => x.PaidBy == p.Id).Sum(x => x.Amount);
        var share = t.Expenses.SelectMany(x => x.Shares).Where(x => x.TravelerId == p.Id).Sum(x => x.Amount);
        var outgoing = t.Settlements.Where(x => x.FromId == p.Id).Sum(x => x.Amount);
        var incoming = t.Settlements.Where(x => x.ToId == p.Id).Sum(x => x.Amount);
        return new Balance(p.Id, p.Name, paid, share, outgoing, incoming, paid - share + outgoing - incoming);
    }).ToList();
    public static List<Transfer> Transfers(List<Balance> b)
    {
        var debtors = b.Where(x => x.Net < 0).OrderBy(x => x.Net).Select(x => (person: x, amount: -x.Net)).ToArray();
        var creditors = b.Where(x => x.Net > 0).OrderByDescending(x => x.Net).Select(x => (person: x, amount: x.Net)).ToArray();
        var result = new List<Transfer>(); int i = 0, j = 0;
        while (i < debtors.Length && j < creditors.Length)
        {
            var n = Math.Min(debtors[i].amount, creditors[j].amount);
            result.Add(new(debtors[i].person.Id, debtors[i].person.Name, creditors[j].person.Id, creditors[j].person.Name, n));
            debtors[i].amount -= n; creditors[j].amount -= n;
            if (debtors[i].amount == 0) i++; if (creditors[j].amount == 0) j++;
        }
        return result;
    }
}
