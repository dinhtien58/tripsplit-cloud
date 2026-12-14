"use strict";
const BudgetUI = {
  report: null,
  dimension: "category",
  categories: {
    transport: "Di chuyển",
    lodging: "Khách sạn",
    food: "Ăn uống",
    activities: "Tham quan",
    shopping: "Mua sắm",
    other: "Phát sinh",
  },
  statuses: {
    unpaid: "Chưa thanh toán",
    deposit: "Đã đặt cọc",
    paid: "Đã thanh toán",
    overpaid: "Đã trả vượt dự kiến",
  },
  selectCategory(value = "other") {
    return `<label>Danh mục<select name="category">${Object.entries(
      this.categories,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${k === value ? "selected" : ""}>${v}</option>`,
      )
      .join("")}</select></label>`;
  },
  metaForm(day = 1, category = "other", scope = "shared") {
    return `<div class="form-row">${field("Ngày thứ", "day", day, "number", `required min="1" max="${S.trip.days}" step="1"`)}${this.selectCategory(category)}</div><label>Loại chi<select name="scope"><option value="shared" ${scope === "shared" ? "selected" : ""}>Khoản chung</option><option value="personal" ${scope === "personal" ? "selected" : ""}>Khoản cá nhân — chọn đúng một người chịu</option></select></label>`;
  },
  async render() {
    const id = S.trip.id,
      root = $("#trip-content");
    root.innerHTML =
      '<div class="loading" role="status">Đang tính ngân sách…</div>';
    try {
      const report = await api(`/trips/${id}/budget`);
      if (S.trip?.id !== id || S.tab !== "budget") return;
      this.report = report;
      this.draw();
    } catch (error) {
      if (S.trip?.id !== id || S.tab !== "budget") return;
      root.innerHTML = `<div class="empty"><h2>Chưa tải được ngân sách</h2><p>${esc(error.message)}</p>${button("Thử lại", "budget-refresh")}</div>`;
    }
  },
  draw() {
    const r = this.report,
      t = S.trip;
    const stats = [
      ["Tổng ngân sách", r.total],
      ["Dự kiến", r.planned],
      ["Đã chi thực tế", r.actual],
      [
        r.remaining < 0 ? "Vượt ngân sách" : "Ngân sách còn lại",
        Math.abs(r.remaining),
      ],
      ["Chưa thanh toán theo dự kiến", r.outstanding],
      ["Ước tính cuối chuyến", r.forecast],
      ["Bình quân mỗi người", r.averagePerPerson],
      ["Bình quân mỗi ngày", r.averagePerDay],
    ];
    $("#trip-content").innerHTML =
      `<div class="section-head"><div><h2>Ngân sách có kế hoạch</h2><p class="muted small">Dự kiến, tiền đã trả và quyết toán là ba dữ liệu riêng biệt.</p></div><div class="actions">${t.isOwner ? button("Phân bổ ngân sách", "budget-edit", "secondary") : ""}${button("+ Khoản dự kiến", "cost-plan")}</div></div><div class="stats">${stats.map(([l, n], i) => `<div class="stat ${i === 3 ? "green" : ""}"><span class="label">${l}</span><strong>${money(n)}</strong></div>`).join("")}</div><div class="two-col"><div class="card"><h3>Đã sử dụng ${r.usagePercent}% ngân sách</h3><progress class="budget-progress" max="100" value="${Math.min(100, r.usagePercent)}" aria-label="Tỷ lệ sử dụng ngân sách">${r.usagePercent}%</progress><p class="small muted">Chi chung: <strong>${money(r.sharedActual)}</strong> · Chi cá nhân: <strong>${money(r.personalActual)}</strong></p><div class="budget-bars">${r.categories.map((c) => `<div><div class="section-head"><strong class="small">${c.label}</strong><span class="small">${money(c.actual)} / dự kiến ${money(c.planned)}</span></div><label class="sr-only" for="meter-${c.key}">${c.label}: thực tế so với dự kiến</label><meter id="meter-${c.key}" min="0" max="${Math.max(c.planned, c.actual, 1)}" value="${c.actual}">${money(c.actual)}</meter></div>`).join("")}</div></div><div class="card"><h3>Cảnh báo & gợi ý</h3>${r.alerts.length ? r.alerts.map((a) => `<div class="notice ${a.severity === "danger" ? "danger" : "warning"}">${esc(a.message)}</div>`).join("") : '<p class="positive">Chưa có cảnh báo theo các quy tắc hiện tại.</p>'}${r.savings.map((s) => `<p class="small">↗ ${esc(s)}</p>`).join("")}<details><summary class="small">Cách tính ước tính cuối chuyến</summary><p class="small muted">Lấy giá trị lớn nhất của tổng dự kiến, thực chi cộng dự kiến chưa trả, và mức chi bình quân các ngày đã có chi nhân số ngày chuyến đi. Giả định các ngày chi tương tự nhau, không phải dự báo AI.</p></details><p class="hint">Khoản bất thường: lớn hơn 3 lần trung vị ít nhất 3 khoản khác cùng danh mục/loại chi, đồng thời trên 100.000đ.</p></div></div><div class="card spacer"><div class="section-head"><h3>Phân bổ và theo dõi</h3><div class="actions">${[
        ["category", "Danh mục"],
        ["day", "Theo ngày"],
        ["member", "Theo người"],
      ]
        .map(([k, l]) =>
          button(
            l,
            "budget-dimension",
            this.dimension === k ? "soft small" : "secondary small",
            `data-dimension="${k}"`,
          ),
        )
        .join(
          "",
        )}</div></div>${this.table(r[this.dimension === "category" ? "categories" : this.dimension === "day" ? "days" : "members"])}<p class="hint">Chưa đặt giới hạn hiển thị “—”. Giá trị 0 là giới hạn bằng 0. Chi phí dự kiến theo người được chia đều để lập kế hoạch; sổ thực chi dùng phần chia đã xác nhận.</p></div><div class="section-head spacer"><h2>Khoản dự kiến & thanh toán</h2><span class="tag">${r.commitments.length} khoản</span></div>${r.commitments.length ? `<div class="cards">${r.commitments.map((c) => `<article class="card"><span class="tag ${c.paymentStatus === "unpaid" ? "orange" : ""}">${this.statuses[c.paymentStatus]}</span><h3 class="spacer">${esc(c.title)}</h3><p class="small muted">Ngày ${c.day} · ${this.categories[c.category]} · ${c.scope === "personal" ? "Cá nhân" : "Khoản chung"}</p><p>Dự kiến <strong>${money(c.amount)}</strong><br>Đã trả <strong>${money(c.paid)}</strong><br>Còn dự kiến <strong>${money(c.remaining)}</strong></p><p class="small muted">${c.participantIds.map(who).map(esc).join(", ")}</p><p class="small">${esc(c.notes)}</p><div class="actions">${button("Ghi thanh toán", "cost-pay", "small", `data-id="${c.id}"`)}${t.isOwner || c.createdBy === S.session.user.id ? button("Sửa", "cost-plan", "secondary small", `data-id="${c.id}"`) + button("Xóa", "cost-delete", "danger small", `data-id="${c.id}"`) : ""}</div></article>`).join("")}</div>` : '<div class="empty"><h3>Chưa có khoản dự kiến riêng</h3><p>Thêm vé, khách sạn hoặc bữa ăn dự kiến. Chỉ khi ghi thanh toán, số tiền mới vào sổ chi và chia tiền.</p></div>'}`;
  },
  table(rows) {
    return `<div class="table-wrap"><table><thead><tr><th>PHÂN BỔ</th><th>GIỚI HẠN</th><th>DỰ KIẾN</th><th>ĐÃ CHI</th><th>CHƯA TRẢ DỰ KIẾN</th><th>SỬ DỤNG</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="number">${r.limit === null ? "—" : money(r.limit)}</td><td class="number">${money(r.planned)}</td><td class="number">${money(r.actual)}</td><td class="number">${money(r.outstanding)}</td><td>${r.usagePercent === null ? "—" : r.usagePercent + "%"}</td></tr>`).join("")}</tbody></table></div>`;
  },
  edit() {
    const r = this.report;
    openModal(
      "Tổng và phân bổ ngân sách",
      `<form>${field("Tổng ngân sách (VND)", "total", r.total, "number", 'required min="1" max="1000000000000" step="1"')}<p class="hint">Mỗi nhóm phân bổ (ngày/người/danh mục) có tổng không vượt ngân sách chung. Để trống nếu chưa đặt giới hạn.</p>${[
        ["days", "Theo ngày", "day"],
        ["members", "Theo người", "member"],
        ["categories", "Theo danh mục", "category"],
      ]
        .map(
          ([prop, label, dimension]) =>
            `<fieldset><legend>${label}</legend><div class="form-row">${r[prop].map((row) => field(esc(row.label) + " (VND)", dimension + ":" + row.key, row.limit ?? "", "number", 'min="0" max="1000000000000" step="1"')).join("")}</div></fieldset>`,
        )
        .join("")}${end("Lưu phân bổ")}`,
      async (f) => {
        const allocations = [...f.entries()]
          .filter(([key, value]) => key.includes(":") && value !== "")
          .map(([key, value]) => {
            const [dimension, k] = key.split(":");
            return { dimension, key: k, amount: Number(value) };
          });
        await api(`/trips/${S.trip.id}/budget`, "PUT", {
          total: Number(f.get("total")),
          version: r.version,
          allocations,
        });
        modal.close();
        await refresh();
        toast("Đã lưu ngân sách.");
      },
      true,
    );
  },
  editPlan(id) {
    if (!S.trip.travelers.length)
      return toast("Thêm hồ sơ người đi trước nhé.");
    const c = this.report.commitments.find((c) => c.id === id) || {
      title: "",
      amount: "",
      day: 1,
      category: "other",
      scope: "shared",
      participantIds: S.trip.travelers.map((x) => x.id),
      activityId: null,
      notes: "",
      version: 1,
    };
    const token = requestId();
    openModal(
      id ? "Sửa khoản dự kiến" : "Thêm khoản dự kiến",
      `<form>${field("Tên khoản dự kiến", "title", c.title, "text", 'required maxlength="200"')}${field("Số tiền dự kiến (VND)", "amount", c.amount, "number", 'required min="1" max="1000000000000" step="1"')}${this.metaForm(c.day, c.category, c.scope)}<label>Liên kết hoạt động<select name="activityId"><option value="">Không liên kết</option>${S.trip.activities.map((a) => `<option value="${a.id}" ${a.id === c.activityId ? "selected" : ""}>Ngày ${a.day}: ${esc(a.title)}</option>`).join("")}</select></label>${checks(c.participantIds)}${area("Ghi chú / điều kiện thanh toán", "notes", c.notes, 'maxlength="1000"')}<p class="hint">Nếu liên kết hoạt động, số dự kiến này thay thế ước tính của hoạt động trong dashboard để tránh cộng trùng. Khoản này chưa vào sổ chia tiền.</p>${c.paid > 0 ? '<div class="notice warning">Đã có thanh toán: chỉ sửa tên, số dự kiến và ghi chú.</div>' : ""}${end("Lưu khoản dự kiến")}`,
      async (f) => {
        await api(
          `/trips/${S.trip.id}/cost-plans${id ? "/" + id : ""}`,
          id ? "PUT" : "POST",
          {
            ...Object.fromEntries(f),
            amount: Number(f.get("amount")),
            day: Number(f.get("day")),
            participantIds: f.getAll("participants"),
            activityId: f.get("activityId") || null,
            requestId: token,
            version: c.version,
          },
        );
        modal.close();
        await refresh();
        toast("Đã lưu khoản dự kiến, chưa ghi thêm tiền thực chi.");
      },
    );
  },
};
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  try {
    switch (b.dataset.action) {
      case "budget-refresh":
        await BudgetUI.render();
        break;
      case "budget-edit":
        BudgetUI.edit();
        break;
      case "budget-dimension":
        BudgetUI.dimension = b.dataset.dimension;
        BudgetUI.draw();
        break;
      case "cost-plan":
        BudgetUI.editPlan(b.dataset.id);
        break;
      case "cost-pay": {
        const p = BudgetUI.report.commitments.find(
          (x) => x.id === b.dataset.id,
        );
        expense(p.activityId, p);
        break;
      }
      case "cost-delete":
        confirmAction(
          "Xóa khoản dự kiến?",
          "Chỉ xóa được khi chưa có khoản thanh toán gắn với dự kiến này.",
          () => api(`/trips/${S.trip.id}/cost-plans/${b.dataset.id}`, "DELETE"),
        );
        break;
    }
  } catch (error) {
    toast(error.message);
  }
});
