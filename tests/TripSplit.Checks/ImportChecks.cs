using System.IO.Compression;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using TripSplit;

public static class ImportChecks
{
    public static async Task Run()
    {
        int n=0;void Check(bool value,string message){if(!value)throw new Exception(message);n++;}
        void Refused(Action action){try{action();throw new Exception("Unsafe source accepted");}catch(ArgumentException){n++;}}
        byte[] Workbook(bool dtd=false)
        {
            using var stream=new MemoryStream();
            using(var zip=new ZipArchive(stream,ZipArchiveMode.Create,true))
            {
                void Entry(string path,string text){using var w=new StreamWriter(zip.CreateEntry(path).Open());w.Write(text);}
                Entry("xl/workbook.xml","""<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Free layout" sheetId="1" r:id="s1"/><sheet name="Notes" sheetId="2" r:id="s2"/></sheets></workbook>""");
                Entry("xl/_rels/workbook.xml.rels","""<Relationships><Relationship Id="s1" Target="worksheets/a.xml"/><Relationship Id="s2" Target="worksheets/b.xml"/></Relationships>""");
                Entry("xl/styles.xml","""<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="USD #,##0"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="20"/><xf numFmtId="165"/></cellXfs></styleSheet>""");
                Entry("xl/sharedStrings.xml","""<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>An paid hotel 1200001 VND</t></si></sst>""");
                var serial=new DateTime(2027,1,1).ToOADate().ToString(System.Globalization.CultureInfo.InvariantCulture);
                Entry("xl/worksheets/a.xml",(dtd?"<!DOCTYPE sheet [<!ENTITY x SYSTEM 'file:///not-readable'>]>":"")+ $"""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="4"><c r="C4" t="s"><v>0</v></c><c r="D4" s="1"><v>{serial}</v></c><c r="E4" s="2"><v>0.375</v></c><c r="F4" s="3"><v>90000</v></c></row></sheetData></worksheet>""");
                Entry("xl/worksheets/b.xml","""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="9"><c r="H9" t="inlineStr"><is><t>Rest after sightseeing</t></is></c><c r="I9"><f>1+1</f></c></row></sheetData></worksheet>""");
            }
            return stream.ToArray();
        }
        var source=ImportSource.FromFile("../trip.xlsx",Workbook());
        Check(source.Name=="trip.xlsx"&&source.Text.Contains("[C4] An paid hotel"),"Free layout and shared strings with coordinates");
        Check(source.Text.Contains("2027-01-01")&&source.Text.Contains("09:00:00"),"Excel custom date/time formats");
        Check(source.Text.Contains("SHEET: Notes")&&source.Text.Contains("[H9]")&&source.Text.Contains("no cached value"),"All sheets and missing formula values retained");
        var invalidEnvelope=new ImportItem {Type="expense",Title="Demo",PaidBy=new string('x',101)};
        Check(ImportEngine.Errors(invalidEnvelope,new Trip()).Count>0,"Oversized irrelevant/identity fields rejected before storing review");
        Check(source.Text.Contains("[F4] 90000 [number format: USD"),"Currency styles retained and never misread as dates");
        Refused(()=>ImportSource.FromFile("trip.xlsx",Workbook(true)));
        Refused(()=>ImportSource.FromFile("trip.xls",[1,2,3]));
        Refused(()=>ImportSource.FromFile("photo.png",Encoding.UTF8.GetBytes("not an image")));
        Refused(()=>ImportSource.FromFile("script.svg",Encoding.UTF8.GetBytes("<svg/>")));
        Refused(()=>ImportSource.FromFile("trip.csv",[255,255]));
        Refused(()=>ImportSource.FromFile("large.png",new byte[ImportSource.MaxFile+1]));
        Refused(()=>ImportSource.FromText(new string('a',20_001)));
        var img1=ImportSource.FromFile("day1.png",[137,80,78,71,13,10,26,10,1,2]);
        var img2=ImportSource.FromFile("day2.jpg",[255,216,255,224,3,4]);
        var pdf=ImportSource.FromFile("plan.pdf",Encoding.ASCII.GetBytes("%PDF-1.4\n%"));
        var multi=ImportSource.FromImages([img1,img2]);
        Check(multi.Documents?.Count==2&&multi.Name.StartsWith("2 ảnh:")&&multi.Hash!=ImportSource.FromImages([img2,img1]).Hash,"Multi-image batch retains order and hashes sequence");
        Refused(()=>ImportSource.FromImages([img1]));
        Refused(()=>ImportSource.FromImages([img1,img2,img1,img2,img1,img2]));
        Refused(()=>ImportSource.FromImages([img1,pdf]));
        var bigImg=ImportSource.FromFile("big.png",[137,80,78,71,13,10,26,10,..new byte[6*1024*1024]]);
        Refused(()=>ImportSource.FromImages([bigImg,bigImg,bigImg]));
        Check(ImportSource.FromText(" free text ").Hash==ImportSource.FromText("free text").Hash,"Natural input duplicate hash normalized");
        var t=new Trip {Id="trip",OwnerId="owner",Name="demo",Days=3,StartDate="2027-01-01",Budget=10000000,Travelers=[new(){Id="a",TripId="trip",Name="An"},new(){Id="b",TripId="trip",Name="Binh"}]};
        var expense=new ImportItem {Id="r1",Type="expense",Title="Hotel",Day=1,Amount=1200001,Currency="VND",Category="lodging",ParticipantIds=["a","b"],PaidBy="a",Selected=true,NeedsReview=false};
        Check(ImportEngine.Errors(expense,t).Count==0,"Valid paid item accepted");
        Check(ImportEngine.Shares(expense,t).Values.Sum()==1200001&&ImportEngine.Shares(expense,t)["a"]==600001,"Exact existing VND remainder split");
        expense.Currency="USD";Check(ImportEngine.Errors(expense,t).Count>0,"No automatic currency conversion");expense.Currency="VND";
        expense.Amount=1.5m;Check(ImportEngine.Errors(expense,t).Count>0,"Fractional VND rejected");expense.Amount=1200001;
        expense.PaidBy="foreign";Check(ImportEngine.Errors(expense,t).Count>0,"Foreign payer rejected");expense.PaidBy="a";
        expense.CustomShares=new(){{"a",100},{"b",200}};Check(ImportEngine.Errors(expense,t).Count>0,"Wrong shares rejected");expense.CustomShares=null;
        Check(ImportEngine.Errors(new(){Type="unknown",Title="An advanced 2 million"},t).Count>0,"Ambiguous advances not posted");
        var activity=new ImportItem {Id="r2",Type="activity",Title="Dalat station",Day=1,Time="09:00",EndTime="10:00",Category="activities",ParticipantIds=["a","b"],Selected=true};
        Check(ImportEngine.Errors(activity,t).Count==0,"No expense estimate fabricated for itinerary without price");
        var settlement=new ImportItem{Id="r3",Type="settlement",Title="Repayment",Amount=100000,Currency="VND",FromId="b",ToId="a",Selected=true};
        var extraction=new ImportExtraction {Items=[expense,activity,new(){Type="unknown",Title="Illegible",NeedsReview=true}],Warnings=["Demo not verified"]};
        var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["Ai:ApiKey"]="test-only-not-a-real-secret"}).Build();
        var handler=new ExtractHandler(JsonSerializer.Serialize(extraction,ImportEngine.Json));
        var parsed=await ImportEngine.Extract(new Planner(new Factory(handler),config),t,new("photo.png","hash","Demo image",[137,80,78,71],"image/png"),default);
        Check(parsed.Items[0].Selected&&parsed.Items[0].Id=="r1"&&!parsed.Items[2].Selected,"Server row IDs and conservative uncertain selection");
        Check(handler.Body.Contains("inlineData")&&handler.Body.Contains("image/png")&&!handler.Body.Contains("test-only-not-a-real-secret"),"Inline image sent without credential in payload");
        var multiParsed=await ImportEngine.Extract(new Planner(new Factory(handler),config),t,multi,default);
        using var multiReq=JsonDocument.Parse(handler.Body);
        var multiParts=multiReq.RootElement.GetProperty("contents")[0].GetProperty("parts").EnumerateArray().ToArray();
        Check(multiParsed.Items.Count==3&&multiParts.Length==5&&multiParts[1].GetProperty("text").GetString()=="Ảnh 1: day1.png"&&multiParts[2].GetProperty("inlineData").GetProperty("mimeType").GetString()=="image/png"&&multiParts[3].GetProperty("text").GetString()=="Ảnh 2: day2.jpg"&&multiParts[4].GetProperty("inlineData").GetProperty("mimeType").GetString()=="image/jpeg"&&!handler.Body.Contains("test-only-not-a-real-secret"),"Multi-image inline payloads sent in order without credentials");
        var badHandler=new ExtractHandler("{bad JSON");bool bad=false;
        try{await ImportEngine.Extract(new Planner(new Factory(badHandler),config),t,ImportSource.FromText("demo"),default);}catch(InvalidOperationException){bad=true;}
        Check(bad,"Malformed AI output does not become business data");
        using(var duplicateView=JsonDocument.Parse(JsonSerializer.Serialize(ImportEngine.View(new ImportDraft {Json=JsonSerializer.Serialize(new ImportExtraction{Items=[expense,expense]},ImportEngine.Json)},t),ImportEngine.Json)))
            Check(duplicateView.RootElement.GetProperty("items")[1].GetProperty("possibleDuplicate").GetBoolean(),"Repeated rows inside one source are flagged before confirmation");
        await using var db=new AppDb(new DbContextOptionsBuilder<AppDb>().UseSqlite("Data Source=:memory:;Foreign Keys=True").Options);
        await db.Database.OpenConnectionAsync();await db.Database.MigrateAsync();db.Trips.Add(t);await db.SaveChangesAsync();
        using(var tx=await BudgetEndpoints.Write(db))
        {
            ImportEngine.Apply(db,t,[expense,activity,new(){Id="r4",Type="costPlan",Title="Future meal",Day=2,Amount=200000,Currency="VND",Category="food",ParticipantIds=["a","b"]},settlement],"owner","draft");
            await db.SaveChangesAsync();await tx.CommitAsync();
        }
        Check(t.Expenses.Count==1&&t.Settlements.Count==1&&t.CostPlans.Count==1,"Expenses fix up before settlement validation");
        Check(t.Expenses.Sum(e=>e.Amount)==1200001&&Money.Balances(t).Single(b=>b.Id=="a").Net==500000,"Repayment never increases spending");
        Check(!t.Activities.Single().Locked&&t.Activities.Single().Status=="planned"&&t.Activities.Single().Source=="import-gemini","Imported activities cannot claim confirmed booking/lock");
        var hash=ImportEngine.Fingerprint(t);t.Settlements.Add(new(){Id="changed"});Check(hash!=ImportEngine.Fingerprint(t),"Settlement changes invalidate import review");
        Console.WriteLine($"PASS: {n} freeform Excel/image parsing, mock AI, validation and ledger import assertions.");
    }
    private sealed class Factory(ExtractHandler handler):IHttpClientFactory{public HttpClient CreateClient(string name)=>new(handler,false);}
    private sealed class ExtractHandler(string text):HttpMessageHandler
    {
        public string Body="";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct)
        {Body=await request.Content!.ReadAsStringAsync(ct);return new(HttpStatusCode.OK){Content=new StringContent(JsonSerializer.Serialize(new{candidates=new[]{new{content=new{parts=new[]{new{text}}}}}}))};}
    }
}
