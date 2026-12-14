import assert from "node:assert/strict";

export async function budgetScenarios({ owner, guest, stranger, base }) {
  let n = 0;
  const check = (condition, message) => {
    assert.ok(condition, message);
    n++;
  };
  const trip = await owner.request("/api/trips", "POST", {
    name: "Budget UAT (isolated)",
    destination: "Đà Lạt — demo",
    startDate: "2027-01-01",
    days: 3,
    budget: 1000000,
  });
  const p = "/api/trips/" + trip.id;
  await stranger.request(p + "/budget", "GET", undefined, 404);
  const people = [];
  for (const name of ["Young adult", "Parent"])
    people.push(
      (
        await owner.request(p + "/travelers", "POST", {
          name,
          age: 40,
          interests: "Rest",
          pace: "relaxed",
          walkMinutes: 15,
          dietary: "",
          avoid: "",
        })
      ).id,
    );
  const details = await owner.request(p);
  await guest.request("/api/trips/join", "POST", { code: details.inviteCode });
  const allocation = {
    total: 1000000,
    version: 0,
    allocations: [
      { dimension: "category", key: "lodging", amount: 700000 },
      { dimension: "category", key: "food", amount: 300000 },
      ...people.map((key) => ({ dimension: "member", key, amount: 500000 })),
      { dimension: "day", key: "1", amount: 600000 },
      { dimension: "day", key: "2", amount: 200000 },
      { dimension: "day", key: "3", amount: 200000 },
    ],
  };
  await guest.request(p + "/budget", "PUT", allocation, 403);
  await owner.request(
    p + "/budget",
    "PUT",
    {
      ...allocation,
      allocations: [{ dimension: "member", key: "foreign", amount: 10 }],
    },
    400,
  );
  await owner.request(
    p + "/budget",
    "PUT",
    {
      ...allocation,
      allocations: [{ dimension: "day", key: "4", amount: 10 }],
    },
    400,
  );
  await owner.request(
    p + "/budget",
    "PUT",
    {
      ...allocation,
      allocations: [
        { dimension: "category", key: "lodging", amount: 1000000 },
        { dimension: "category", key: "food", amount: 1 },
      ],
    },
    400,
  );
  await owner.request(p + "/budget", "PUT", allocation);
  await owner.request(p + "/budget", "PUT", allocation, 409);
  const act = await owner.request(p + "/activities", "POST", {
    day: 1,
    time: "12:00",
    title: "Hotel estimate",
    location: "Demo only",
    description: "",
    reason: "",
    estimatedCost: 600000,
    participantIds: people,
    category: "lodging",
  });
  const cost = {
    title: "Hotel booking — unverified demo",
    amount: 600000,
    day: 1,
    category: "lodging",
    scope: "shared",
    participantIds: people,
    activityId: act.id,
    notes: "No reservation has actually been made",
    requestId: crypto.randomUUID(),
    version: 1,
  };
  await owner.request(
    p + "/cost-plans",
    "POST",
    { ...cost, category: "invalid" },
    400,
  );
  await owner.request(
    p + "/cost-plans",
    "POST",
    { ...cost, scope: "personal" },
    400,
  );
  const plan = await owner.request(p + "/cost-plans", "POST", cost);
  const again = await owner.request(p + "/cost-plans", "POST", cost);
  check(again.id === plan.id, "Plan create is idempotent");
  let report = await owner.request(p + "/budget");
  check(
    report.planned === 600000 &&
      report.actual === 0 &&
      report.outstanding === 600000,
    "Planned never creates spending or doubles activity",
  );
  check(report.commitments[0].paymentStatus === "unpaid", "Unpaid status");
  const pay = {
    title: "Hotel deposit",
    amount: 200000,
    paidBy: people[0],
    participantIds: people,
    customShares: null,
    activityId: act.id,
    costPlanId: plan.id,
    category: "lodging",
    day: 1,
    scope: "shared",
    requestId: crypto.randomUUID(),
  };
  await stranger.request(p + "/expenses", "POST", pay, 404);
  await owner.request(
    p + "/expenses",
    "POST",
    { ...pay, costPlanId: "foreign-plan" },
    400,
  );
  await owner.request(
    p + "/expenses",
    "POST",
    { ...pay, category: "food" },
    400,
  );
  await owner.request(p + "/expenses", "POST", pay);
  await owner.request(p + "/expenses", "POST", pay);
  report = await owner.request(p + "/budget");
  check(
    report.actual === 200000 &&
      report.outstanding === 400000 &&
      report.commitments[0].paymentStatus === "deposit",
    "Deposit counted exactly once",
  );
  await owner.request(
    p + "/cost-plans/" + plan.id,
    "PUT",
    { ...cost, day: 2 },
    409,
  );
  await owner.request(p + "/cost-plans/" + plan.id, "PUT", {
    ...cost,
    amount: 650000,
  });
  await owner.request(
    p + "/cost-plans/" + plan.id,
    "PUT",
    { ...cost, amount: 660000 },
    409,
  );
  await owner.request(p + "/cost-plans/" + plan.id, "DELETE", undefined, 409);
  await owner.request(p + "/activities/" + act.id, "DELETE", undefined, 409);
  await owner.request(p + "/expenses", "POST", {
    ...pay,
    title: "Hotel remaining",
    amount: 450000,
    requestId: crypto.randomUUID(),
  });
  report = await owner.request(p + "/budget");
  check(
    report.commitments[0].paymentStatus === "paid" && report.outstanding === 0,
    "Fully paid commitment",
  );
  await owner.request(p + "/expenses", "POST", {
    title: "Personal meal",
    amount: 150000,
    paidBy: people[1],
    participantIds: [people[1]],
    category: "food",
    day: 2,
    scope: "personal",
    requestId: crypto.randomUUID(),
  });
  report = await owner.request(p + "/budget");
  check(
    report.actual === 800000 &&
      report.sharedActual === 650000 &&
      report.personalActual === 150000,
    "Shared and personal totals",
  );
  check(
    report.alerts.some((a) => a.code === "budget_80" && a.referenceId === null),
    "80 percent warning",
  );
  check(
    report.members.reduce((s, m) => s + m.actual, 0) === report.actual,
    "Per member includes shares, not just who paid",
  );
  await owner.request(p + "/expenses", "POST", {
    title: "Shared meal",
    amount: 200000,
    paidBy: people[0],
    participantIds: people,
    category: "food",
    day: 2,
    scope: "shared",
    requestId: crypto.randomUUID(),
  });
  report = await owner.request(p + "/budget");
  check(
    report.alerts.some(
      (a) => a.code === "budget_exhausted" && a.referenceId === null,
    ),
    "100 percent warning",
  );
  await owner.request(p + "/expenses", "POST", {
    title: "One VND over",
    amount: 1,
    paidBy: people[0],
    participantIds: people,
    category: "other",
    day: 3,
    scope: "shared",
    requestId: crypto.randomUUID(),
  });
  report = await owner.request(p + "/budget");
  check(
    report.remaining === -1 &&
      report.alerts.some(
        (a) => a.code === "over_budget" && a.referenceId === null,
      ),
    "Overrun warning",
  );
  check(
    report.categories.reduce((s, c) => s + c.actual, 0) === report.actual &&
      report.days.reduce((s, d) => s + d.actual, 0) === report.actual,
    "Dimension totals conserve money",
  );
  const original = await owner.request(p);
  check(
    original.balances.reduce((s, b) => s + b.net, 0) === 0,
    "Budget leaves ledger balanced",
  );
  // Concurrent configuration updates must not silently overwrite each other.
  const raw = () =>
    fetch(base + p + "/budget", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Cookie: [...owner.cookies].map(([k, v]) => k + "=" + v).join("; "),
        "X-CSRF-TOKEN": owner.csrf,
      },
      body: JSON.stringify({ ...allocation, version: 1 }),
    }).then((r) => r.status);
  const statuses = (await Promise.all([raw(), raw()])).sort();
  check(
    statuses[0] === 200 && statuses[1] === 409,
    "One concurrent edit wins, one conflicts",
  );
  report = await owner.request(p + "/budget");
  check(report.version === 2, "Exactly one budget revision committed");
  // Two simultaneous payments of the same amount cannot create two expense rows.
  const duplicatePay = { ...pay, amount: 10, requestId: crypto.randomUUID() };
  const created = await Promise.all([
    owner.request(p + "/expenses", "POST", duplicatePay),
    owner.request(p + "/expenses", "POST", duplicatePay),
  ]);
  check(created[0].id === created[1].id, "Concurrent expense retry idempotent");
  check(
    (await owner.request(p + "/budget")).actual === 1000011,
    "Concurrent payment only counted once",
  );
  console.log(
    `PASS: ${n} Smart Budget scenario assertions plus HTTP status/permission checks.`,
  );
  return { id: trip.id, actual: 1000011 };
}
