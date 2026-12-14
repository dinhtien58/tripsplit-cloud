import { test, expect } from "@playwright/test";

test("family budget: planned -> deposit -> paid, responsive and persisted", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Bắt đầu chuyến đi ↗", exact: true })
    .click();
  let form = page.getByRole("dialog");
  await form.getByLabel("Tên hiển thị", { exact: true }).fill("Gia đình UAT");
  await form
    .getByLabel("Email", { exact: true })
    .fill(`budget-${info.project.name}-${crypto.randomUUID()}@example.test`);
  await form
    .getByLabel("Mật khẩu", { exact: true })
    .fill("local-browser-test-2027");
  await form
    .getByRole("button", { name: "Tạo tài khoản", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Chuyến đi của chúng mình" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "+ Tạo chuyến đi", exact: true })
    .first()
    .click();
  form = page.getByRole("dialog");
  await form
    .getByLabel("Tên chuyến đi", { exact: true })
    .fill("Đà Lạt gia đình — dữ liệu demo");
  await form.getByLabel("Điểm đến", { exact: true }).fill("Đà Lạt");
  await form.getByLabel("Ngày khởi hành", { exact: true }).fill("2027-01-01");
  await form.getByLabel("Số ngày", { exact: true }).fill("3");
  await form
    .getByLabel("Ngân sách toàn nhóm (VND)", { exact: true })
    .fill("1000000");
  await form
    .getByRole("button", { name: "Tạo chuyến đi", exact: true })
    .click();
  for (const [name, age] of [
    ["Con", 25],
    ["Bố", 60],
    ["Mẹ", 58],
  ]) {
    await page
      .getByRole("button", { name: "+ Thêm người đi", exact: true })
      .click();
    form = page.getByRole("dialog");
    await form.getByLabel("Tên người đi", { exact: true }).fill(name);
    await form.getByLabel("Tuổi", { exact: true }).fill(String(age));
    await form
      .getByRole("combobox", { name: "Nhịp độ", exact: true })
      .selectOption("relaxed");
    await form
      .getByLabel("Đi bộ tối đa mỗi lượt (phút)", { exact: true })
      .fill("15");
    await form
      .getByRole("button", { name: "Lưu thông tin", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("link", { name: "Ngân sách", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ngân sách có kế hoạch" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Phân bổ ngân sách", exact: true })
    .click();
  form = page.getByRole("dialog");
  await form.getByLabel("Tổng ngân sách (VND)", { exact: true }).fill("12345");
  await expect(
    form.getByRole("button", { name: "Hủy", exact: true }),
  ).toHaveAttribute("type", "button");
  await form.getByRole("button", { name: "Hủy", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page
      .locator(".stat")
      .filter({ has: page.getByText("Tổng ngân sách", { exact: true }) })
      .locator("strong"),
  ).toHaveText("1.000.000 đ");
  await page
    .getByRole("button", { name: "Phân bổ ngân sách", exact: true })
    .click();
  form = page.getByRole("dialog");
  await form
    .getByRole("group", { name: "Theo danh mục", exact: true })
    .getByLabel("Khách sạn (VND)", { exact: true })
    .fill("600000");
  await form.getByRole("button", { name: "Lưu phân bổ", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page
    .getByRole("button", { name: "+ Khoản dự kiến", exact: true })
    .click();
  form = page.getByRole("dialog");
  await form
    .getByLabel("Tên khoản dự kiến", { exact: true })
    .fill("Le Cherie — dự kiến demo");
  await form
    .getByLabel("Số tiền dự kiến (VND)", { exact: true })
    .fill("300000");
  await form
    .getByRole("combobox", { name: "Danh mục", exact: true })
    .selectOption("lodging");
  await form
    .getByRole("button", { name: "Lưu khoản dự kiến", exact: true })
    .click();
  await expect(
    page.getByText("Chưa thanh toán", { exact: true }),
  ).toBeVisible();
  const actual = () =>
    page
      .locator(".stat")
      .filter({ has: page.getByText("Đã chi thực tế", { exact: true }) })
      .locator("strong");
  await expect(actual()).toHaveText("0 đ");
  await page
    .getByRole("button", { name: "Ghi thanh toán", exact: true })
    .click();
  form = page.getByRole("dialog");
  await form
    .getByLabel("Số tiền thực tế (VND)", { exact: true })
    .fill("100000");
  await form
    .getByRole("button", { name: "Lưu khoản chi", exact: true })
    .click();
  await expect(page.getByText("Đã đặt cọc", { exact: true })).toBeVisible();
  await expect(actual()).toHaveText("100.000 đ");
  await page.reload();
  await expect(page.getByText("Đã đặt cọc", { exact: true })).toBeVisible();
  await expect(page.getByRole('link',{name:'Ngân sách',exact:true})).toBeInViewport();
  await page
    .getByRole("button", { name: "Ghi thanh toán", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Lưu khoản chi", exact: true })
    .click();
  await expect(page.getByText("Đã thanh toán", { exact: true })).toBeVisible();
  await expect(actual()).toHaveText("300.000 đ");
  await page.getByRole("button", { name: "Theo người", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "100.000 đ", exact: true }).first(),
  ).toBeVisible();
  await expect(page.locator("body")).not.toHaveText(/undefined|NaN/);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, "No page-level horizontal overflow").toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: info.outputPath("budget.png"),
    fullPage: true,
  });
});
