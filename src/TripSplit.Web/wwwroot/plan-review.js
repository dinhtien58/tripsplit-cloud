"use strict";
const PlanUI = {
  choices: {}, busy: false,
  render(reset = false) {
    const d = S.draft;
    if (!d?.items) return toast('Bản gợi ý cũ cần được tạo lại để chọn từng mục.');
    if (reset || this.draftId !== d.id) { this.choices = {}; this.draftId = d.id; }
    for (const item of d.items) this.choices[item.id] ||= { selected: false, action: 'add', replaceActivityId: '', feedback: '' };
    const targetOptions = d.targets.map(t => `<option value="${esc(t.id)}" ${t.canReplace ? '' : 'disabled'}>Ngày ${t.day} ${esc(t.time)} · ${esc(t.title)}${t.canReplace ? '' : ' — ' + esc(t.blockedReason)}</option>`).join('');
    openModal('Chọn gợi ý — chưa thay đổi lịch', `<form id="plan-review-form">
      <span class="tag">${d.source === 'gemini' ? 'Gemini AI' : 'Khung theo quy tắc — không phải AI'}</span>
      <p class="notice warning spacer">${esc(d.notice)}</p>
      <div class="actions spacer">${button('Chọn tất cả để thêm mới', 'plan-all', 'secondary small')}${button('Bỏ chọn tất cả', 'plan-none', 'secondary small')}</div>
      <div class="draft-list">${d.items.map((item, index) => {
        const a = item.activity, choice = this.choices[item.id];
        return `<article class="draft-item" data-plan-item="${esc(item.id)}">
          <label class="check"><input type="checkbox" data-plan-selected ${choice.selected ? 'checked' : ''}>Dùng gợi ý ${index + 1}</label>
          <h3>Ngày ${a.day} · ${esc(a.time)} — ${esc(a.title)}</h3><p>${esc(a.location)} · <strong>${money(a.estimatedCost)}</strong> dự kiến</p>
          <p class="muted">${esc(a.description)}</p><p class="small muted">${esc(a.reason)}</p>
          <div data-plan-controls class="spacer" ${choice.selected ? '' : 'hidden'}>
          <label>Áp dụng gợi ý ${index + 1}<select data-plan-action aria-label="Áp dụng gợi ý ${index + 1}"><option value="add">Thêm mới</option><option value="replace" ${d.targets.some(t => t.canReplace) ? '' : 'disabled'}>Thay một hoạt động</option></select></label>
          <label data-plan-target-label hidden>Hoạt động thay bởi gợi ý ${index + 1}<select data-plan-target aria-label="Hoạt động thay bởi gợi ý ${index + 1}"><option value="">Chọn hoạt động cần thay…</option>${targetOptions}</select></label>
          <div class="notice spacer" data-plan-before-after></div>
          </div>
          <details class="spacer"><summary>Không thích? Chọn gợi ý khác</summary>
            ${d.source === 'gemini' ? `<label>Muốn gợi ý ${index + 1} khác điều gì?<textarea data-plan-feedback maxlength="500" rows="2" placeholder="Ví dụ: ít đi bộ hơn, đổi món ăn…">${esc(choice.feedback)}</textarea></label>` : ''}
            <p class="hint">${d.source === 'gemini' ? 'Bấm Gợi ý khác sẽ gửi hồ sơ nhóm, yêu cầu và mục đang đổi đến Gemini. Chỉ mục này được tạo lại; các lựa chọn khác giữ nguyên.' : 'Khung thay thế theo quy tắc, không đọc hiểu yêu cầu như AI. Giữ nguyên ngày, giờ, người tham gia và mức dự kiến.'}</p>
            ${button('Gợi ý khác cho mục ' + (index + 1), 'plan-reroll', 'secondary small', `data-item-id="${esc(item.id)}" ${item.rerollCount >= 10 ? 'disabled' : ''}`)}
          </details>
        </article>`;
      }).join('')}</div>
      <div id="plan-selection-summary" class="notice spacer" aria-live="polite"></div>
      <label class="check spacer"><input name="acknowledged" type="checkbox" required>Tôi đã rà soát các mục được chọn và các hoạt động sẽ thay.</label>
      ${end('Xác nhận áp dụng các mục đã chọn')}`, async () => {
        if (this.busy) throw Error('Đang tạo gợi ý khác. Hãy đợi xong rồi xác nhận.');
        const choices = d.items.filter(i => this.choices[i.id].selected).map(i => {
          const choice = this.choices[i.id];
          return {itemId:i.id, action:choice.action, replaceActivityId:choice.action === 'replace' ? choice.replaceActivityId : null};
        });
        const result = await api(`/trips/${S.trip.id}/plan/${d.id}/apply`, 'POST', {revision:d.revision, acknowledged:true, choices});
        modal.close(); S.draft = null; this.choices = {}; await refresh();
        toast(`Đã thêm ${result.added} gợi ý, thay ${result.replaced} hoạt động; bản cũ được giữ ở trạng thái tạm hoãn.`);
      }, true);
    const form = $('#plan-review-form');
    for (const item of d.items) {
      const row = $(`[data-plan-item="${item.id}"]`, form), choice = this.choices[item.id];
      $('[data-plan-action]', row).value = choice.action;
      $('[data-plan-target]', row).value = choice.replaceActivityId;
    }
    form.oninput = event => this.capture(event);
    form.onchange = event => this.capture(event);
    form.onclick = async event => {
      const b = event.target.closest('[data-action]'); if (!b) return;
      if (b.dataset.action === 'plan-all' || b.dataset.action === 'plan-none') {
        for (const choice of Object.values(this.choices)) { choice.selected = b.dataset.action === 'plan-all'; if (choice.selected) {choice.action = 'add';choice.replaceActivityId = '';} }
        for (const row of form.querySelectorAll('[data-plan-item]')) {
          const choice = this.choices[row.dataset.planItem]; $('[data-plan-selected]', row).checked = choice.selected; $('[data-plan-action]', row).value = choice.action;
        }
        $('[name=acknowledged]', form).checked = false; this.summary();
      }
      if (b.dataset.action === 'plan-reroll') await this.reroll(b.dataset.itemId, b);
    };
    this.summary();
  },
  capture(event) {
    const row = event.target.closest('[data-plan-item]');
    if (row) {
      const choice = this.choices[row.dataset.planItem];
      choice.selected = $('[data-plan-selected]', row).checked; choice.action = $('[data-plan-action]', row).value;
      choice.replaceActivityId = $('[data-plan-target]', row).value; choice.feedback = $('[data-plan-feedback]', row)?.value || '';
      $('#plan-review-form [name=acknowledged]').checked = false;
    }
    this.summary();
  },
  summary() {
    const d = S.draft, form = $('#plan-review-form'); if (!d || !form) return;
    const chosen = [], targets = new Set(); let removed = 0, added = 0, invalid = false;
    for (const item of d.items) {
      const choice = this.choices[item.id], row = $(`[data-plan-item="${item.id}"]`, form);
      $('[data-plan-controls]', row).hidden = !choice.selected;
      $('[data-plan-target-label]', row).hidden = choice.action !== 'replace';
      $('[data-plan-action]', row).disabled = !choice.selected || this.busy;
      $('[data-plan-target]', row).disabled = !choice.selected || this.busy;
      $('[data-plan-selected]', row).disabled = this.busy;
      const feedback = $('[data-plan-feedback]', row); if (feedback) feedback.disabled = this.busy;
      $('[data-action=plan-reroll]', row).disabled = this.busy || item.rerollCount >= (d.source === 'gemini' ? 10 : 4);
      if (!choice.selected) { $('[data-plan-before-after]', row).textContent = 'Bỏ qua mục này; lịch hiện tại giữ nguyên.'; continue; }
      chosen.push(item); added += item.activity.estimatedCost;
      if (choice.action === 'replace') {
        const target = d.targets.find(t => t.id === choice.replaceActivityId && t.canReplace);
        if (!target || targets.has(target.id)) {invalid = true;$('[data-plan-before-after]', row).textContent = 'Chọn một hoạt động có thể thay; mỗi hoạt động chỉ được chọn một lần.';}
        else { targets.add(target.id); removed += target.estimatedCost; $('[data-plan-before-after]', row).textContent = `Trước: ngày ${target.day} ${target.time} — ${target.title} (${money(target.estimatedCost)}). Sau: ngày ${item.activity.day} ${item.activity.time} — ${item.activity.title} (${money(item.activity.estimatedCost)}). Bản cũ sẽ tạm hoãn.`; }
      } else $('[data-plan-before-after]', row).textContent = 'Thêm mới hoạt động này; không thay hoạt động hiện có.';
    }
    const after = d.basePlanned + added - removed;
    $('#plan-selection-summary').textContent = `Đã chọn ${chosen.length}/${d.items.length} gợi ý; thay ${targets.size} hoạt động. Dự kiến sau áp dụng: ${money(d.basePlanned)} → ${money(after)} / ngân sách ${money(d.budget)}.${after > d.budget ? ' Vượt ngân sách: chọn ít mục hơn hoặc thay hoạt động khác.' : ''}`;
    $('[type=submit]', form).disabled = this.busy || !chosen.length || invalid || after > d.budget;
    $('[name=acknowledged]', form).disabled = this.busy;
  },
  async reroll(itemId, trigger) {
    if (this.busy) return;
    const d = S.draft, tripId = S.trip.id, choice = this.choices[itemId]; this.busy = true; this.summary();
    const form = $('#plan-review-form');
    for (const b of form.querySelectorAll('button[data-action^="plan-"]')) b.disabled = true;
    trigger.textContent = 'Đang tạo gợi ý khác…';
    try {
      const next = await api(`/trips/${tripId}/plan/${d.id}/reroll`, 'POST', {revision:d.revision, itemId, feedback:choice.feedback});
      if (S.trip?.id !== tripId || S.draft?.id !== d.id) return;
      S.draft = next; choice.feedback = ''; this.busy = false;
      if (modal.open && $('#plan-review-form')) this.render();
    } catch (error) {
      const box = $('#plan-review-form .form-error'); if (box) {box.textContent = error.message + ' Các lựa chọn hiện có được giữ nguyên.';box.classList.add('visible');} else toast(error.message);
    } finally {
      this.busy = false;
      if (S.draft?.id === d.id && $('#plan-review-form')) {
        for (const b of $('#plan-review-form').querySelectorAll('button[data-action^="plan-"]')) b.disabled = false;
        if (trigger.isConnected) trigger.textContent = 'Gợi ý khác cho mục ' + (d.items.findIndex(i => i.id === itemId) + 1);
        this.summary();
      }
    }
  }
};
