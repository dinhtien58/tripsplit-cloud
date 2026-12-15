"use strict";
const ImportUI = {
  draft: null, tripId: null, accountId: null, busy: false, files: [], thumbs: new WeakMap(),
  types: { unknown: 'Chưa rõ — cần làm rõ', activity: 'Hoạt động / lịch trình', expense: 'Đã chi / ứng trả khoản chi', costPlan: 'Dự kiến / chưa thanh toán', settlement: 'Trả lại công nợ' },
  isImage(file) { return /\.(png|jpe?g|webp)$/i.test(file?.name || ''); },
  formatSize(bytes) { return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB'; },
  syncFileInput() {
    const input = $('#import-source input[name="file"]'); if (!input) return;
    try { const dt = new DataTransfer(); for (const file of this.files) dt.items.add(file); input.files = dt.files; } catch { }
  },
  loadThumb(file, img) {
    const cached = this.thumbs.get(file);
    if (cached) { img.src = cached; return; }
    if (!file.size || file.size > 8 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') { this.thumbs.set(file, reader.result); if (img.isConnected) img.src = reader.result; } };
    reader.readAsDataURL(file);
  },
  renderFiles() {
    const box = $('#import-files'); if (!box) return;
    if (!this.files.length) { box.hidden = true; box.innerHTML = ''; return; }
    const allImages = this.files.every(f => this.isImage(f));
    const total = this.files.reduce((sum, f) => sum + f.size, 0);
    const overCount = allImages && this.files.length > 5;
    const overBatch = allImages && total > 16 * 1024 * 1024;
    const summary = allImages
      ? `Đã chọn ${this.files.length}/5 ảnh · ${this.formatSize(total)} / 16 MB`
      : `Đã chọn 1 file · ${this.formatSize(total)}`;
    box.hidden = false;
    box.innerHTML = `<div class="import-files-head"><span class="small ${overCount || overBatch ? 'danger-text' : 'muted'}">${esc(summary)}</span><div class="actions">${allImages && this.files.length < 5 ? '<button type="button" class="btn secondary small" data-file-action="add-images">+ Thêm ảnh</button>' : ''}<button type="button" class="btn secondary small" data-file-action="clear">Xóa danh sách</button></div></div><ul class="import-file-list">${this.files.map((file, i) => `<li class="import-file-item">${this.isImage(file) ? `<img class="import-thumb" data-thumb="${i}" alt="">` : '<span class="import-thumb import-file-icon" aria-hidden="true">FILE</span>'}<div class="import-file-meta"><div class="import-file-title">${allImages ? `<span class="tag">Ảnh ${i + 1}</span> ` : ''}<strong>${esc(file.name)}</strong></div><div class="small ${file.size > 8 * 1024 * 1024 ? 'danger-text' : 'muted'}">${this.formatSize(file.size)}${file.size > 8 * 1024 * 1024 ? ' · Vượt giới hạn 8 MB' : ''}</div></div><div class="actions">${allImages && this.files.length > 1 ? `<button type="button" class="btn secondary small" data-file-action="up" data-index="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Đưa ảnh ${i + 1} lên">↑</button><button type="button" class="btn secondary small" data-file-action="down" data-index="${i}" ${i === this.files.length - 1 ? 'disabled' : ''} aria-label="Đưa ảnh ${i + 1} xuống">↓</button>` : ''}<button type="button" class="btn secondary small" data-file-action="remove" data-index="${i}" aria-label="Bỏ ${esc(file.name)}">×</button></div></li>`).join('')}</ul>`;
    this.files.forEach((file, i) => { if (this.isImage(file)) { const img = box.querySelector(`img[data-thumb="${i}"]`); if (img) this.loadThumb(file, img); } });
  },
  render() {
    if (this.tripId !== S.trip.id || this.accountId !== S.session.user?.id) { this.draft = null; this.files = []; this.tripId = S.trip.id; this.accountId = S.session.user?.id; }
    const root = $('#trip-content');
    root.innerHTML = `<div class="section-head"><div><h2>Đưa kế hoạch của bạn vào TripSplit</h2><p class="muted">Excel bố cục tự do, một hoặc nhiều ảnh lịch trình, PDF hoặc câu gõ tự nhiên. Không cần tải mẫu hay đặt tên cột theo quy định.</p></div></div><div class="notice warning">AI có thể đọc sai, nhất là ảnh mờ và số tiền. Chỉ các dòng bạn rà soát, chọn và xác nhận mới được ghi. Dự kiến không tự biến thành khoản đã chi.</div><form id="import-source" class="card spacer"><label>File lịch trình hoặc chi tiêu<input type="file" name="file" multiple accept=".xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.pdf"></label><p class="hint">Có thể chọn tối đa 5 ảnh (PNG/JPG/WEBP) cùng lúc, mỗi ảnh tối đa 8 MB, tổng 16 MB; hoặc dùng nút “+ Thêm ảnh” để ghép thêm ảnh từ thư mục khác. Excel/PDF: một file tối đa 8 MB. Excel: XLSX không mã hóa, tối đa 20 sheet / 5.000 ô / 100.000 ký tự; CSV/TXT dùng UTF-8. Không yêu cầu bố cục chuẩn. XLS cũ cần lưu lại thành XLSX.</p><div id="import-files" class="import-files" hidden></div><label>Hoặc viết theo cách của bạn<textarea name="text" maxlength="20000" rows="4" placeholder="Ngày 1, 9h tham quan ga Đà Lạt. An đã trả 1 triệu 2 tiền phòng, chia đều cho An, Bình, Chi…"></textarea></label><p class="hint">Chọn file/ảnh hoặc nhập câu, mỗi lần một nguồn. “An ứng 2 triệu” chưa đủ rõ là góp quỹ hay đã trả khoản nào; AI cần làm rõ.</p><label class="check"><input type="checkbox" name="consent" required>Tôi đồng ý gửi nội dung nguồn và tên/ID người đi của chuyến này tới Google Gemini để đọc.</label><div class="form-error" role="alert"></div><button class="btn spacer" type="submit" ${!S.session.aiConfigured ? 'disabled' : ''}>${S.session.aiConfigured ? 'Đọc bằng AI → xem trước' : 'Chưa cấu hình Gemini trên máy chủ'}</button><p class="hint">Không lưu file gốc lên thư mục public; bản xem trước riêng tư có hiệu lực 24 giờ. Đọc AI có thể phát sinh usage theo tài khoản Google.</p></form><div id="import-progress" role="status" aria-live="polite"></div><section id="import-review" aria-live="polite"></section>`;
    const form = $('#import-source'), fileInput = form.elements.file, filesBox = $('#import-files');
    fileInput.addEventListener('change', () => { this.files = [...fileInput.files]; this.renderFiles(); });
    filesBox.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-file-action]'); if (!btn) return;
      const action = btn.dataset.fileAction, idx = Number(btn.dataset.index);
      if (action === 'add-images') {
        const picker = document.createElement('input');
        picker.type = 'file'; picker.accept = '.png,.jpg,.jpeg,.webp'; picker.multiple = true;
        picker.addEventListener('change', () => {
          const picked = [...picker.files]; if (!picked.length) return;
          this.files = this.files.some(f => !this.isImage(f)) ? picked : [...this.files, ...picked];
          this.syncFileInput(); this.renderFiles();
        });
        picker.click();
        return;
      }
      if (action === 'clear') { this.files = []; }
      else if (action === 'remove' && !Number.isNaN(idx)) { this.files.splice(idx, 1); }
      else if (action === 'up' && idx > 0) { [this.files[idx - 1], this.files[idx]] = [this.files[idx], this.files[idx - 1]]; }
      else if (action === 'down' && idx >= 0 && idx < this.files.length - 1) { [this.files[idx + 1], this.files[idx]] = [this.files[idx], this.files[idx + 1]]; }
      this.syncFileInput(); this.renderFiles();
    });
    this.syncFileInput(); this.renderFiles();
    form.addEventListener('submit', ev => this.read(ev));
    if (this.draft) this.review();
  },
  async read(ev) {
    ev.preventDefault(); if (this.busy) return;
    const form = ev.currentTarget, files = this.files.length ? [...this.files] : [...form.elements.file.files], text = form.elements.text.value.trim(), error = $('.form-error', form), button = $('[type=submit]', form);
    error.classList.remove('visible');
    try {
      if (Boolean(files.length) === Boolean(text)) throw Error('Hãy chọn file/ảnh hoặc nhập nội dung, không dùng cả hai trong một lần.');
      if (files.some(file => file.size > 8 * 1024 * 1024)) throw Error('File lớn hơn 8 MB. Hãy chia nhỏ hoặc giảm kích thước ảnh.');
      if (files.length > 5 || files.reduce((sum, file) => sum + file.size, 0) > 16 * 1024 * 1024) throw Error('Tối đa 5 ảnh mỗi lần, tổng tối đa 16 MB.');
      if (files.length > 1 && files.some(file => !this.isImage(file))) throw Error('Chỉ chọn nhiều ảnh (PNG, JPG, WEBP); Excel hoặc PDF nhập riêng từng file.');
      const tripId = S.trip.id, accountId = S.session.user?.id; this.draft = null; $('#import-review').innerHTML = ''; this.busy = true; button.disabled = true; $('#import-progress').innerHTML = '<div class="loading">AI đang đọc và đối chiếu… Chưa ghi lịch hoặc tiền vào chuyến đi.</div>';
      let response;
      const headers = { 'X-CSRF-TOKEN': S.session.csrfToken };
      if (files.length) { const body = new FormData(); body.set('consent', 'true'); for (const file of files) body.append('file', file); response = await fetch(`/api/trips/${tripId}/imports/preview`, { method: 'POST', headers, body }); }
      else response = await fetch(`/api/trips/${tripId}/imports/preview`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, consent: true }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw Error(data?.error || 'Chưa đọc được nguồn. Hãy thử lại với file rõ hơn.');
      if (S.trip?.id !== tripId || S.tab !== 'import' || S.session.user?.id !== accountId) return;
      this.draft = data; this.review(); $('#import-progress').textContent = 'Đã đọc xong. Hãy đối chiếu với nguồn trước khi xác nhận.';
    } catch (e) { if (error.isConnected) { error.textContent = e instanceof TypeError ? 'Không kết nối được tới máy chủ (mất mạng, máy chủ đang khởi động lại, hoặc yêu cầu bị ngắt). Hãy kiểm tra kết nối, tải lại trang rồi thử lại.' : e.message; error.classList.add('visible'); } if ($('#import-progress')) $('#import-progress').textContent = 'Chưa nhập dữ liệu nào vào chuyến đi.'; }
    finally { this.busy = false; if (button.isConnected) button.disabled = !S.session.aiConfigured; const current = $('#import-source [type=submit]'); if (current) current.disabled = !S.session.aiConfigured; }
  },
  select(label, name, options, value) { return `<label>${esc(label)}<select aria-label="${esc(label)}" name="${name}">${Object.entries(options).map(([k, v]) => `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`; },
  row(entry, index) {
    const r = entry.item, p = `row-${index}-`, people = Object.fromEntries(S.trip.travelers.map(p => [p.id, p.name])), optional = { '': 'Chưa xác định', ...people };
    return `<details class="card import-row spacer" ${index === 0 || r.needsReview || entry.errors.length ? 'open' : ''} data-row="${index}"><summary><strong>${index + 1}. ${esc(r.title || 'Dòng chưa rõ nội dung')}</strong> <span class="tag">${esc(this.types[r.type] || this.types.unknown)}</span></summary><div class="spacer"><label class="check"><input type="checkbox" name="${p}selected" ${r.selected && !entry.possibleDuplicate ? 'checked' : ''}>Nhập dòng ${index + 1} sau khi đã rà soát</label>${r.needsReview ? '<p class="notice warning">AI đánh dấu cần kiểm tra/làm rõ. Bạn có thể sửa các trường bên dưới rồi chọn nhập.</p>' : ''}${entry.errors.map(e => `<p class="notice warning">${esc(e)}</p>`).join('')}${entry.possibleDuplicate ? '<p class="notice danger">Có dòng tương tự đã lưu. Chỉ chọn nếu đây thực sự là một hoạt động/giao dịch khác.</p>' : ''}<blockquote class="source-evidence">Nguồn AI đọc: ${esc(r.evidence || 'Chưa có trích dẫn; cần đối chiếu trực tiếp với file gốc.')}</blockquote>${this.select('Loại dữ liệu', p + 'type', this.types, r.type)}${field('Nội dung', p + 'title', r.title, 'text', 'maxlength="200"')}<div class="form-row">${field('Ngày thứ trong chuyến', p + 'day', r.day ?? '', 'number', `min="1" max="${S.trip.days}" step="1"`)}${this.select('Danh mục', p + 'category', { '': 'Chưa xác định', ...BudgetUI.categories }, r.category)}</div><div class="import-activity" ${r.type === 'activity' ? '' : 'hidden'}><div class="form-row">${field('Giờ bắt đầu', p + 'time', r.time, 'time')}${field('Giờ kết thúc (nếu có)', p + 'endTime', r.endTime, 'time')}</div>${field('Địa điểm', p + 'location', r.location, 'text', 'maxlength="300"')}</div><div class="form-row">${field('Số tiền VND — hoạt động là dự kiến, có thể để trống', p + 'amount', r.amount ?? '', 'number', 'min="0" max="1000000000000" step="1"')}${this.select('Đơn vị tiền', p + 'currency', { '': 'Chưa xác định', VND: 'VND — tôi đã kiểm tra' }, r.currency)}</div><div class="import-expense" ${r.type === 'expense' ? '' : 'hidden'}>${this.select('Người ứng trả', p + 'paidBy', optional, r.paidBy)}</div><div class="import-settlement" ${r.type === 'settlement' ? '' : 'hidden'}><div class="form-row">${this.select('Người trả lại', p + 'fromId', optional, r.fromId)}${this.select('Người nhận lại', p + 'toId', optional, r.toId)}</div><p class="hint">Chỉ ghi công nợ, không tăng chi phí; không được vượt công nợ hiện tại.</p></div><div class="import-participants" ${r.type === 'settlement' ? 'hidden' : ''}><div class="import-scope" ${r.type === 'activity' ? 'hidden' : ''}>${this.select('Khoản chung / cá nhân', p + 'scope', { shared: 'Chung', personal: 'Cá nhân' }, r.scope)}</div><fieldset><legend>Người chịu chi phí / tham gia</legend>${S.trip.travelers.map(person => `<label class="check"><input type="checkbox" name="${p}participants" value="${person.id}" ${r.participantIds.includes(person.id) ? 'checked' : ''}>${esc(person.name)}</label>`).join('')}</fieldset><details class="import-shares" ${r.type === 'expense' ? '' : 'hidden'} ${r.customShares ? 'open' : ''}><summary>Chia không đều (chỉ dùng cho khoản đã chi)</summary><label class="check"><input type="checkbox" name="${p}custom" ${r.customShares ? 'checked' : ''}>Dùng phần tiền riêng; tổng phải bằng số tiền khoản chi</label>${S.trip.travelers.map(person => field(person.name + ' (VND)', p + 'share-' + person.id, r.customShares?.[person.id] ?? 0, 'number', 'min="0" max="1000000000000" step="1"')).join('')}</details></div>${area('Ghi chú / điều cần xác nhận', p + 'notes', r.notes, 'maxlength="1000"')}</div></details>`;
  },
  review() {
    const d = this.draft, root = $('#import-review'); if (!root) return;
    root.innerHTML = `<div class="section-head spacer"><div><h3>Bản xem trước — chưa ghi vào chuyến đi</h3><p class="muted">${esc(d.sourceName)} · ${d.items.length} dòng · Gemini</p></div></div>${d.warnings.map(w => `<div class="notice warning spacer">${esc(w)}</div>`).join('')}${d.applied ? '<p class="notice">Nguồn này đã được nhập. Không tự nhập lặp.</p>' : `<form id="import-confirm">${d.items.map((entry, i) => this.row(entry, i)).join('')}<label class="check spacer"><input type="checkbox" name="acknowledged" required>Tôi đã đối chiếu nguồn, kiểm tra ngày/giờ, người và số tiền của các dòng đã chọn. Chỉ ghi các dòng này.</label><div class="form-error" role="alert"></div><div class="actions spacer"><button class="btn" type="submit">Xác nhận nhập các dòng đã chọn</button>${button('Bỏ bản xem trước', 'import-discard', 'secondary')}</div></form>`}`;
    const form = $('#import-confirm'); if (!form) return; const toggleRow = row => { const selected = row.querySelector('input[name$="-selected"]'); row.querySelectorAll('input,select,textarea').forEach(control => { if (control !== selected) control.disabled = !selected.checked; }); }; form.querySelectorAll('[data-row]').forEach(toggleRow); form.addEventListener('change', ev => { if (ev.target.name?.endsWith('-selected')) toggleRow(ev.target.closest('[data-row]')); });
    form.addEventListener('change', ev => { if (!ev.target.name?.endsWith('-type')) return; const row = ev.target.closest('[data-row]'), type = ev.target.value; $('.import-activity', row).hidden = type !== 'activity'; $('.import-expense', row).hidden = type !== 'expense'; $('.import-settlement', row).hidden = type !== 'settlement'; $('.import-participants', row).hidden = type === 'settlement'; $('.import-shares', row).hidden = type !== 'expense'; $('.import-scope', row).hidden = type === 'activity'; row.querySelector('input[name$="-amount"]').parentElement.firstChild.textContent = type === 'activity' ? 'Chi phí dự kiến (VND, có thể để trống)' : 'Số tiền (VND)'; });
    form.addEventListener('submit', ev => this.apply(ev));
  },
  async apply(ev) {
    ev.preventDefault(); const tripId = S.trip.id, accountId = S.session.user?.id, form = ev.currentTarget, f = new FormData(form), error = $('.form-error', form), submit = $('[type=submit]', form); submit.disabled = true; error.classList.remove('visible');
    try {
      const items = this.draft.items.map(({ item: r }, i) => { const p = `row-${i}-`, participants = f.getAll(p + 'participants'); return { ...r, selected: f.has(p + 'selected'), type: f.get(p + 'type'), title: f.get(p + 'title'), day: f.get(p + 'day') ? Number(f.get(p + 'day')) : null, time: f.get(p + 'time'), endTime: f.get(p + 'endTime'), location: f.get(p + 'location'), amount: f.get(p + 'amount') !== '' ? Number(f.get(p + 'amount')) : null, currency: f.get(p + 'currency'), category: f.get(p + 'category'), scope: f.get(p + 'scope'), participantIds: participants, paidBy: f.get(p + 'paidBy'), fromId: f.get(p + 'fromId'), toId: f.get(p + 'toId'), customShares: f.has(p + 'custom') ? Object.fromEntries(participants.map(id => [id, Number(f.get(p + 'share-' + id))])) : null, notes: f.get(p + 'notes') }; });
      const result = await api(`/trips/${tripId}/imports/${this.draft.id}/apply`, 'POST', { acknowledged: f.has('acknowledged'), items });
      if (S.trip?.id !== tripId || S.tab !== 'import' || S.session.user?.id !== accountId) return; this.draft = null; this.files = []; await refresh(); $('#import-progress').innerHTML = `<div class="notice">Đã nhập ${result.count} dòng: ${result.activities} hoạt động, ${result.expenses} khoản đã chi, ${result.costPlans} dự kiến, ${result.settlements} trả công nợ. <a href="#trip/${S.trip.id}/plan">Xem lịch</a> · <a href="#trip/${S.trip.id}/money">Xem chi tiêu</a></div>`;
    } catch (e) { error.textContent = e.message; error.classList.add('visible'); }
    finally { if (submit.isConnected) submit.disabled = false; }
  }
};
document.addEventListener('click', ev => { const action = ev.target.closest('[data-action]')?.dataset.action; if (action === 'import-discard') { ImportUI.draft = null; ImportUI.files = []; ImportUI.render(); } if (action === 'logout') { ImportUI.draft = null; ImportUI.files = []; ImportUI.tripId = null; } });
