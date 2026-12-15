using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public record MapsSearchInput(string Query);
public record MapsLinkInput(string PlaceId, int Version);
public record MapsDayInput(int Day, string Mode = "DRIVE");
public static class MapsEndpoints
{
    public static void MapMaps(this RouteGroupBuilder api)
    {
        api.MapGet("/trips/{id}/maps/config", async (string id, AppDb db, HttpContext c, IMapsProvider maps, IConfiguration cfg) =>
        {
            if (!await TripQueries.Visible(db, TripQueries.UserId(c)).AnyAsync(t => t.Id == id)) return Results.NotFound();
            return Results.Ok(new { serverConfigured = maps.Configured, browserConfigured = !string.IsNullOrWhiteSpace(cfg["GoogleMaps:BrowserApiKey"]), browserApiKey = cfg["GoogleMaps:BrowserApiKey"] ?? "",
                notice = "Chỉ gọi Google Maps khi bạn yêu cầu. Có thể phát sinh phí theo tài khoản Google. Không có khóa thì không tạo dữ liệu bản đồ giả." });
        });
        api.MapPost("/trips/{id}/maps/search", async (string id, MapsSearchInput input, AppDb db, HttpContext c, IMapsProvider maps) =>
        {
            if (!await TripQueries.Visible(db, TripQueries.UserId(c)).AnyAsync(t => t.Id == id)) return Results.NotFound();
            return Results.Ok(await maps.Search(input.Query, c.RequestAborted));
        }).RequireRateLimiting("maps");
        api.MapPut("/trips/{id}/activities/{aid}/place", async (string id, string aid, MapsLinkInput input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db); var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var a = t.Activities.SingleOrDefault(x => x.Id == aid); if (a == null) return Results.NotFound();
            if (a.Locked) throw new ConflictException("Mở khóa hoạt động trước khi thay đổi địa điểm liên kết.");
            if (a.Version != input.Version) throw new ConflictException("Hoạt động đã thay đổi. Hãy tải lại.");
            a.GooglePlaceId = string.IsNullOrEmpty(input.PlaceId) ? "" : GoogleMapsProvider.PlaceId(input.PlaceId); a.Version++; t.ItineraryVersion++;
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new {a.Version});
        });
        api.MapPost("/trips/{id}/maps/day", async (string id, MapsDayInput input, AppDb db, HttpContext c, IMapsProvider maps) =>
        {
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var activities = Day(t, input.Day); GoogleMapsProvider.Mode(input.Mode);
            if (!maps.Configured) throw new MapsException("Chưa cấu hình Google Maps Server API Key.", 503);
            var points = new List<object>();
            foreach (var a in activities) points.Add(new {activityId = a.Id, a.Title, a.Time, a.Day, place = await maps.Details(a.GooglePlaceId, c.RequestAborted)});
            var route = activities.Length > 1 ? await maps.Route(activities.Select(a => a.GooglePlaceId).ToArray(), input.Mode, c.RequestAborted) : null;
            return Results.Ok(new {points, route, attribution = "Google Maps", fetchedAt = DateTime.UtcNow});
        }).RequireRateLimiting("maps");
        api.MapPost("/trips/{id}/maps/optimize", async (string id, MapsDayInput input, AppDb db, HttpContext c, IMapsProvider maps) =>
        {
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var activities = Day(t, input.Day); GoogleMapsProvider.Mode(input.Mode);
            if (activities.Length is < 2 or > 10) throw new ArgumentException("Tối ưu cần 2–10 hoạt động đã liên kết Place ID.");
            var matrix = await maps.Matrix(activities.Select(a => a.GooglePlaceId).ToArray(), input.Mode, c.RequestAborted);
            return Results.Ok(MapRouteOptimizer.Preview(t, activities, matrix, input.Mode));
        }).RequireRateLimiting("maps");
    }
    private static Activity[] Day(Trip t, int day)
    {
        if (day < 1 || day > t.Days) throw new ArgumentException("Ngày ngoài chuyến đi.");
        var activities = t.Activities.Where(a => a.Day == day && ItineraryEngine.Active(a)).OrderBy(a => a.Time).ToArray();
        if (activities.Length is < 1 or > 12) throw new ArgumentException("Chọn ngày có 1–12 hoạt động.");
        if (activities.Any(a => a.GooglePlaceId == "")) throw new ArgumentException("Liên kết Place ID cho tất cả hoạt động trong ngày trước.");
        return activities;
    }
}

// Preview only: preserve all current time slots and anchors; refuse infeasible routes rather than invent times.
public static class MapRouteOptimizer
{
    public static object Preview(Trip t, Activity[] activities, List<MatrixCell> matrix, string mode)
    {
        var n = activities.Length; var lookup = matrix.ToDictionary(x => (x.Origin, x.Destination));
        MatrixCell Edge(int a, int b) => lookup.TryGetValue((a,b), out var e) && e.Available ? e : throw new MapsException("Không có tuyến đường khả thi cho một cặp địa điểm.", 422);
        double Cost(int[] order) => order.Zip(order.Skip(1)).Sum(p => Edge(p.First,p.Second).DurationSeconds);
        bool Feasible(int[] order)
        {
            for (var slot = 0; slot < n; slot++)
            {
                var a = activities[order[slot]]; var at = activities[slot];
                if (ItineraryEngine.Anchor(t,a) && order[slot] != slot) return false;
                var start = ItineraryEngine.Minutes(at.Time); var end = start + ItineraryEngine.End(a) - ItineraryEngine.Minutes(a.Time);
                if (a.EndTime == "" || end > 1439 || a.HoursConfirmed && (start < ItineraryEngine.Minutes(a.OpeningTime) || end > ItineraryEngine.Minutes(a.ClosingTime))) return false;
                if (slot == n-1) continue;
                var edge=Edge(order[slot],order[slot+1]); var next=activities[order[slot+1]];
                if (end + a.RestMinutes + Math.Ceiling(edge.DurationSeconds/60) > ItineraryEngine.Minutes(activities[slot+1].Time)) return false;
                if (mode == "WALK" && t.Travelers.Where(p => BudgetEngine.Participants(a.ParticipantIdsJson).Contains(p.Id) || BudgetEngine.Participants(next.ParticipantIdsJson).Contains(p.Id)).Any(p => edge.DurationSeconds > p.WalkMinutes*60)) return false;
            }
            return BudgetEngine.Calculate(t).Planned <= t.Budget;
        }
        var original = Enumerable.Range(0,n).ToArray(); var best = original.ToArray(); var bestCost = double.PositiveInfinity;
        // Bounded pair swaps retain fixed origin/destination and fixed schedule anchors.
        if (Feasible(best)) bestCost = Cost(best);
        for (var pass = 0; pass < n; pass++)
        {
            var improved = false;
            for (var i=1;i<n-1;i++) for(var j=i+1;j<n-1;j++)
            {
                var candidate=best.ToArray(); (candidate[i],candidate[j])=(candidate[j],candidate[i]);
                if (!Feasible(candidate)) continue; var cost=Cost(candidate);
                if (cost < bestCost) {best=candidate;bestCost=cost;improved=true;}
            }
            if(!improved)break;
        }
        if(double.IsPositiveInfinity(bestCost))throw new MapsException("Không tìm thấy phương án đáp ứng thời gian, ngân sách, giờ mở cửa đã xác nhận và giới hạn đi bộ. Hãy chỉnh các ràng buộc; lịch hiện tại được giữ.",422);
        long Distance(int[] order) => order.Zip(order.Skip(1)).Sum(p=>Edge(p.First,p.Second).DistanceMeters);
        return new {previewOnly=true, before=new {distanceMeters=Distance(original),durationSeconds=Cost(original)}, after=new {distanceMeters=Distance(best),durationSeconds=bestCost},
            plannedCost=BudgetEngine.Calculate(t).Planned, changes=best.Select((index,slot)=>new {activityId=activities[index].Id,title=activities[index].Title, time=activities[slot].Time,
                endTime=ItineraryEngine.Clock(ItineraryEngine.Minutes(activities[slot].Time)+ItineraryEngine.End(activities[index])-ItineraryEngine.Minutes(activities[index].Time)),changed=index!=slot}),
            notice="Bản so sánh chưa lưu. Áp dụng thủ công qua sửa lịch sau khi đối chiếu. Giờ mở cửa là dữ liệu người dùng xác nhận; chưa kiểm tra giờ mở cửa theo ngày lễ. Không bảo đảm tối ưu toàn cục."};
    }
}
