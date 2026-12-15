using MQTTnet;
using MQTTnet.Protocol;
using Microsoft.EntityFrameworkCore;
using TripSplit;

public static class MqttChecks
{
    public static async Task Run()
    {
        await using var db=new AppDb(new DbContextOptionsBuilder<AppDb>().UseSqlite("Data Source=:memory:").Options);
        await db.Database.OpenConnectionAsync();await db.Database.MigrateAsync();
        db.Accounts.Add(new(){Id="owner",Email="outbox@example.test"});db.Trips.Add(new(){Id="trip",OwnerId="owner"});await db.SaveChangesAsync();
        db.Travelers.Add(new(){Id="p",TripId="trip"});await db.SaveChangesAsync();
        var before=await db.Events.CountAsync();
        using(var tx=await db.Database.BeginTransactionAsync())
        {
            db.Checklist.Add(new(){Id="private",TripId="trip",CreatedBy="owner",Visibility="personal",Title="private-title"});
            await db.SaveChangesAsync();await tx.RollbackAsync();
        }
        db.ChangeTracker.Clear();
        if(await db.Events.CountAsync()!=before || await db.Checklist.AnyAsync())throw new Exception("Rolled-back writes must not leak events");
        db.Checklist.Add(new(){TripId="trip",CreatedBy="owner",Visibility="personal",Title="private-title"});await db.SaveChangesAsync();
        var e=await db.Events.OrderByDescending(e=>e.Id).FirstAsync();
        if(e.AudienceId!="owner" || e.Type!="ChecklistUpdated" || e.PublishedAt!=null)throw new Exception("Personal outbox scope and pending status");
        var count=await db.Events.CountAsync();e.PublishedAt=DateTime.UtcNow;await db.SaveChangesAsync();
        if(await db.Events.CountAsync()!=count)throw new Exception("Publishing must not recursively create events");
        Console.WriteLine("PASS: atomic outbox rollback, personal audience and non-recursive publish assertions.");
    }
    public static async Task Probe(string output)
    {
        var password=Environment.GetEnvironmentVariable("TRIPSPLIT_TEST_MQTT_PASSWORD")??throw new Exception("Test password missing");
        var factory=new MqttClientFactory();
        using(var anonymous=factory.CreateMqttClient())
        {
            var accepted=false;
            try{var result=await anonymous.ConnectAsync(new MqttClientOptionsBuilder().WithTcpServer("127.0.0.1",18883).Build());accepted=(int)result.ResultCode==0;}catch(Exception){}
            if(accepted)throw new Exception("Broker allowed anonymous access");
        }
        using var observer=factory.CreateMqttClient();
        observer.ApplicationMessageReceivedAsync+=args=>
        { File.AppendAllText(output,args.ApplicationMessage.ConvertPayloadToString()+"\n");return Task.CompletedTask; };
        await observer.ConnectAsync(new MqttClientOptionsBuilder().WithTcpServer("127.0.0.1",18883).WithCredentials("tripsplit-observer",password).Build());
        await observer.SubscribeAsync(factory.CreateSubscribeOptionsBuilder().WithTopicFilter(t=>t.WithTopic("tripsplit/trips/+/events").WithAtLeastOnceQoS()).Build());
        var denied=await observer.PublishAsync(new MqttApplicationMessageBuilder().WithTopic("tripsplit/trips/denied/events").WithPayload("{}")
            .WithQualityOfServiceLevel(MqttQualityOfServiceLevel.AtLeastOnce).Build());
        if((int)denied.ReasonCode<128)throw new Exception("Observer write was not denied by ACL");
        Console.WriteLine("READY: anonymous rejected, observer write denied, subscriber connected.");
        await Task.Delay(Timeout.InfiniteTimeSpan);
    }
    public static async Task Duplicate(string tripId,string id,string type)
    {
        var password=Environment.GetEnvironmentVariable("TRIPSPLIT_TEST_MQTT_PASSWORD")??throw new Exception("Test password missing");
        using var client=new MqttClientFactory().CreateMqttClient();
        await client.ConnectAsync(new MqttClientOptionsBuilder().WithTcpServer("127.0.0.1",18883).WithCredentials("tripsplit-app",password).Build());
        var message=new MqttApplicationMessageBuilder().WithTopic(MqttRelay.Topic(tripId)).WithQualityOfServiceLevel(MqttQualityOfServiceLevel.AtLeastOnce)
            .WithPayload(System.Text.Json.JsonSerializer.Serialize(new{Id=long.Parse(id),TripId=tripId,Type=type})).Build();
        await client.PublishAsync(message);await client.PublishAsync(message);
        Console.WriteLine("PASS: duplicate invalidations published without a financial command.");
    }
}
