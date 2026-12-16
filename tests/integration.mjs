import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import { budgetScenarios } from './budget-scenarios.mjs';
import { itineraryScenarios } from './itinerary-scenarios.mjs';
import { importScenarios } from './import-scenarios.mjs';
import { travelScenarios } from './travel-scenarios.mjs';
import { planScenarios } from './plan-scenarios.mjs';
const root = resolve(import.meta.dirname, ".."),
  data = mkdtempSync(join(tmpdir(), "tripsplit-test-"));
const base = "http://127.0.0.1:5197";
const executable = process.env.DOTNET_EXE || "dotnet";
const dll = process.env.TRIPSPLIT_WEB_DLL || resolve(
  root,
  "src/TripSplit.Web/bin/Debug/net10.0/TripSplit.Web.dll",
);
let child,
  output = "",
  checks = 0;
function launch() {
  child = spawn(executable, [dll, "--urls", base], {
    cwd: resolve(root, "src/TripSplit.Web"),
    env: {
      ...process.env,
      DataDirectory: data,
      ASPNETCORE_ENVIRONMENT: "Development",
      Ai__ApiKey: "",
      GoogleMaps__EnablePaidApi: "false",
      GoogleMaps__ServerApiKey: "maps-fixture-not-a-real-key",
      GoogleMaps__BrowserApiKey: "browser-fixture-not-a-real-key",
      Mqtt__Enabled: "false",
      Logging__LogLevel__Default: "Warning",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
}
async function ready() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(base + "/health");
      if (r.ok) return;
    } catch {}
    if (child.exitCode !== null) throw new Error(output);
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Server did not start: " + output);
}
async function stop() {
  if (child.exitCode !== null) return;
  await new Promise((r) => {
    child.once("exit", r);
    child.kill();
  });
}
class Client {
  cookies = new Map();
  csrf = "";
  async request(path, method = "GET", body, expected = 200, csrf = true) {
    const res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Cookie: [...this.cookies].map(([k, v]) => k + "=" + v).join("; "),
        ...(method !== "GET" && csrf ? { "X-CSRF-TOKEN": this.csrf } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const first = c.split(";")[0],
        i = first.indexOf("=");
      this.cookies.set(first.slice(0, i), first.slice(i + 1));
    }
    const text = await res.text();
    assert.equal(res.status, expected, `${method} ${path}: ${text}`);
    checks++;
    return text ? JSON.parse(text) : null;
  }
  async session() {
    const s = await this.request("/api/session");
    this.csrf = s.csrfToken;
    return s;
  }
  async register(email) {
    await this.session();
    await this.request("/api/auth/register", "POST", {
      name: email.split("@")[0],
      email,
      password: "test-pass-2026-secure",
    });
    await this.session();
  }
}
try {
  launch();
  await ready();
  const a = new Client(),
    stranger = new Client(),
    guest = new Client();
  await a.register("owner@example.test");
  await stranger.register("stranger@example.test");
  await guest.register("guest@example.test");
  await a.request("/api/trips", "POST", { name: "X" }, 400, false);
  const trip = await a.request("/api/trips", "POST", {
    name: "Kiểm thử Đà Lạt",
    destination: "Đà Lạt",
    startDate: "2027-01-15",
    days: 3,
    budget: 8000000,
  });
  const p = "/api/trips/" + trip.id;
  await new Client().request(p, "GET", undefined, 401);
  await a.request("/api/not-a-real-route", "GET", undefined, 404);
  await a.request(
    "/api/trips",
    "POST",
    {
      name: "Bad budget",
      destination: "Test",
      startDate: "2027-01-15",
      days: 3,
      budget: -1,
    },
    400,
  );
  assert.equal((await stranger.request("/api/trips")).length, 0);
  checks++;
  await stranger.request(p, "GET", undefined, 404);
  const ids = [];
  for (const [name, age] of [
    ["An", 25],
    ["Bình", 60],
    ["Chi", 12],
  ])
    ids.push(
      (
        await a.request(p + "/travelers", "POST", {
          name,
          age,
          interests: "Thiên nhiên",
          pace: "relaxed",
          walkMinutes: 15,
          dietary: "",
          avoid: "",
        })
      ).id,
    );
  const t = await a.request(p);
  await guest.request("/api/trips/join", "POST", { code: t.inviteCode });
  await guest.request(p);
  await guest.request(p + "/travelers", "POST", { name: "Not allowed" }, 403);
  const act = await a.request(p + "/activities", "POST", {
    day: 1,
    time: "09:00",
    title: "Tham quan",
    location: "Cần xác minh",
    description: "",
    reason: "",
    estimatedCost: 100000,
    participantIds: ids,
  });
  await guest.request(p + "/activities/" + act.id + "/feedback", "POST", {
    vote: "change",
    comment: "Đi muộn hơn nhé",
  });
  await a.request(
    p + "/activities",
    "POST",
    {
      day: 1,
      time: "99:99",
      title: "Invalid time",
      location: null,
      description: null,
      reason: null,
      estimatedCost: 0,
      participantIds: ids,
    },
    400,
  );
  const nullable = await a.request(p + "/activities", "POST", {
    day: 1,
    time: "10:30",
    title: "Optional descriptions",
    location: null,
    description: null,
    reason: null,
    estimatedCost: 0,
    participantIds: ids,
  });
  await a.request(p + "/activities/" + nullable.id, "DELETE");
  const draft = await a.request(p + "/plan", "POST", {
    useAi: false,
    instructions: "Thư thả",
  });
  assert.equal((await a.request(p)).activities.length, 1);
  checks++;
  await a.request(p + "/plan/" + draft.id + "/apply", "POST", {revision:draft.revision,acknowledged:true,choices:[{itemId:draft.items[0].id,action:'add'}]});
  await a.request(p + "/plan/" + draft.id + "/apply", "POST", {}, 409);
  await a.request(p + "/plan", "POST", { useAi: true, instructions: "" }, 422);
  const ex = (
    amount,
    paidBy,
    participants,
    requestId = crypto.randomUUID(),
  ) => ({
    title: "Chi phí kiểm thử",
    amount,
    paidBy,
    participantIds: participants,
    customShares: null,
    activityId: null,
    requestId,
  });
  await a.request(p + "/expenses", "POST", ex(100, "not-a-member", ids), 400);
  await a.request(
    p + "/expenses",
    "POST",
    ex(100, ids[0], ["not-a-member"]),
    400,
  );
  await a.request(
    p + "/expenses",
    "POST",
    {
      ...ex(100, ids[0], ids),
      customShares: Object.fromEntries(ids.map((x) => [x, 10])),
    },
    400,
  );
  const odd = await a.request(p + "/expenses", "POST", ex(100000, ids[0], ids));
  let result = await a.request(p);
  assert.equal(
    result.expenses[0].shares.reduce((n, s) => n + s.amount, 0),
    100000,
  );
  checks++;
  await a.request(p + "/expenses/" + odd.id, "DELETE");
  const hotel = ex(900000, ids[0], ids);
  await a.request(p + "/expenses", "POST", hotel);
  await a.request(p + "/expenses", "POST", hotel);
  await a.request(p + "/expenses", "POST", ex(300000, ids[1], ids.slice(1)));
  await a.request(p + "/expenses", "POST", ex(150000, ids[2], ids));
  result = await a.request(p);
  assert.equal(result.expenses.length, 3);
  assert.equal(result.balances.find((x) => x.id === ids[0]).net, 550000);
  assert.equal(result.balances.find((x) => x.id === ids[1]).net, -200000);
  checks += 3;
  await a.request(p + "/travelers/" + ids[0], "DELETE", undefined, 409);
  await a.request(
    p + "/settlements",
    "POST",
    {
      fromId: ids[1],
      toId: ids[0],
      amount: 200001,
      requestId: crypto.randomUUID(),
    },
    400,
  );
  for (const s of result.transfers) {
    const payment = {
      fromId: s.fromId,
      toId: s.toId,
      amount: s.amount,
      requestId: crypto.randomUUID(),
    };
    await a.request(p + "/settlements", "POST", payment);
    await a.request(p + "/settlements", "POST", payment);
  }
  result = await a.request(p);
  assert.equal(result.transfers.length, 0);
  assert.ok(result.balances.every((x) => x.net === 0));
  checks += 2;
  await a.request(
    p + "/expenses/" + result.expenses[0].id,
    "DELETE",
    undefined,
    409,
  );
  const chat = await a.request(p + "/chat", "POST", {
    message: "Ai cần trả tiền?",
    useAi: false,
  });
  assert.equal(chat.source, "database");
  assert.equal(chat.readOnly, true);
  checks += 2;
  const budgetTrip=await budgetScenarios({owner:a,guest,stranger,base});
  const itineraryTrip=await itineraryScenarios({owner:a,guest,stranger});
  const importedTrip=await importScenarios({owner:a,guest,stranger,data,base});
  const travelTrip=await travelScenarios({owner:a,guest,stranger,base});
  const reviewOwner=new Client(),reviewGuest=new Client();
  await reviewOwner.register('review-owner@example.test');await reviewGuest.register('review-guest@example.test');
  await planScenarios({owner:reviewOwner,guest:reviewGuest,stranger,base});
  const mapsConfig=await a.request(p+'/maps/config');
  assert.equal(mapsConfig.mode,'urls');assert.equal(mapsConfig.browserConfigured,false);
  assert.equal(mapsConfig.serverConfigured,false);assert.equal(mapsConfig.browserApiKey,'');assert.equal(mapsConfig.serverApiKey,undefined);
  const headers=await fetch(base+'/health');
  assert.match(headers.headers.get('Content-Security-Policy'),/script-src 'self';/);
  assert.doesNotMatch(headers.headers.get('Content-Security-Policy'),/googleapis|unsafe-inline/);checks++;
  await stranger.request(p+'/maps/config','GET',undefined,404);
  await a.request(p+'/maps/search','POST',{query:'Đà Lạt'},503);
  // Restart with the same data directory; DB and encrypted login session must survive.
  await stop();
  launch();
  await ready();
  assert.equal((await a.request('/api/trips/'+travelTrip.id+'/checklist')).total,5);
  result = await a.request(p);
  assert.equal(result.expenses.length, 3);
  assert.equal(result.travelers.length, 3);
  assert.equal((await a.session()).user.email, "owner@example.test");
  checks += 3;
  const persistedBudget=await a.request('/api/trips/'+budgetTrip.id+'/budget');
  assert.equal(persistedBudget.actual,budgetTrip.actual);
  assert.equal(persistedBudget.version,2);
  checks+=2;
  assert.equal((await a.request('/api/trips/'+importedTrip.id)).expenses.length,1);
  assert.equal((await a.request('/api/trips/'+importedTrip.id+'/imports/'+importedTrip.draft)).applied,true);
  checks+=2;
  const persistedItinerary=await a.request('/api/trips/'+itineraryTrip.id);
  assert.equal(persistedItinerary.activities.find(a=>a.id===itineraryTrip.anchor).locked,true);
  assert.ok(persistedItinerary.activities.some(a=>a.status==='deferred'));
  checks+=2;
  await stranger.request(p, "GET", undefined, 404);
  const ownerTrips = await a.request("/api/trips");
  const guestTrips = await guest.request("/api/trips");
  assert.equal(ownerTrips.find((x) => x.id === trip.id)?.isOwner, true);
  assert.equal(guestTrips.find((x) => x.id === trip.id)?.isOwner, false);
  const editBody = { name: "Đà Lạt đã sửa", destination: "Lâm Đồng", startDate: "2027-02-01", days: 4, budget: 9500000 };
  await stranger.request(p, "PUT", editBody, 404);
  await guest.request(p, "PUT", editBody, 403);
  await a.request("/api/trips/" + budgetTrip.id, "PUT", { ...editBody, days: 1 }, 409);
  await a.request("/api/trips/" + budgetTrip.id, "PUT", { ...editBody, budget: 100 }, 400);
  const updatedTrip = await a.request(p, "PUT", editBody);
  assert.equal(updatedTrip.name, "Đà Lạt đã sửa");
  assert.equal(updatedTrip.days, 4);
  assert.equal((await a.request(p)).budget, 9500000);
  const walletDoc = await a.request(p + "/wallet", "POST", { title: "Vé giữ chỗ" });
  const walletForm = new FormData();
  walletForm.append("file", new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cFcsAAAAASUVORK5CYII=", "base64")], { type: "image/png" }), "ticket.png");
  const walletUpload = await fetch(base + p + `/wallet/${walletDoc.id}/file?version=1`, { method: "POST", headers: { Cookie: [...a.cookies].map(([k, v]) => k + "=" + v).join("; "), "X-CSRF-TOKEN": a.csrf }, body: walletForm });
  assert.equal(walletUpload.status, 200);
  await stranger.request(p, "DELETE", undefined, 404);
  await guest.request(p, "DELETE", undefined, 403);
  await a.request(p, "DELETE");
  await a.request(p, "GET", undefined, 404);
  assert.ok(!(await a.request("/api/trips")).some((x) => x.id === trip.id));
  checks += 11;
  console.log(
    `PASS: ${checks} API/security/persistence checks. DB survives restart; session survives restart; cross-trip access denied.`,
  );
} catch (e) {
  console.error(e);
  console.error(output.slice(-8000));
  process.exitCode = 1;
} finally {
  await stop();
  rmSync(data, { recursive: true, force: true });
}
