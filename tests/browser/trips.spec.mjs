import { test, expect } from "@playwright/test";

test("trips dashboard supports owner edit and delete while hiding them from collaborators", async ({ page, browser }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let s = await (await page.request.get("/api/session")).json();
  async function request(path, method = "GET", data) {
    const r = await page.request.fetch("/api" + path, { method, data, headers: { "X-CSRF-TOKEN": s.csrfToken } });
    expect(r.ok(), await r.text()).toBeTruthy();
    return r.json();
  }
  await request("/auth/register", "POST", { email: `trips-owner-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), name: "Chủ nhóm" });
  s = await request("/session");
  const created = await request("/trips", "POST", { name: "Chuyến đi ban đầu", destination: "Đà Lạt", startDate: "2027-01-10", days: 3, budget: 6000000 });
  const trip = await request("/trips/" + created.id);
  const guestCtx = await browser.newContext();
  const guestPage = await guestCtx.newPage();
  try {
    let gs = await (await guestPage.request.get("/api/session")).json();
    const gReq = async (path, method = "GET", data) => {
      const r = await guestPage.request.fetch("/api" + path, { method, data, headers: { "X-CSRF-TOKEN": gs.csrfToken } });
      expect(r.ok(), await r.text()).toBeTruthy();
      return r.json();
    };
    await gReq("/auth/register", "POST", { email: `trips-guest-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), name: "Thành viên" });
    gs = await gReq("/session");
    await gReq("/trips/join", "POST", { code: trip.inviteCode });
    await guestPage.goto("/");
    await expect(guestPage.getByRole("heading", { name: "Chuyến đi ban đầu" })).toBeVisible();
    await expect(guestPage.getByRole("button", { name: "Sửa", exact: true })).toHaveCount(0);
    await expect(guestPage.getByRole("button", { name: "Xóa", exact: true })).toHaveCount(0);
    await guestPage.getByRole("button", { name: "Xóa khỏi danh sách", exact: true }).click();
    const guestDialog = guestPage.getByRole("dialog");
    await guestDialog.getByRole("button", { name: "Xóa khỏi danh sách", exact: true }).click();
    await expect(guestPage.getByRole("heading", { name: "Chuyến đi ban đầu" })).toHaveCount(0);
    await guestPage.reload();
    await expect(guestPage.getByRole("heading", { name: "Chuyến đi ban đầu" })).toHaveCount(0);
  } finally {
    await guestCtx.close();
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Chuyến đi ban đầu" })).toBeVisible();
  await page.getByRole("button", { name: "Sửa", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên chuyến đi", { exact: true }).fill("Chuyến đi đã sửa");
  await dialog.getByLabel("Ngân sách toàn nhóm (VND)", { exact: true }).fill("9000000");
  await dialog.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chuyến đi đã sửa" })).toBeVisible();
  await expect(page.getByText("9.000.000 đ")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Chuyến đi đã sửa" })).toBeVisible();
  await page.getByRole("button", { name: "Xóa", exact: true }).click();
  await dialog.getByRole("button", { name: "Xóa chuyến đi", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chuyến đi của chúng mình" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Chuyến đi đã sửa" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Chuyến đi đã sửa" })).toHaveCount(0);
  expect(errors).toEqual([]);
});
