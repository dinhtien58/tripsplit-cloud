using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using TripSplit;

public static class MapsChecks
{
    public static async Task Run()
    {
        var n=0;void Check(bool ok,string label){if(!ok)throw new Exception(label);n++;}
        var handler=new ProviderFixture();
        var cfg=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["GoogleMaps:ServerApiKey"]="maps-test-only-not-a-real-key",["GoogleMaps:EnablePaidApi"]="true"}).Build();
        var provider=new GoogleMapsProvider(new Factory(handler),cfg);
        Check(provider.Configured,"Server configured independently from browser key");
        var places=await provider.Search("Đà Lạt",default);
        Check(places.Single().Id=="fixture-id" && places[0].Rating==4.5 && places[0].Hours.Length==1,"Typed fresh Place search fields");
        Check((await provider.Details("fixture-id",default)).Lat==11.9,"Details coordinates preserved");
        var route=await provider.Route(["a","b","c"],"DRIVE",default);
        Check(route.DistanceMeters==1234 && route.DurationSeconds==123.5 && route.Polyline=="fixture","Routes decimal duration and polyline");
        var matrix=await provider.Matrix(["a","b"],"WALK",default);
        Check(matrix.Single().Origin==0 && matrix[0].Destination==1 && matrix[0].Available,"Matrix omitted index zero handled");
        Check(handler.Masks.All(m=>!m.Contains('*')),"Specific field masks only");
        Check(handler.Keys.All(k=>k=="maps-test-only-not-a-real-key") && handler.Urls.All(u=>!u.Contains("key=")),"Server key in headers only");
        handler.Fail=true;
        try{await provider.Search("demo",default);throw new Exception("Expected provider error");}catch(MapsException ex){Check(!ex.Message.Contains("private-provider"),"Provider errors sanitized");}
        var missing=new GoogleMapsProvider(new Factory(handler),new ConfigurationBuilder().Build());
        var calls=handler.Urls.Count;try{await missing.Search("demo",default);throw new Exception("Expected configuration error");}catch(MapsException e){Check(e.Status==503 && calls==handler.Urls.Count,"No-key mode makes no requests");}
        var legacyKey=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["GoogleMaps:ServerApiKey"]="maps-test-only-not-a-real-key"}).Build();
        var disabled=new GoogleMapsProvider(new Factory(handler),legacyKey);
        Check(!disabled.Configured,"A leftover key cannot enable paid Maps calls");
        try{await disabled.Search("demo",default);throw new Exception("Paid Maps called without opt-in");}catch(MapsException e){Check(e.Status==503 && calls==handler.Urls.Count,"Paid calls blocked before HTTP even with a key");}
        try{GoogleMapsProvider.PlaceId("../../secrets?key=x");throw new Exception("Unsafe ID accepted");}catch(ArgumentException){n++;}
        try{await provider.Matrix(Enumerable.Repeat("a",11).ToArray(),"DRIVE",default);throw new Exception("Unbounded matrix");}catch(ArgumentException){n++;}
        var t=new Trip{Days=1,Budget=1000,Travelers=[new(){Id="p",WalkMinutes=15}]};
        Activity A(string id,string time,bool locked=false)=>new(){Id=id,Time=time,EndTime=ItineraryEngine.Clock(ItineraryEngine.Minutes(time)+30),Title=id,Locked=locked,ParticipantIdsJson="[\"p\"]"};
        var activities=new[]{A("start","08:00",true),A("one","10:00"),A("two","12:00"),A("end","16:00",true)};t.Activities=activities.ToList();
        var cells=(from i in Enumerable.Range(0,4) from j in Enumerable.Range(0,4) select new MatrixCell(i,j,1000,600,true)).ToList();
        var preview=JsonSerializer.SerializeToElement(MapRouteOptimizer.Preview(t,activities,cells,"WALK"));
        Check(preview.GetProperty("previewOnly").GetBoolean() && activities[0].Time=="08:00" && activities[3].Time=="16:00","Preview never mutates locked times");
        t.Travelers[0].WalkMinutes=1;
        try{MapRouteOptimizer.Preview(t,activities,cells,"WALK");throw new Exception("Walking limit ignored");}catch(MapsException e){Check(e.Status==422,"Infeasible walk refused");}
        t.Travelers[0].WalkMinutes=15;activities[1].EndTime="";
        try{MapRouteOptimizer.Preview(t,activities,cells,"DRIVE");throw new Exception("Unknown duration invented");}catch(MapsException){n++;}
        Console.WriteLine($"PASS: {n} isolated Maps provider, key isolation, matrix limit and feasibility assertions (no live calls).");
    }
    private sealed class Factory(ProviderFixture handler):IHttpClientFactory{public HttpClient CreateClient(string name)=>new(handler,false);}
    private sealed class ProviderFixture:HttpMessageHandler
    {
        public bool Fail;public List<string> Masks=[];public List<string> Keys=[];public List<string> Urls=[];
        private const string Place="""{"id":"fixture-id","displayName":{"text":"TEST ONLY"},"formattedAddress":"Fixture","location":{"latitude":11.9,"longitude":108.4},"rating":4.5,"regularOpeningHours":{"weekdayDescriptions":["Fixture hours"]},"googleMapsUri":"https://maps.google.com/"}""";
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage r,CancellationToken ct)
        {
            Masks.Add(r.Headers.GetValues("X-Goog-FieldMask").Single());Keys.Add(r.Headers.GetValues("X-Goog-Api-Key").Single());Urls.Add(r.RequestUri!.ToString());
            var json=r.RequestUri.AbsolutePath.Contains("searchText")?"{\"places\":["+Place+"]}":r.RequestUri.AbsolutePath.Contains("computeRoutes")?"""{"routes":[{"distanceMeters":1234,"duration":"123.5s","polyline":{"encodedPolyline":"fixture"}}]}""":r.RequestUri.AbsolutePath.Contains("computeRouteMatrix")?"""[{"destinationIndex":1,"condition":"ROUTE_EXISTS","status":{},"distanceMeters":1000,"duration":"60s"}]""":Place;
            return Task.FromResult(new HttpResponseMessage(Fail?HttpStatusCode.Forbidden:HttpStatusCode.OK){Content=new StringContent(Fail?"private-provider-detail":json)});
        }
    }
}
