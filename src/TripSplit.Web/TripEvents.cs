using System.Threading.Channels;
using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using MQTTnet;
using MQTTnet.Protocol;

namespace TripSplit;

public class TripEvent
{
    public long Id { get; set; }
    public string TripId { get; set; } = "";
    public string Type { get; set; } = "";
    public string? AudienceId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? PublishedAt { get; set; }
}
public static class TripEvents
{
    public static void Capture(AppDb db)
    {
        db.ChangeTracker.DetectChanges();
        var deletedTrips = db.ChangeTracker.Entries<Trip>().Where(e => e.State == EntityState.Deleted).Select(e => e.Entity.Id).ToHashSet();
        var pending = new HashSet<(string TripId, string Type, string? Audience)>();
        foreach (var entry in db.ChangeTracker.Entries().Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray())
        {
            var result = Describe(db, entry); if (result is { } e && e.TripId != "" && !deletedTrips.Contains(e.TripId)) pending.Add(e);
        }
        db.Events.AddRange(pending.Select(e => new TripEvent { TripId = e.TripId, Type = e.Type, AudienceId = e.Audience }));
    }
    private static (string TripId,string Type,string? Audience)? Describe(AppDb db,EntityEntry e)
    {
        var suffix=e.State==EntityState.Added?"Created":e.State==EntityState.Deleted?"Deleted":"Updated";
        return e.Entity switch
        {
            Expense x=>(x.TripId,"Expense"+suffix,null),
            Activity x=>(x.TripId,"ItineraryUpdated",null),
            CostPlan x=>(x.TripId,"BudgetUpdated",null),
            Trip x when e.State==EntityState.Modified && (e.Property(nameof(Trip.Budget)).IsModified || e.Property(nameof(Trip.BudgetVersion)).IsModified)=>(x.Id,"BudgetUpdated",null),
            TripAccess x when e.State==EntityState.Added=>(x.TripId,"MemberJoined",null),
            Traveler x=>(x.TripId,e.State==EntityState.Added?"MemberJoined":"MemberUpdated",null),
            Settlement x=>(x.TripId,e.State==EntityState.Added?"SettlementCompleted":"SettlementReverted",null),
            ChecklistItem x=>(x.TripId,"ChecklistUpdated",x.Visibility=="personal" && (string?)e.Property(nameof(ChecklistItem.Visibility)).OriginalValue!="shared"?x.CreatedBy:null),
            WalletDocument x=>(x.TripId,"WalletUpdated",null),
            Feedback x=>(db.Activities.Local.FirstOrDefault(a=>a.Id==x.ActivityId)?.TripId ?? db.Activities.Where(a=>a.Id==x.ActivityId).Select(a=>a.TripId).SingleOrDefault() ?? "","VoteUpdated",null),
            _=>null
        };
    }
}
public sealed class TripEventHub
{
    private readonly ConcurrentDictionary<string,ConcurrentDictionary<Guid,Channel<bool>>> subscribers=new();
    public (ChannelReader<bool> Reader,Action Remove) Subscribe(string tripId)
    {
        var group=subscribers.GetOrAdd(tripId,_=>new());var id=Guid.NewGuid();
        var channel=Channel.CreateBounded<bool>(new BoundedChannelOptions(1){FullMode=BoundedChannelFullMode.DropWrite});group[id]=channel;
        return (channel.Reader,()=>{group.TryRemove(id,out _);channel.Writer.TryComplete();});
    }
    public void Wake(string tripId){if(subscribers.TryGetValue(tripId,out var group))foreach(var c in group.Values)c.Writer.TryWrite(true);}
}
public sealed class MqttState { public bool Enabled {get;set;} public volatile bool Connected; }
public sealed class MqttRelay(IServiceScopeFactory scopes,IConfiguration config,TripEventHub hub,MqttState state,ILogger<MqttRelay> logger):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        state.Enabled=bool.TryParse(config["Mqtt:Enabled"],out var enabled)&&enabled;if(!state.Enabled)return;
        var host=config["Mqtt:Host"]??"127.0.0.1";var user=config["Mqtt:Username"];var password=config["Mqtt:Password"];
        var tls=bool.TryParse(config["Mqtt:UseTls"],out var useTls)&&useTls;var loopback=host=="localhost" || System.Net.IPAddress.TryParse(host,out var ip)&&System.Net.IPAddress.IsLoopback(ip);
        var port=tls?8883:1883;
        if(string.IsNullOrWhiteSpace(host)||host.Length>255||config["Mqtt:Port"] is {} portText && (!int.TryParse(portText,out port)||port<1||port>65535))
        {logger.LogWarning("Invalid MQTT host/port; authorized DB fallback remains available.");return;}
        if(string.IsNullOrWhiteSpace(user)||string.IsNullOrWhiteSpace(password)||!tls&&!loopback)
        {logger.LogWarning("MQTT requires username/password and TLS for non-loopback hosts; polling remains available.");return;}
        var factory=new MqttClientFactory();using var client=factory.CreateMqttClient();
        client.ApplicationMessageReceivedAsync+=async args=>
        {
            if(args.ApplicationMessage.Payload.Length>1024)return;
            try
            {
                var message=JsonSerializer.Deserialize<WireEvent>(args.ApplicationMessage.ConvertPayloadToString());if(message==null)return;
                using var scope=scopes.CreateScope();var db=scope.ServiceProvider.GetRequiredService<AppDb>();
                // Incoming packets only wake an invalidation. Validate against committed DB, never replay a financial command.
                if(args.ApplicationMessage.Topic==Topic(message.TripId) && await db.Events.AnyAsync(e=>e.Id==message.Id && e.TripId==message.TripId && e.Type==message.Type,stoppingToken))hub.Wake(message.TripId);
            }
            catch(JsonException){}catch(OperationCanceledException)when(stoppingToken.IsCancellationRequested){}
            catch(Exception ex){logger.LogWarning("MQTT invalidation rejected ({Type}).",ex.GetType().Name);}
        };
        var options=new MqttClientOptionsBuilder().WithTcpServer(host,port)
            .WithClientId("tripsplit-"+Guid.NewGuid().ToString("N")).WithCredentials(user,password).WithTimeout(TimeSpan.FromSeconds(5));
        if(tls)options.WithTlsOptions(o=>o.UseTls());
        var delay=1;
        while(!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if(!client.IsConnected)
                {
                    var connection=await client.ConnectAsync(options.Build(),stoppingToken);
                    if((int)connection.ResultCode!=0)throw new InvalidOperationException("MQTT connection denied");
                    var sub=await client.SubscribeAsync(factory.CreateSubscribeOptionsBuilder().WithTopicFilter(f=>f.WithTopic("tripsplit/trips/+/events").WithAtLeastOnceQoS()).Build(),stoppingToken);
                    if(sub.Items.Any(i=>(int)i.ResultCode>=128))throw new InvalidOperationException("MQTT subscription denied");
                }
                state.Connected=client.IsConnected;
                using var scope=scopes.CreateScope();var db=scope.ServiceProvider.GetRequiredService<AppDb>();
                var pending=await db.Events.Where(e=>e.PublishedAt==null).OrderBy(e=>e.Id).Take(100).ToListAsync(stoppingToken);
                foreach(var e in pending)
                {
                    var result=await client.PublishAsync(new MqttApplicationMessageBuilder().WithTopic(Topic(e.TripId))
                        .WithPayload(JsonSerializer.Serialize(new WireEvent(e.Id,e.TripId,e.Type))).WithQualityOfServiceLevel(MqttQualityOfServiceLevel.AtLeastOnce).WithRetainFlag(false).Build(),stoppingToken);
                    if((int)result.ReasonCode>=128)throw new InvalidOperationException("MQTT publish denied");
                    // Crash after PUBACK can resend this ID. Receivers read the DB cursor, so duplicates cannot create transactions.
                    e.PublishedAt=DateTime.UtcNow;await db.SaveChangesAsync(stoppingToken);
                }
                delay=1;await Task.Delay(pending.Count==100?50:1000,stoppingToken);
            }
            catch(OperationCanceledException)when(stoppingToken.IsCancellationRequested){break;}
            catch(Exception ex)
            {
                state.Connected=false;logger.LogWarning("MQTT relay unavailable ({Type}); committed events retained, retry in {Delay}s.",ex.GetType().Name,delay);
                try{await Task.Delay(TimeSpan.FromSeconds(delay),stoppingToken);}catch(OperationCanceledException){break;}delay=Math.Min(30,delay*2);
            }
        }
        state.Connected=false;
    }
    public static string Topic(string tripId)=>"tripsplit/trips/"+tripId+"/events";
    private sealed record WireEvent(long Id,string TripId,string Type);
}

public static class RealtimeEndpoints
{
    public static void MapRealtime(this RouteGroupBuilder api)
    {
        api.MapGet("/trips/{id}/sync",async(string id,AppDb db,HttpContext c,MqttState state)=>
        {
            if(!await TripQueries.Visible(db,TripQueries.UserId(c)).AnyAsync(t=>t.Id==id))return Results.NotFound();
            return Results.Ok(new{mqttEnabled=state.Enabled,mqttConnected=state.Connected,pending=await db.Events.CountAsync(e=>e.TripId==id && e.PublishedAt==null),fallback="authorized DB replay/SSE + browser polling"});
        });
        api.MapGet("/trips/{id}/events",async(string id,HttpContext c,IServiceScopeFactory scopes,TripEventHub hub)=>
        {
            var uid=TripQueries.UserId(c);
            using(var initial=scopes.CreateScope())
            {
                var db=initial.ServiceProvider.GetRequiredService<AppDb>();
                if(!await TripQueries.Visible(db,uid).AnyAsync(t=>t.Id==id)){c.Response.StatusCode=404;return;}
            }
            var raw=c.Request.Headers["Last-Event-ID"].FirstOrDefault()??c.Request.Query["since"].FirstOrDefault();
            if(raw!=null && (!long.TryParse(raw,out var cursor)||cursor<0)){c.Response.StatusCode=400;return;}
            long last=raw==null?0:long.Parse(raw);var listener=hub.Subscribe(id);
            c.Response.ContentType="text/event-stream";c.Response.Headers["X-Accel-Buffering"]="no";
            try
            {
                if(raw==null)
                {
                    using var scope=scopes.CreateScope();var db=scope.ServiceProvider.GetRequiredService<AppDb>();
                    last=await db.Events.Where(e=>e.TripId==id).Select(e=>(long?)e.Id).MaxAsync(c.RequestAborted)??0;
                }
                await c.Response.WriteAsync($"event: ready\nid: {last}\ndata: {{\"ready\":true}}\n\n",c.RequestAborted);await c.Response.Body.FlushAsync(c.RequestAborted);
                var renewAt=DateTime.UtcNow.AddMinutes(5);
                while(!c.RequestAborted.IsCancellationRequested && DateTime.UtcNow<renewAt)
                {
                    using var scope=scopes.CreateScope();var db=scope.ServiceProvider.GetRequiredService<AppDb>();
                    if(!await TripQueries.Visible(db,uid).AnyAsync(t=>t.Id==id,c.RequestAborted))break;
                    var events=await db.Events.AsNoTracking().Where(e=>e.TripId==id && e.Id>last && (e.AudienceId==null||e.AudienceId==uid)).OrderBy(e=>e.Id).Take(100).ToListAsync(c.RequestAborted);
                    foreach(var e in events)
                    {
                        await c.Response.WriteAsync($"event: trip-update\nid: {e.Id}\ndata: {JsonSerializer.Serialize(new{type=e.Type})}\n\n",c.RequestAborted);last=e.Id;
                    }
                    await c.Response.WriteAsync(": keepalive\n\n",c.RequestAborted);await c.Response.Body.FlushAsync(c.RequestAborted);
                    if(events.Count==100)continue;
                    using var timeout=CancellationTokenSource.CreateLinkedTokenSource(c.RequestAborted);timeout.CancelAfter(TimeSpan.FromSeconds(5));
                    try{await listener.Reader.ReadAsync(timeout.Token);}catch(OperationCanceledException)when(!c.RequestAborted.IsCancellationRequested){}
                }
            }
            catch(OperationCanceledException)when(c.RequestAborted.IsCancellationRequested){}
            finally{listener.Remove();}
        }).RequireRateLimiting("streams");
    }
}
