"use strict";
const $ = (s, r = document) => r.querySelector(s),
  app = $("#app"),
  modal = $("#modal");
const S = {
  session: null,
  trip: null,
  trips: [],
  tab: "overview",
  chat: {},
  draft: null,
  stamp: "",
};
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) => new Intl.NumberFormat("vi-VN").format(n || 0) + " đ";
function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
const date = (d) =>
  d ? new Date(d + "T12:00:00").toLocaleDateString("vi-VN") : "";
const pace = (p) =>
  ({ relaxed: "Thư thả", balanced: "Vừa phải", active: "Năng động" })[p] || p;
const who = (id) =>
  S.trip?.travelers.find((p) => p.id === id)?.name || "Thành viên";
const button = (text, action, cls = "", attrs = "") =>
  `<button type="button" class="btn ${cls}" data-action="${action}" ${attrs}>${text}</button>`;
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("visible");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("visible"), 5000);
}
async function api(path, method = "GET", body) {
  const r = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(method !== "GET"
        ? { "X-CSRF-TOKEN": S.session?.csrfToken || "" }
        : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok)
    throw new Error(
      d?.error ||
        {
          401: "Bạn cần đăng nhập.",
          403: "Bạn không có quyền thao tác.",
          404: "Không tìm thấy dữ liệu hoặc chưa được cấp quyền.",
          429: "Vui lòng thử lại sau ít phút.",
        }[r.status] ||
        "Chưa xử lý được yêu cầu.",
    );
  return d;
}
async function session() {
  S.session = await api("/session");
  $("#account").innerHTML = S.session.user
    ? `<span class="username">${esc(S.session.user.name)}</span>${button("Đăng xuất", "logout", "secondary small")}`
    : button("Đăng nhập", "login", "secondary small");
}
function openModal(title, html, submit, wide = false) {
  modal.className = wide ? "wide" : "";
  $("#modal-body").innerHTML =
    `<div class="modal-heading"><h2>${esc(title)}</h2><button class="close" data-action="close" aria-label="Đóng">×</button></div>${html}`;
  const f = $("form", modal);
  if (f && submit)
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const b = $("[type=submit]", f),
        error = $(".form-error", f);
      b.disabled = true;
      error?.classList.remove("visible");
      try {
        await submit(new FormData(f), f);
      } catch (e) {
        if (error) {
          error.textContent = e.message;
          error.classList.add("visible");
        } else toast(e.message);
      } finally {
        if (b.isConnected) b.disabled = false;
      }
    });
  if (!modal.open) modal.showModal();
}
const end = (label = "Lưu thông tin") =>
  `<div class="form-error" role="alert"></div><div class="form-actions">${button("Hủy", "close", "secondary")}<button class="btn" type="submit">${label}</button></div></form>`;
const field = (label, name, value = "", type = "text", attrs = "") =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const area = (label, name, value = "", attrs = "") =>
  `<label>${label}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const checks = (ids = []) =>
  `<fieldset><legend>Những người cùng tham gia</legend>${S.trip.travelers.map((p) => `<label class="check"><input type="checkbox" name="participants" value="${p.id}" ${ids.includes(p.id) ? "checked" : ""}>${esc(p.name)}</label>`).join("")}</fieldset>`;
function landing() {
  app.innerHTML = `<section class="hero"><div><p class="eyebrow">MỘT CHUYẾN ĐI, NHIỀU CÁ TÍNH</p><h1>Đi cùng nhau.<br><em>Vui theo cách mình.</em></h1><p class="muted">Lên lịch theo từng người, cùng chọn trải nghiệm và chia tiền thật rõ. Từ ý tưởng đầu tiên đến khoản chi cuối cùng.</p><div class="actions">${button("Bắt đầu chuyến đi ↗", "register")}${button("Tôi đã có tài khoản", "login", "secondary")}</div><p class="small muted spacer">Hồ sơ riêng tư · Lịch trình có thể chỉnh sửa · Chia đủ từng đồng</p></div><div class="hero-art"><div class="preview-card"><div class="art-scene" role="img" aria-label="Minh họa đồi xanh và ánh nắng"></div><span class="tag">CHUYẾN ĐI CỦA CHÚNG MÌNH</span><h2 class="spacer">Một chút Đà Lạt</h2><div class="preview-line"><span>09:30 · Khám phá nhẹ nhàng</span><span>↗</span></div><div class="preview-line"><span>12:00 · Ăn trưa, nghỉ ngơi</span><span>↗</span></div><div class="preview-line"><div class="avatars"><span class="avatar">A</span><span class="avatar">B</span><span class="avatar">C</span></div><span class="small muted">Mỗi người đều có tiếng nói</span></div></div><div class="floating-note">✓ Ai ứng tiền, ai cần trả — rõ ràng.</div></div></section><section class="feature-grid">${[
    [
      "01 / HIỂU TỪNG NGƯỜI",
      "Có chỗ cho mọi sở thích",
      "Lưu tuổi, sở thích, nhịp độ và yêu cầu ăn uống của từng người đi.",
    ],
    [
      "02 / CÙNG CHỌN HÀNH TRÌNH",
      "Đề xuất rồi mới quyết định",
      "Xem trước gợi ý, điều chỉnh lịch trình và lắng nghe phản hồi của cả nhóm.",
    ],
    [
      "03 / CHI TIÊU MINH BẠCH",
      "Chia đúng người, đủ từng đồng",
      "Biến hoạt động thành khoản chi, theo dõi tiền ứng và quyết toán rõ ràng.",
    ],
  ]
    .map(
      ([n, h, p]) =>
        `<article class="feature"><span class="number">${n}</span><h3>${h}</h3><p>${p}</p></article>`,
    )
    .join("")}</section>`;
}
function auth(register) {
  openModal(
    register ? "Bắt đầu hành trình của bạn" : "Chào bạn trở lại",
    `<form>${register ? field("Tên hiển thị", "name", "", "text", 'required maxlength="80" autocomplete="name"') : ""}${field("Email", "email", "", "email", 'required maxlength="254" autocomplete="email"')}${field("Mật khẩu", "password", "", "password", `required minlength="10" maxlength="128" autocomplete="${register ? "new-password" : "current-password"}"`)}<p class="hint">Mật khẩu cần ít nhất 10 ký tự. Hồ sơ người đi được thêm sau khi tạo chuyến đi.</p>${end(register ? "Tạo tài khoản" : "Đăng nhập")}`,
    async (f) => {
      await api(
        "/auth/" + (register ? "register" : "login"),
        "POST",
        Object.fromEntries(f),
      );
      modal.close();
      await session();
      await route();
    },
  );
}
async function dashboard() {
  const trips = await api("/trips");
  S.trips = trips;
  app.innerHTML = `<div class="page-heading"><div><p class="eyebrow">KHÔNG GIAN CỦA BẠN</p><h1>Chuyến đi của chúng mình</h1><p class="muted">Một nơi để lên kế hoạch, cùng quyết định và theo dõi chi tiêu.</p></div><div class="actions">${button("Nhập mã mời", "join", "secondary")}${button("+ Tạo chuyến đi", "new-trip")}</div></div>${trips.length ? `<div class="cards">${trips.map((t) => `<article class="card trip-card"><div class="trip-cover"><span class="place">↗</span><span class="tag">${t.days} ngày</span></div><div class="trip-content"><p class="eyebrow">${esc(t.destination)}</p><h3>${esc(t.name)}</h3><p class="small muted">${date(t.startDate)} · ${t.members} người đi</p><div class="preview-line"><span class="small muted">Đã chi thực tế</span><strong>${money(t.spent)}</strong></div><p class="small muted">Ngân sách ${money(t.budget)}</p><div class="actions">${t.isOwner ? `<span class="status">Đã lưu trên máy chủ</span>` : '<span class="tag">THÀNH VIÊN CỘNG TÁC</span>'}<a class="btn soft small" href="#trip/${t.id}/overview">Mở chuyến đi ↗</a>${t.isOwner ? `${button("Sửa", "edit-trip", "secondary small", `data-id="${t.id}"`)}${button("Xóa", "delete-trip", "danger small", `data-id="${t.id}"`)}` : button("Xóa khỏi danh sách", "leave-trip", "danger small", `data-id="${t.id}"`)}</div></div></article>`).join("")}</div>` : `<div class="empty"><div class="empty-icon">↗</div><h2>Chuyến đi đầu tiên bắt đầu từ đây</h2><p>Tạo chuyến đi mới hoặc thử dữ liệu mẫu trong tài khoản của bạn.</p><div class="actions">${button("+ Tạo chuyến đi", "new-trip")}${button("Tạo chuyến đi mẫu", "demo", "secondary")}</div></div>`}<div class="notice spacer">Chuyến đi chỉ hiển thị với chủ nhóm và tài khoản đã tham gia bằng mã mời. Hồ sơ người đi không đồng nghĩa với tài khoản đăng nhập.</div>`;
}
function tripForm(id) {
  const existing = id ? S.trips.find((x) => x.id === id) : null;
  if (id && !existing) return;
  const d = new Date();
  d.setDate(d.getDate() + 7);
  const defaultDate = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
  const t = existing || { name: "", destination: "", startDate: defaultDate, days: 3, budget: 8000000 };
  openModal(
    existing ? "Sửa thông tin chuyến đi" : "Chuyến đi tiếp theo là…",
    `<form>${field("Tên chuyến đi", "name", t.name, "text", 'required maxlength="100" placeholder="Một chút Đà Lạt"')}${field("Điểm đến", "destination", t.destination, "text", 'required maxlength="100" placeholder="Đà Lạt"')}<div class="form-row">${field("Ngày khởi hành", "startDate", t.startDate, "date", "required")}${field("Số ngày", "days", t.days, "number", 'required min="1" max="14" step="1"')}</div>${field("Ngân sách toàn nhóm (VND)", "budget", t.budget, "number", 'required min="1" max="1000000000000" step="1"')}<p class="hint">Ngân sách là giới hạn dự kiến, chưa phải khoản chi.</p>${end(existing ? "Lưu thay đổi" : "Tạo chuyến đi")}`,
    async (f) => {
      const res = await api(`/trips${existing ? "/" + existing.id : ""}`, existing ? "PUT" : "POST", {
        ...Object.fromEntries(f),
        days: Number(f.get("days")),
        budget: Number(f.get("budget")),
      });
      modal.close();
      if (existing) {
        await dashboard();
        toast("Đã cập nhật chuyến đi.");
      } else {
        location.hash = `trip/${res.id}/people`;
      }
    },
  );
}
function join(code = "") {
  openModal(
    "Tham gia cùng mọi người",
    `<form>${field("Mã mời chuyến đi", "code", code, "text", 'required maxlength="24"')}<p class="hint">Người có mã được xem hồ sơ nhóm, đóng góp lịch trình và ghi chi tiêu. Chỉ chia sẻ với người bạn tin cậy.</p>${end("Tham gia chuyến đi")}`,
    async (f) => {
      const r = await api("/trips/join", "POST", { code: f.get("code") });
      modal.close();
      location.hash = `trip/${r.id}/overview`;
    },
  );
}
function shell() {
  const t = S.trip,
    tabs = [
      ["overview", "Tổng quan"],
      ["people", "Người đi"],
      ["plan", "Lịch trình"],
      ["map", "Bản đồ"],
      ["import", "Nhập bằng AI"],
      ["money", "Chi tiêu & chia tiền"],
      ["budget", "Ngân sách"],
      ["assistant", "Trợ lý"],
      ["checklist", "Checklist"],
      ["wallet", "Ví hồ sơ"],
      ["recap", "Tổng kết"],
    ];
  app.innerHTML = `<nav class="breadcrumbs"><a href="#">Chuyến đi</a><span>/</span><span>${esc(t.destination)}</span></nav><div class="trip-header"><div><p class="eyebrow">HÀNH TRÌNH CỦA CHÚNG MÌNH</p><h1>${esc(t.name)}</h1><div class="trip-meta"><span>⌖ ${esc(t.destination)}</span><span>${date(t.startDate)} · ${t.days} ngày</span><span>${t.travelers.length} người đi</span></div></div><div class="actions">${t.isOwner ? button("Mời bạn đồng hành", "invite", "secondary") : '<span class="tag">THÀNH VIÊN CỘNG TÁC</span>'}<span class="status">Lưu trong database</span></div></div><nav class="tabs" aria-label="Nội dung chuyến đi">${tabs.map(([k, v]) => `<a class="tab ${S.tab === k ? "active" : ""}" href="#trip/${t.id}/${k}">${v}</a>`).join("")}</nav><section id="trip-content"></section>`;
  const nav = $('.tabs'), active = $('.tab.active');
  if (active) nav.scrollLeft = active.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + active.clientWidth / 2;
  (
    ({
      overview,
      people,
      plan,
      import: () => ImportUI.render(),
      money: expenses,
      budget: () => BudgetUI.render(),
      assistant,
      checklist: () => TravelUI.render('checklist'),
      wallet: () => TravelUI.render('wallet'),
      recap: () => TravelUI.render('recap'),
      map: () => MapsUI.render(),
    })[S.tab] || overview
  )();
  TripSync.connect(t.id);
}
function overview() {
  const t = S.trip;
  $("#trip-content").innerHTML = `<div class="stats">${[
    ["Ngân sách nhóm", t.budget],
    ["Dự kiến trong lịch", t.estimated],
    ["Đã chi thực tế", t.spent],
    [
      t.budget >= t.spent ? "Ngân sách còn lại" : "Vượt ngân sách",
      Math.abs(t.budget - t.spent),
    ],
  ]
    .map(
      ([label, n], i) =>
        `<div class="stat ${i === 3 ? "green" : ""}"><span class="label">${label}</span><strong>${money(n)}</strong></div>`,
    )
    .join(
      "",
    )}</div><div class="two-col"><div class="card"><div class="section-head"><h2>Từ kế hoạch đến chuyến đi</h2><span class="tag">${t.activities.length} hoạt động</span></div>${[
    [
      "Hiểu từng người",
      `${t.travelers.length} hồ sơ đã lưu. Sở thích và nhu cầu giúp chọn trải nghiệm phù hợp.`,
    ],
    [
      "Cùng chọn lịch trình",
      `${t.activities.length} hoạt động. Kiểm tra và xác nhận các gợi ý trước khi sử dụng.`,
    ],
    [
      "Ghi chi tiêu thực tế",
      `${t.expenses.length} khoản chi. Chọn đúng những người cùng chia mỗi khoản.`,
    ],
    [
      "Quyết toán rõ ràng",
      `${t.transfers.length} đề xuất chuyển tiền còn lại. Ghi nhận sau khi đã thanh toán ngoài ứng dụng.`,
    ],
  ]
    .map(
      ([h, p], i) =>
        `<div class="step"><span>${i + 1}</span><div><h3>${h}</h3><p>${p}</p></div></div>`,
    )
    .join(
      "",
    )}</div><div><div class="card"><h3>Đồng hành theo cách riêng</h3>${t.travelers.map((p) => `<div class="person-top spacer"><span class="avatar">${esc(p.name[0])}</span><div><strong>${esc(p.name)}</strong><div class="small muted">${esc(p.interests || "Chưa thêm sở thích")} · ${pace(p.pace)}</div></div>`).join("") || '<p class="muted">Thêm hồ sơ người đi để bắt đầu.</p>'}<a href="#trip/${t.id}/people" class="text-btn">Xem hồ sơ nhóm →</a></div><div class="notice spacer">Tuổi là một yếu tố tham khảo. Nhịp độ, mức đi bộ và sở thích do bạn nhập là cơ sở để điều chỉnh trải nghiệm.</div></div></div><div class="card spacer"><div class="section-head"><h3>Nhật ký thay đổi</h3>${button("Tải nhật ký", "audit", "secondary small")}</div><div id="audit-list" class="muted small">Ghi lại người thực hiện các thay đổi chính.</div></div>`;
}
function people() {
  const t = S.trip;
  $("#trip-content").innerHTML =
    `<div class="section-head"><div><h2>Mỗi người, một cách tận hưởng</h2><p class="muted small">Hồ sơ dành cho chuyến đi này. Chủ nhóm có thể thêm và cập nhật.</p></div>${t.isOwner ? button("+ Thêm người đi", "person") : ""}</div>${
      t.travelers.length
        ? `<div class="cards">${t.travelers
            .map(
              (p) =>
                `<article class="card"><div class="person-top"><span class="avatar">${esc(p.name[0])}</span><div><h3>${esc(p.name)}</h3><span class="muted small">${p.age} tuổi · ${pace(p.pace)}</span></div></div>${[
                  ["Sở thích", p.interests || "Chưa cập nhật"],
                  ["Đi bộ mỗi lượt", `Tối đa ${p.walkMinutes} phút`],
                  ["Ăn uống", p.dietary || "Không ghi yêu cầu riêng"],
                  ["Điều muốn tránh", p.avoid || "Không ghi yêu cầu riêng"],
                ]
                  .map(
                    ([l, v]) =>
                      `<div class="profile-detail">${l}<br><strong>${esc(v)}</strong></div>`,
                  )
                  .join(
                    "",
                  )}${t.isOwner ? `<div class="actions spacer">${button("Chỉnh sửa", "person", "secondary small", `data-id="${p.id}"`)}${button("Xóa", "delete-person", "danger small", `data-id="${p.id}"`)}</div>` : ""}</article>`,
            )
            .join("")}</div>`
        : '<div class="empty"><h3>Ai sẽ cùng bạn trong hành trình này?</h3><p>Thêm bản thân và người đi cùng; mỗi người không cần tài khoản riêng.</p></div>'
    }`;
}
function person(id) {
  const p = S.trip.travelers.find((x) => x.id === id) || {
    name: "",
    age: 25,
    interests: "",
    pace: "balanced",
    walkMinutes: 30,
    dietary: "",
    avoid: "",
  };
  openModal(
    id ? "Cập nhật hồ sơ" : "Thêm bạn đồng hành",
    `<form><div class="form-row">${field("Tên người đi", "name", p.name, "text", 'required maxlength="80"')}${field("Tuổi", "age", p.age, "number", 'required min="0" max="120" step="1"')}</div>${field("Sở thích", "interests", p.interests, "text", 'maxlength="500" placeholder="Thiên nhiên, cà phê, chụp ảnh…"')}<div class="form-row"><label>Nhịp độ<select name="pace">${["relaxed", "balanced", "active"].map((k) => `<option value="${k}" ${p.pace === k ? "selected" : ""}>${pace(k)}</option>`).join("")}</select></label>${field("Đi bộ tối đa mỗi lượt (phút)", "walkMinutes", p.walkMinutes, "number", 'required min="5" max="240" step="1"')}</div>${field("Yêu cầu ăn uống", "dietary", p.dietary, "text", 'maxlength="500" placeholder="Ví dụ: ăn chay"')}${field("Điều muốn tránh", "avoid", p.avoid, "text", 'maxlength="500" placeholder="Ví dụ: hoạt động mạo hiểm"')}<p class="hint">Chỉ nhập thông tin người đi đồng ý chia sẻ. Khi dùng Gemini, hồ sơ nhóm sẽ được gửi để tạo gợi ý.</p>${end()}`,
    async (f) => {
      await api(
        `/trips/${S.trip.id}/travelers${id ? "/" + id : ""}`,
        id ? "PUT" : "POST",
        {
          ...Object.fromEntries(f),
          age: Number(f.get("age")),
          walkMinutes: Number(f.get("walkMinutes")),
        },
      );
      modal.close();
      await refresh();
      toast("Đã lưu hồ sơ.");
    },
  );
}
function plan() { return ItineraryUI.render(); }
function activity(id) {
  if (!S.trip.travelers.length) return toast("Thêm hồ sơ người đi trước nhé.");
  const a = S.trip.activities.find((x) => x.id === id) || {
    day: 1,
    time: "09:00",
    title: "",
    location: "",
    description: "",
    reason: "",
    estimatedCost: 0,
    participantIds: S.trip.travelers.map((x) => x.id),
  };
  openModal(
    id ? "Chỉnh sửa hoạt động" : "Thêm trải nghiệm",
    `<form>${field("Tên hoạt động", "title", a.title, "text", 'required maxlength="200"')}<div class="form-row">${field("Ngày thứ", "day", a.day, "number", `required min="1" max="${S.trip.days}" step="1"`)}${field("Thời gian", "time", a.time, "time", "required")}</div>${field("Địa điểm", "location", a.location, "text", 'maxlength="300"')}${area("Mô tả", "description", a.description, 'maxlength="2000"')}${field("Vì sao phù hợp với nhóm", "reason", a.reason, "text", 'maxlength="1500"')}${field("Chi phí dự kiến toàn hoạt động (VND)", "estimatedCost", a.estimatedCost, "number", 'required min="0" max="1000000000000" step="1"')}${BudgetUI.selectCategory(a.category || "activities")}${ItineraryUI.extraForm(a,!!id)}${checks(a.participantIds)}${end()}`,
    async (f) => {
      await api(
        `/trips/${S.trip.id}/activities${id ? "/" + id : ""}`,
        id ? "PUT" : "POST",
        {
          ...Object.fromEntries(f),
          day: Number(f.get("day")),
          estimatedCost: Number(f.get("estimatedCost")),
          category: f.get("category"),
          endTime:f.get('endTime'), travelMinutes:Number(f.get('travelMinutes')), restMinutes:Number(f.get('restMinutes')),
          notes:f.get('notes'), bookingInfo:f.get('bookingInfo'), status:f.get('status'), kind:f.get('kind'), fixedRole:f.get('fixedRole'),
          locked:id?Boolean(a.locked):f.has('locked'), version:id?a.version:null,
          openingTime:f.get('openingTime'), closingTime:f.get('closingTime'), hoursSource:f.get('hoursSource'), hoursConfirmed:f.has('hoursConfirmed'),
          participantIds: f.getAll("participants"),
        },
      );
      modal.close();
      await refresh();
      toast("Đã lưu hoạt động.");
    },
  );
}
function generate() {
  if (PlanUI.busy) return toast('Đang tạo gợi ý khác. Hãy đợi xong trước khi mở bản mới.');
  if (!S.trip.travelers.length) return toast("Thêm hồ sơ người đi trước nhé.");
  openModal(
    "Một lịch trình hiểu cả nhóm",
    `<form><p class="muted">Đề xuất dựa trên hồ sơ, ngân sách, lịch hiện tại và phản hồi đã lưu. Bạn chọn từng mục để thêm mới hoặc thay hoạt động, rồi mới xác nhận.</p>${area("Bạn muốn điều chỉnh gì?", "instructions", "", 'maxlength="1500" placeholder="Dành buổi chiều nghỉ ngơi, ưu tiên thiên nhiên…"')}<label class="check"><input name="useAi" type="checkbox" ${S.session.aiConfigured ? "" : "disabled"}>Dùng Gemini AI</label><p class="hint">${S.session.aiConfigured ? "Khi chọn Gemini, bạn đồng ý gửi hồ sơ nhóm, điểm đến và phản hồi đến Gemini để tạo gợi ý." : "Chưa cấu hình Gemini. Bản khung theo quy tắc vẫn hoạt động và không phải AI."}</p>${end("Tạo bản xem trước")}`,
    async (f, form) => {
      const b = $("[type=submit]", form);
      b.textContent = "Đang tạo đề xuất…";
      try {
        S.draft = await api(`/trips/${S.trip.id}/plan`, "POST", {
          useAi: f.has("useAi"),
          instructions: f.get("instructions"),
        });
        draft();
      } finally {
        if (b.isConnected) b.textContent = "Tạo bản xem trước";
      }
    },
  );
}
function draft() {
  PlanUI.render();
}
function feedback(id) {
  openModal(
    "Cùng chọn phương án phù hợp",
    `<form><label>Ý kiến của bạn<select name="vote"><option value="like">Tôi thích hoạt động này</option><option value="change">Tôi muốn điều chỉnh</option></select></label>${area("Lý do hoặc đề xuất thay đổi", "comment", "", 'maxlength="500" placeholder="Muốn bắt đầu muộn hơn, giảm thời gian đi bộ…"')}${end("Lưu phản hồi")}`,
    async (f) => {
      await api(
        `/trips/${S.trip.id}/activities/${id}/feedback`,
        "POST",
        Object.fromEntries(f),
      );
      modal.close();
      await refresh();
      toast("Đã lưu phản hồi.");
    },
  );
}
function expenses() {
  const t = S.trip;
  $("#trip-content").innerHTML =
    `<div class="section-head"><div><h2>Đi chơi thoải mái, tính tiền rõ ràng</h2><p class="muted small">Chỉ tính tiền thực tế. Tất cả số tiền được xử lý bằng số nguyên VND.</p></div><div class="actions">${button("Xuất CSV", "csv", "secondary")}${button("+ Khoản chi", "expense")}</div></div><div class="stats">${[
      ["Đã chi thực tế", money(t.spent)],
      ["Khoản chi", t.expenses.length],
      ["Người đi", t.travelers.length],
      [
        "Đã ghi nhận thanh toán",
        money(t.settlements.reduce((s, x) => s + x.amount, 0)),
      ],
    ]
      .map(
        ([l, v], i) =>
          `<div class="stat ${i === 3 ? "green" : ""}"><span class="label">${l}</span><strong>${v}</strong></div>`,
      )
      .join(
        "",
      )}</div><div class="card"><h3>Số dư từng người</h3><div class="table-wrap"><table><thead><tr><th>NGƯỜI ĐI</th><th>ĐÃ ỨNG TRẢ</th><th>PHẦN PHẢI CHỊU</th><th>SỐ DƯ CÒN LẠI</th></tr></thead><tbody>${t.balances.map((b) => `<tr><td>${esc(b.name)}</td><td class="number">${money(b.paid)}</td><td class="number">${money(b.share)}</td><td class="number ${b.net > 0 ? "positive" : b.net < 0 ? "negative" : ""}">${b.net > 0 ? "Nhận " : b.net < 0 ? "Trả " : ""}${money(Math.abs(b.net))}</td></tr>`).join("") || '<tr><td colspan="4">Chưa có người đi.</td></tr>'}</tbody></table></div><p class="hint spacer">Số dư = đã ứng − phần chịu + đã chuyển thanh toán − đã nhận thanh toán.</p></div><div class="two-col spacer"><div class="card expense-list"><h3>Các khoản chi</h3>${t.expenses.map((x) => `<div class="expense"><div class="expense-title"><strong>${esc(x.title)}</strong><strong>${money(x.amount)}</strong></div><p>${esc(who(x.paidBy))} ứng trả</p><p>${x.shares.map((s) => esc(who(s.travelerId)) + ": " + money(s.amount)).join(" · ")}</p>${t.isOwner || x.createdBy === S.session.user.id ? button("Xóa khoản ghi", "delete-expense", "danger small", `data-id="${x.id}"`) : ""}</div>`).join("") || '<p class="muted">Chưa ghi nhận khoản chi.</p>'}</div><div><div class="card"><h3>Đề xuất gộp thanh toán</h3><p class="muted small">Giảm thanh toán chéo; không bảo đảm số giao dịch nhỏ nhất.</p>${t.transfers.map((x, i) => `<div class="transfer"><div><strong>${esc(x.from)} → ${esc(x.to)}</strong><div>${money(x.amount)}</div></div>${button("Đã thanh toán", "settle", "soft small", `data-index="${i}"`)}</div>`).join("") || '<p class="positive">Không còn khoản cần thanh toán.</p>'}<p class="hint spacer">Ứng dụng chỉ ghi nhận, không chuyển tiền ngân hàng. Xác nhận khi đã thực sự thanh toán.</p></div><div class="card spacer"><h3>Lịch sử thanh toán</h3>${t.settlements.map((s) => `<div class="expense"><strong class="small">${esc(who(s.fromId))} → ${esc(who(s.toId))}: ${money(s.amount)}</strong>${t.isOwner ? `<div>${button("Hoàn tác ghi nhận", "undo-settle", "danger small", `data-id="${s.id}"`)}</div>` : ""}</div>`).join("") || '<p class="muted small">Chưa có thanh toán được ghi nhận.</p>'}</div></div></div>`;
}
function expense(activityId, costPlan = null) {
  if (!S.trip.travelers.length) return toast("Thêm hồ sơ người đi trước nhé.");
  const a = S.trip.activities.find((x) => x.id === activityId),
    ids =
      costPlan?.participantIds ||
      a?.participantIds ||
      S.trip.travelers.map((x) => x.id),
    token = requestId();
  openModal(
    a ? "Ghi khoản chi từ hoạt động" : "Ghi khoản chi thực tế",
    `<form>${field("Tên khoản chi", "title", costPlan?.title || a?.title || "", "text", 'required maxlength="200"')}${field("Số tiền thực tế (VND)", "amount", costPlan ? costPlan.remaining || "" : a?.estimatedCost || "", "number", 'required min="1" max="1000000000000" step="1"')}<label>Người ứng trả<select name="paidBy">${S.trip.travelers.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label>${BudgetUI.metaForm(costPlan?.day || a?.day || 1, costPlan?.category || a?.category || "other", costPlan?.scope || "shared")}${checks(ids)}<label>Cách chia<select name="splitMode" id="split-mode"><option value="equal">Chia đều — tự phân bổ phần dư</option><option value="custom">Nhập phần tiền từng người</option></select></label><div id="custom-shares" hidden>${S.trip.travelers.map((p) => field(esc(p.name) + " (VND)", "share-" + p.id, 0, "number", 'min="0" max="1000000000000" step="1"')).join("")}<p class="hint">Chỉ nhập phần của người được chọn. Tổng phải bằng khoản chi.</p></div><p class="hint">Chia đều 100.000đ cho 3 người giữ đủ tổng: 33.334 + 33.333 + 33.333đ.</p>${end("Lưu khoản chi")}`,
    async (f) => {
      const selected = f.getAll("participants");
      await api(`/trips/${S.trip.id}/expenses`, "POST", {
        title: f.get("title"),
        amount: Number(f.get("amount")),
        paidBy: f.get("paidBy"),
        participantIds: selected,
        customShares:
          f.get("splitMode") === "custom"
            ? Object.fromEntries(
                selected.map((id) => [id, Number(f.get("share-" + id))]),
              )
            : null,
        activityId: a?.id || null,
        costPlanId: costPlan?.id || null,
        day: Number(f.get("day")),
        category: f.get("category"),
        scope: f.get("scope"),
        requestId: token,
      });
      modal.close();
      await refresh();
      toast("Đã lưu khoản chi.");
    },
  );
  $("#split-mode").addEventListener("change", (ev) => {
    $("#custom-shares").hidden = ev.target.value !== "custom";
  });
}
function confirmAction(title, text, action, label = "Xác nhận") {
  openModal(title, `<p>${esc(text)}</p><form>${end(label)}`, async () => {
    await action();
    modal.close();
    await refresh();
  });
}
function assistant() {
  const id = S.trip.id;
  S.chat[id] ||= [
    {
      role: "assistant",
      text: "Chào bạn! Tôi có thể đọc hồ sơ, lịch trình và sổ chi tiêu đã lưu. Bạn muốn biết nhóm có những ai, lịch trình thế nào hay ai cần trả tiền?",
      source: "database",
    },
  ];
  $("#trip-content").innerHTML =
    `<div class="two-col"><div><h2>Hỏi chuyến đi của bạn</h2><p class="muted">Tra cứu dữ liệu đã lưu. Không tự thay đổi lịch trình hoặc giao dịch.</p><div class="suggestions">${["Nhóm có những ai?", "Lịch trình thế nào?", "Ai cần trả tiền?"].map((s) => `<button data-action="ask" data-message="${esc(s)}">${esc(s)}</button>`).join("")}</div><div class="chatbox"><div class="chat-messages" id="messages"></div><form class="chat-form" id="chat-form"><div><label class="sr-only" for="message">Câu hỏi</label><input id="message" required maxlength="1500" placeholder="Hỏi về chuyến đi…"><button class="btn" type="submit">Gửi ↗</button></div><label class="check small spacer"><input id="chat-ai" type="checkbox" ${S.session.aiConfigured ? "" : "disabled"}>Dùng Gemini để hiểu câu hỏi tự nhiên</label><p class="hint">${S.session.aiConfigured ? "Bật Gemini sẽ gửi câu hỏi và dữ liệu chuyến đi đến Gemini." : "Chưa có Gemini: tra cứu theo từ khóa trong DB, không phải AI."}</p></form></div></div><aside class="card"><p class="eyebrow">DỮ LIỆU THẬT, RANH GIỚI RÕ</p><h3>AI hiểu yêu cầu.<br>Backend kiểm tra dữ liệu.</h3>${["Chỉ đọc dữ liệu chuyến đi tài khoản được phép truy cập.", "Số dư và đề xuất thanh toán được code tính trước, AI không quyết định số tiền.", "Muốn thêm hoặc sửa dữ liệu? Dùng biểu mẫu để kiểm tra và xác nhận."].map((t, i) => `<div class="step"><span>${i + 1}</span><p>${t}</p></div>`).join("")}</aside></div>`;
  renderMessages();
  $("#chat-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    ask($("#message").value);
  });
}
function renderMessages() {
  const r = $("#messages");
  if (!r) return;
  r.innerHTML = S.chat[S.trip.id]
    .map(
      (m) =>
        `<div class="bubble ${m.role === "user" ? "user" : ""}">${esc(m.text)}${m.source ? `<small>${m.source === "gemini" ? "Gemini · dữ liệu chuyến đi" : "Tra cứu database theo từ khóa"}</small>` : ""}</div>`,
    )
    .join("");
  r.scrollTop = r.scrollHeight;
}
async function ask(text) {
  if (!text.trim()) return;
  const b = $("[type=submit]", $("#chat-form"));
  if (b.disabled) return;
  const id = S.trip.id;
  S.chat[id].push({ role: "user", text });
  renderMessages();
  $("#message").value = "";
  b.disabled = true;
  b.textContent = "Đang đọc…";
  try {
    const r = await api(`/trips/${id}/chat`, "POST", {
      message: text,
      useAi: $("#chat-ai").checked,
    });
    S.chat[id].push({ role: "assistant", text: r.answer, source: r.source });
    renderMessages();
  } catch (e) {
    toast(e.message);
  } finally {
    if (b.isConnected) {
      b.disabled = false;
      b.textContent = "Gửi ↗";
    }
  }
}
function about() {
  app.innerHTML = `<article class="about"><p class="eyebrow">TRIPSPLIT / BÀI THỰC HÀNH CLOUD</p><h1>Ý tưởng thực tế.<br>Kiến trúc có thể giải thích.</h1><p class="muted">ASP.NET Core + SQLite; hướng triển khai theo bài tập là VM Compute Engine, Nginx và systemd.</p><pre>Trình duyệt → Firewall → Nginx :80/443 → ASP.NET Core :5000<br>Ứng dụng → SQLite (ổ dữ liệu VM) + Gemini API (tùy cấu hình)<br>systemd → duy trì tiến trình và tự khởi động cùng VM</pre><div class="card"><h2>Phạm vi và giới hạn</h2><ul><li>Chủ nhóm quản lý hồ sơ, mã mời. Thành viên cộng tác được thêm hoạt động, phản hồi và khoản chi.</li><li>Gemini chỉ chạy khi có khóa API và người dùng chọn dùng. Khung theo quy tắc không phải AI.</li><li>Giá, giờ mở cửa và đường đi chưa xác minh trực tuyến. Không đặt vé, không thanh toán ngân hàng.</li><li>SQLite và một VM phù hợp bản demo, chưa có HA, autoscaling hoặc đồng bộ đa vùng.</li><li>Hội thoại chỉ đọc. Tính tiền do backend; ghi dữ liệu qua biểu mẫu có xác nhận.</li><li>MQTT trong tài liệu chưa được triển khai. Nếu giảng viên bắt buộc đủ mục MQTT thì phạm vi hiện tại chưa đáp ứng mục đó.</li><li>Localhost không phải minh chứng triển khai Google Cloud. Cần kiểm tra tại URL VM thực tế.</li></ul></div><p class="spacer"><a class="btn" href="#">Về chuyến đi ↗</a></p></article>`;
}
async function demo() {
  const r = await api("/trips", "POST", {
    name: "Một chút Đà Lạt",
    destination: "Đà Lạt",
    startDate: "2027-01-15",
    days: 3,
    budget: 8000000,
  });
  for (const p of [
    {
      name: "An",
      age: 25,
      interests: "Thiên nhiên, chụp ảnh",
      pace: "balanced",
      walkMinutes: 30,
      dietary: "",
      avoid: "Hoạt động mạo hiểm",
    },
    {
      name: "Bình",
      age: 60,
      interests: "Cà phê, nghỉ dưỡng",
      pace: "relaxed",
      walkMinutes: 15,
      dietary: "Ưu tiên món chay",
      avoid: "Dậy quá sớm",
    },
    {
      name: "Chi",
      age: 12,
      interests: "Khám phá thiên nhiên",
      pace: "balanced",
      walkMinutes: 20,
      dietary: "",
      avoid: "Lịch quá dày",
    },
  ])
    await api(`/trips/${r.id}/travelers`, "POST", p);
  location.hash = `trip/${r.id}/people`;
  toast("Đã tạo dữ liệu mẫu riêng trong tài khoản của bạn.");
}
async function refresh() {
  if (!S.trip) return;
  S.trip = await api("/trips/" + S.trip.id);
  S.stamp = JSON.stringify(S.trip);
  shell();
}
async function route() {
  try {
    const h = location.hash.slice(1);
    if(!h.startsWith('trip/')) { TripSync.close(); S.trip = null; }
    if (h === "about") {
      about();
      return;
    }
    if (!S.session?.user) {
      landing();
      return;
    }
    const joinMatch = h.match(/^join\/(.+)$/);
    if (joinMatch) {
      await dashboard();
      join(decodeURIComponent(joinMatch[1]));
      return;
    }
    const match = h.match(/^trip\/([a-f0-9]+)\/([a-z]+)$/);
    if (match) {
      S.tab = match[2];
      S.trip = await api("/trips/" + match[1]);
      S.stamp = JSON.stringify(S.trip);
      shell();
    } else {
      TripSync.close();
      S.trip = null;
      await dashboard();
    }
  } catch (e) {
    TripSync.close(); S.trip = null;
    app.innerHTML = `<div class="empty"><h2>Chưa mở được nội dung</h2><p>${esc(e.message)}</p><a class="btn" href="#">Về trang chuyến đi</a></div>`;
  }
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  try {
    switch (b.dataset.action) {
      case "login":
        auth(false);
        break;
      case "register":
        auth(true);
        break;
      case "close":
        modal.close();
        break;
      case "logout":
        await api("/auth/logout", "POST", {});
        TripSync.close();
        S.trip = null;
        S.trips = [];
        S.chat = {};
        S.draft = null;
        ImportUI.draft = null; ImportUI.files = []; ImportUI.thumbs?.clear();
        TravelUI.items = []; TravelUI.docs = [];
        MapsUI.clear(); MapsUI.map = null; MapsUI.config = null;
        await session();
        location.hash = "";
        await route();
        break;
      case "new-trip":
        tripForm();
        break;
      case "edit-trip":
        tripForm(b.dataset.id);
        break;
      case "delete-trip": {
        const t = S.trips.find((x) => x.id === b.dataset.id);
        confirmAction(
          "Xóa chuyến đi?",
          `Xóa vĩnh viễn “${t?.name || "chuyến đi này"}” cùng toàn bộ lịch trình, chi tiêu, checklist và hồ sơ đính kèm? Thao tác này không thể hoàn tác.`,
          async () => {
            await api(`/trips/${b.dataset.id}`, "DELETE");
            if (S.trip?.id === b.dataset.id) {
              TripSync.close();
              S.trip = null;
            }
            await dashboard();
            toast("Đã xóa chuyến đi.");
          },
          "Xóa chuyến đi",
        );
        break;
      }
      case "leave-trip": {
        const t = S.trips.find((x) => x.id === b.dataset.id);
        openModal(
          "Xóa khỏi danh sách?",
          `<p>${esc(`Bạn sẽ rời “${t?.name || "chuyến đi này"}” khỏi không gian của mình. Chuyến đi và dữ liệu vẫn được giữ cho chủ nhóm cùng các thành viên khác.`)}</p><form>${end("Xóa khỏi danh sách")}`,
          async () => {
            await api(`/trips/${b.dataset.id}/membership`, "DELETE");
            modal.close();
            await dashboard();
            toast("Đã xóa chuyến đi khỏi danh sách.");
          },
        );
        break;
      }
      case "join":
        join();
        break;
      case "demo":
        b.disabled = true;
        try {
          await demo();
        } finally {
          b.disabled = false;
        }
        break;
      case "person":
        person(b.dataset.id);
        break;
      case "activity":
        activity(b.dataset.id);
        break;
      case "expense":
        expense(b.dataset.id);
        break;
      case "feedback":
        feedback(b.dataset.id);
        break;
      case "generate":
        generate();
        break;
      case "ask":
        await ask(b.dataset.message);
        break;
      case "invite":
        openModal(
          "Mời bạn đồng hành",
          `<p>Người có mã và tài khoản được xem hồ sơ, lịch trình và chi tiêu nhóm. Chỉ chia sẻ với người đi cùng.</p><div class="code">${esc(S.trip.inviteCode)}</div><p class="small spacer">Liên kết tham gia:</p><div class="code">${esc(location.origin + "/#join/" + S.trip.inviteCode)}</div><div class="form-actions">${button("Sao chép mã", "copy-invite")}${button("Đóng", "close", "secondary")}</div>`,
        );
        break;
      case "copy-invite":
        try {
          await navigator.clipboard.writeText(S.trip.inviteCode);
          toast("Đã sao chép mã mời.");
        } catch {
          toast("Hãy chọn và sao chép mã đang hiển thị.");
        }
        break;
      case "delete-person":
        confirmAction(
          "Xóa hồ sơ?",
          "Chỉ xóa người chưa tham gia hoạt động và chưa có giao dịch.",
          () => api(`/trips/${S.trip.id}/travelers/${b.dataset.id}`, "DELETE"),
        );
        break;
      case "delete-activity":
        confirmAction(
          "Xóa hoạt động?",
          "Hoạt động chưa có khoản chi sẽ được xóa khỏi lịch.",
          () => api(`/trips/${S.trip.id}/activities/${b.dataset.id}`, "DELETE"),
        );
        break;
      case "delete-expense":
        confirmAction(
          "Xóa khoản chi?",
          "Số dư được tính lại. Không xóa được khi đã ghi nhận thanh toán.",
          () => api(`/trips/${S.trip.id}/expenses/${b.dataset.id}`, "DELETE"),
        );
        break;
      case "settle": {
        const s = S.trip.transfers[Number(b.dataset.index)],
          token = requestId();
        confirmAction(
          "Xác nhận đã thanh toán",
          `${s.from} đã chuyển ${money(s.amount)} cho ${s.to}? Chỉ xác nhận sau khi giao dịch ngoài ứng dụng hoàn tất.`,
          () =>
            api(`/trips/${S.trip.id}/settlements`, "POST", {
              fromId: s.fromId,
              toId: s.toId,
              amount: s.amount,
              requestId: token,
            }),
          "Ghi nhận đã thanh toán",
        );
        break;
      }
      case "undo-settle":
        confirmAction(
          "Hoàn tác ghi nhận?",
          "Ứng dụng chỉ sửa sổ theo dõi, không thu hồi giao dịch ngân hàng.",
          () =>
            api(`/trips/${S.trip.id}/settlements/${b.dataset.id}`, "DELETE"),
        );
        break;
      case "audit": {
        const rows = await api(`/trips/${S.trip.id}/audit`);
        $("#audit-list").innerHTML =
          rows
            .map(
              (x) =>
                `<div class="audit"><strong>${esc(x.actor)}</strong> · ${esc(x.action)}<br><span class="muted">${esc(x.createdAt)}</span></div>`,
            )
            .join("") || "Chưa có thay đổi được ghi nhận.";
        break;
      }
      case "csv": {
        const rows = [
          [
            "Người đi",
            "Đã ứng trả",
            "Phần phải chịu",
            "Đã chuyển thanh toán",
            "Đã nhận thanh toán",
            "Số dư",
          ],
          ...S.trip.balances.map((x) => [
            x.name,
            x.paid,
            x.share,
            x.settledOut,
            x.settledIn,
            x.net,
          ]),
        ];
        const safe = (v) => {
          let s = String(v);
          if (/^[=+\-@\t\r]/.test(s) && typeof v === "string") s = "'" + s;
          return '"' + s.replace(/"/g, '""') + '"';
        };
        const url = URL.createObjectURL(
          new Blob(
            ["\ufeff" + rows.map((r) => r.map(safe).join(",")).join("\r\n")],
            { type: "text/csv;charset=utf-8" },
          ),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "tripsplit-quyet-toan.csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        break;
      }
    }
  } catch (e) {
    toast(e.message);
  }
});
window.addEventListener("hashchange", () => {
  if (modal.open) modal.close();
  route();
});
setInterval(async () => {
  if (
    !S.trip ||
    modal.open ||
    S.tab === "assistant" || S.tab === "import" ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)
  )
    return;
  try {
    const t = await api("/trips/" + S.trip.id),
      stamp = JSON.stringify(t);
    if (stamp !== S.stamp) {
      S.trip = t;
      S.stamp = stamp;
      shell();
    }
    else if(TripSync.fallback() && ['checklist','wallet','recap'].includes(S.tab)) await TravelUI.render(S.tab);
  } catch {}
}, 15000);
async function initialize() {
  try {
    await session();
    await route();
  } catch {
    app.innerHTML =
      '<div class="empty"><h2>Chưa kết nối được máy chủ</h2><p>Dữ liệu chuyến đi riêng tư cần kết nối mạng. Hãy tải lại trang khi có mạng.</p><a class="btn" href="/">Thử kết nối lại</a></div>';
  }
}
if (document.readyState === "complete") initialize();
else window.addEventListener("DOMContentLoaded", initialize, { once: true });
