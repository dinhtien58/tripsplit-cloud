using System.Text.Json;
using System.Text.RegularExpressions;

namespace TripSplit;

public sealed class MapsException(string message, int status = 502) : Exception(message) { public int Status { get; } = status; }
public record MapPlace(string Id, string Name, string Address, double Lat, double Lng, double? Rating, string[] Hours, string? PriceLevel, string MapsUrl, JsonElement? Attributions);
public record MapRoute(long DistanceMeters, double DurationSeconds, string Polyline);
public record MatrixCell(int Origin, int Destination, long DistanceMeters, double DurationSeconds, bool Available);
public interface IMapsProvider
{
    bool Configured { get; }
    Task<List<MapPlace>> Search(string query, CancellationToken ct);
    Task<MapPlace> Details(string placeId, CancellationToken ct);
    Task<MapRoute> Route(string[] ids, string mode, CancellationToken ct);
    Task<List<MatrixCell>> Matrix(string[] ids, string mode, CancellationToken ct);
}
public sealed partial class GoogleMapsProvider(IHttpClientFactory clients, IConfiguration config) : IMapsProvider
{
    public bool Configured => config.GetValue<bool>("GoogleMaps:EnablePaidApi") && !string.IsNullOrWhiteSpace(config["GoogleMaps:ServerApiKey"]);
    [GeneratedRegex("^[A-Za-z0-9_-]{1,255}$")] private static partial Regex PlacePattern();
    public static string PlaceId(string value) => value != null && PlacePattern().IsMatch(value) ? value : throw new ArgumentException("Place ID không hợp lệ.");
    public static string Mode(string mode) => mode is "DRIVE" or "WALK" or "BICYCLE" ? mode : throw new ArgumentException("Chế độ di chuyển không hợp lệ.");
    private async Task<JsonDocument> Request(string url, object? body, string mask, CancellationToken ct)
    {
        if (!Configured) throw new MapsException("API Maps đang tắt. Hãy dùng liên kết mở Google Maps trong tab Bản đồ.", 503);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct); deadline.CancelAfter(TimeSpan.FromSeconds(25));
        try
        {
            // Fixed provider origins, no user supplied URLs or API keys in query strings/logs.
            using var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, url);
            request.Headers.Add("X-Goog-Api-Key", config["GoogleMaps:ServerApiKey"]); request.Headers.Add("X-Goog-FieldMask", mask);
            if (body != null) request.Content = JsonContent.Create(body);
            using var response = await clients.CreateClient("maps").SendAsync(request, deadline.Token);
            if (!response.IsSuccessStatusCode) throw new MapsException($"Google Maps trả HTTP {(int)response.StatusCode}. Kiểm tra API được bật, giới hạn khóa và quota.", response.StatusCode == System.Net.HttpStatusCode.TooManyRequests ? 429 : 502);
            return JsonDocument.Parse(await response.Content.ReadAsStringAsync(deadline.Token));
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new MapsException("Google Maps phản hồi quá chậm; chưa thay đổi lịch trình.", 504); }
        catch (HttpRequestException) { throw new MapsException("Không kết nối được Google Maps; hãy thử lại sau."); }
        catch (JsonException) { throw new MapsException("Google Maps trả dữ liệu không hợp lệ."); }
    }
    private const string Fields = "id,displayName,formattedAddress,location,rating,regularOpeningHours.weekdayDescriptions,priceLevel,googleMapsUri,attributions";
    private static MapPlace ParsePlace(JsonElement p) => new(p.GetProperty("id").GetString()!, p.GetProperty("displayName").GetProperty("text").GetString()!,
        p.TryGetProperty("formattedAddress", out var a) ? a.GetString()! : "", p.GetProperty("location").GetProperty("latitude").GetDouble(), p.GetProperty("location").GetProperty("longitude").GetDouble(),
        p.TryGetProperty("rating", out var r) ? r.GetDouble() : null,
        p.TryGetProperty("regularOpeningHours", out var h) && h.TryGetProperty("weekdayDescriptions", out var days) ? days.EnumerateArray().Select(x => x.GetString()!).ToArray() : [],
        p.TryGetProperty("priceLevel", out var price) ? price.GetString() : null, p.TryGetProperty("googleMapsUri", out var u) ? u.GetString()! : "https://maps.google.com/",
        p.TryGetProperty("attributions", out var at) ? at.Clone() : null);
    public async Task<List<MapPlace>> Search(string query, CancellationToken ct)
    {
        Validation.Text(query, "Từ khóa tìm địa điểm", 200);
        using var doc = await Request("https://places.googleapis.com/v1/places:searchText", new {textQuery = query, languageCode = "vi", pageSize = 8}, string.Join(',', Fields.Split(',').Select(f => "places." + f)), ct);
        return doc.RootElement.TryGetProperty("places", out var places) ? places.EnumerateArray().Select(ParsePlace).ToList() : [];
    }
    public async Task<MapPlace> Details(string placeId, CancellationToken ct)
    {
        using var doc = await Request("https://places.googleapis.com/v1/places/" + PlaceId(placeId) + "?languageCode=vi", null, Fields, ct);
        return ParsePlace(doc.RootElement);
    }
    private static object Waypoint(string id) => new {placeId = PlaceId(id)};
    public async Task<MapRoute> Route(string[] ids, string mode, CancellationToken ct)
    {
        if (ids.Length is < 2 or > 12) throw new ArgumentException("Tuyến đường cần 2–12 điểm.");
        using var doc = await Request("https://routes.googleapis.com/directions/v2:computeRoutes", new {origin = Waypoint(ids[0]), destination = Waypoint(ids[^1]),
            intermediates = ids.Skip(1).SkipLast(1).Select(Waypoint), travelMode = Mode(mode), languageCode = "vi", units = "METRIC"},
            "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline", ct);
        if (!doc.RootElement.TryGetProperty("routes", out var routes) || routes.GetArrayLength() == 0) throw new MapsException("Không có tuyến đường khả dụng.", 422);
        var r = routes[0]; return new(r.GetProperty("distanceMeters").GetInt64(), Seconds(r.GetProperty("duration").GetString()!), r.GetProperty("polyline").GetProperty("encodedPolyline").GetString()!);
    }
    private static double Seconds(string duration) => double.Parse(duration.TrimEnd('s'), System.Globalization.CultureInfo.InvariantCulture);
    public async Task<List<MatrixCell>> Matrix(string[] ids, string mode, CancellationToken ct)
    {
        if (ids.Length is < 2 or > 10) throw new ArgumentException("Ma trận giới hạn 2–10 điểm (tối đa 100 phần tử).");
        using var doc = await Request("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix", new {
            origins = ids.Select(id => new {waypoint = Waypoint(id)}), destinations = ids.Select(id => new {waypoint = Waypoint(id)}), travelMode = Mode(mode)},
            "originIndex,destinationIndex,status,condition,distanceMeters,duration", ct);
        return doc.RootElement.EnumerateArray().Select(x => new MatrixCell(x.TryGetProperty("originIndex", out var o) ? o.GetInt32() : 0,
            x.TryGetProperty("destinationIndex", out var d) ? d.GetInt32() : 0,
            x.TryGetProperty("distanceMeters", out var distance) ? distance.GetInt64() : 0, x.TryGetProperty("duration", out var duration) ? Seconds(duration.GetString()!) : 0,
            x.TryGetProperty("condition", out var condition) && condition.GetString() == "ROUTE_EXISTS" && (!x.TryGetProperty("status", out var status) || !status.TryGetProperty("code", out var code) || code.GetInt32() == 0))).ToList();
    }
}
