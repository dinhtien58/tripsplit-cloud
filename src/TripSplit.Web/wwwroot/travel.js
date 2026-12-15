"use strict";
const TravelUI = {
  items: [], docs: [],
  select(label, name, values, value = '') {
    return `<label>${esc(label)}<select aria-label="${esc(label)}" name="${name}">${Object.entries(values).map(([k,v]) => `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  },
  async render(kind) {
    const root = $('#trip-content'), id = S.trip.id;
    root.innerHTML = '<p role="status" class="loading">Đang tải…</p>';
    try {
      const data = await api(`/trips/${id}/${kind}`);
      if (S.trip?.id !== id || S.tab !== kind || !root.isConnected) return;
      if (kind === 'checklist') {
        this.items = data.items;
        root.innerHTML = `<div class="section-head"><div><h2>Chuẩn bị cho chuyến đi</h2><p class="muted">${data.completed}/${data.total} đã hoàn thành · Công việc cá nhân chỉ bạn xem được</p></div>${button('+ Công việc', 'travel-task')}</div><progress class="trip-progress" value="${data.completed}" max="${data.total || 1}" aria-label="Tiến độ checklist"></progress><div class="actions spacer">${this.select('Danh sách mẫu', 'template', {family:'Gia đình',friends:'Bạn bè',international:'Nước ngoài',beach:'Du lịch biển',resort:'Nghỉ dưỡng',adventure:'Khám phá'})}${button('Thêm danh sách mẫu','travel-template','secondary')}</div><div class="cards spacer">${data.items.map(i=>`<article class="card"><span class="tag">${i.visibility === 'personal' ? 'CÁ NHÂN' : 'NHÓM'} · ${i.category === 'packing' ? 'HÀNH LÝ' : 'CÔNG VIỆC'}</span><h3 class="spacer">${esc(i.title)}</h3><p>${i.assignedTo ? esc(who(i.assignedTo)) : 'Chưa phân công'}${i.deadline ? ' · Hạn '+date(i.deadline) : ''}</p><p class="small ${!i.completed && i.deadline && i.deadline < new Date().toLocaleDateString('en-CA') ? 'danger-text' : 'muted'}">${i.priority === 'high' ? 'Ưu tiên cao' : i.priority === 'low' ? 'Ưu tiên thấp' : 'Ưu tiên thường'} · ${i.completed ? 'Đã hoàn thành' : 'Chưa hoàn thành'}</p><div class="actions spacer">${button(i.completed?'Đánh dấu chưa xong':'Hoàn thành','travel-toggle','secondary small',`data-id="${i.id}"`)}${button('Sửa','travel-task','secondary small',`data-id="${i.id}"`)}${button('Xóa','travel-delete-task','danger small',`data-id="${i.id}"`)}</div></article>`).join('') || '<p class="empty">Chưa có công việc. Chọn mẫu hoặc tự thêm.</p>'}</div>`;
      } else if (kind === 'wallet') {
        this.docs = data;
        root.innerHTML = `<div class="section-head"><div><h2>Ví hồ sơ du lịch</h2><p class="muted">Hồ sơ chia sẻ với thành viên chuyến đi. PDF, PNG, JPG tối đa 8 MB; file lưu riêng trên máy chủ.</p></div>${button('+ Hồ sơ','travel-doc')}</div><div class="form-row">${field('Tìm hồ sơ','walletSearch','','search')}${this.select('Lọc loại hồ sơ','walletCategory',{'':'Tất cả',...this.categories})}</div><div class="cards spacer" id="wallet-list"></div>`;
        const filter = () => {
          const query = $('[name=walletSearch]').value.toLocaleLowerCase(), category = $('[name=walletCategory]').value;
          $('#wallet-list').innerHTML = data.filter(d=>(!category || d.category===category) && `${d.title} ${d.bookingCode} ${d.notes}`.toLocaleLowerCase().includes(query)).map(d=>`<article class="card"><span class="tag">${esc(this.categories[d.category])} · ${esc(d.paymentStatus)}</span><h3 class="spacer">${esc(d.title)}</h3><p>Mã đặt chỗ: ${esc(d.bookingCode || 'Chưa có')}</p><p class="small">${esc(d.checkIn.replace('T',' '))}${d.checkOut ? ' → '+esc(d.checkOut.replace('T',' ')) : ''}</p><p>${esc(d.notes)}</p>${d.travelerId ? `<p>Người đi: ${esc(who(d.travelerId))}</p>` : ''}${d.hasFile && d.contentType.startsWith('image/') ? `<img loading="lazy" class="wallet-preview" src="/api/trips/${id}/wallet/${d.id}/file" alt="Tài liệu ${esc(d.title)}">` : ''}<div class="actions spacer">${d.hasFile ? `<a class="btn secondary small" href="/api/trips/${id}/wallet/${d.id}/file?download=1">Tải file</a>` : button('Đính kèm file','travel-file','secondary small',`data-id="${d.id}"`)}${button('Sửa','travel-doc','secondary small',`data-id="${d.id}"`)}${button('Xóa','travel-delete-doc','danger small',`data-id="${d.id}"`)}</div></article>`).join('') || '<p class="empty">Chưa có hồ sơ phù hợp.</p>';
        };
        $('[name=walletSearch]').oninput = filter; $('[name=walletCategory]').onchange = filter; filter();
      } else {
        const b=data.budget;
        root.innerHTML = `<div class="section-head"><div><h2>Tổng kết chuyến đi</h2><p class="muted">${data.days} ngày · ${data.members} người · ${data.completedActivities} hoạt động hoàn thành · ${data.visitedPlaces} địa điểm đã đi</p></div><div class="actions"><a class="btn secondary" href="/api/trips/${id}/recap.csv">Xuất CSV</a>${button('In / lưu PDF','travel-print','secondary')}</div></div><div class="stats">${[['Dự kiến',b.planned],['Đã chi',b.actual],['Còn lại / vượt mức',b.remaining],['Chưa thanh toán dự kiến',b.outstanding]].map(([label,v])=>`<div class="stat"><span class="label">${label}</span><strong>${money(v)}</strong></div>`).join('')}</div><p class="hint">${esc(data.distanceSource)}. Số liệu được tính từ sổ chi tiêu; quyết toán không tăng chi phí.</p>${[['Theo ngày',b.days],['Theo thành viên (phần chịu chi)',b.members],['Theo danh mục',b.categories]].map(([title,rows])=>`<div class="card spacer"><h3>${title}</h3><div class="table-scroll"><table><thead><tr><th>Nhóm</th><th>Dự kiến</th><th>Thực tế</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.label)}</td><td>${money(r.planned)}</td><td>${money(r.actual)}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}<div class="card spacer"><h3>Công nợ còn lại</h3>${data.transfers.map(x=>`<p>${esc(x.from)} → ${esc(x.to)}: ${money(x.amount)}</p>`).join('') || '<p>Không còn công nợ.</p>'}</div><div class="card spacer"><h3>Nhật ký từ ghi chú lịch trình</h3>${data.journal.map(j=>`<p><strong>Ngày ${j.day} · ${esc(j.title)}</strong><br>${esc(j.notes)}</p>`).join('') || '<p>Thêm ghi chú trong hoạt động để lưu kỷ niệm.</p>'}</div>`;
      }
    } catch(e) { if(root.isConnected) root.innerHTML=`<p role="alert" class="notice danger">${esc(e.message)}</p>`; }
  },
  categories: {flight:'Vé máy bay',train:'Vé tàu',bus:'Vé xe',hotel:'Khách sạn',restaurant:'Nhà hàng',ticket:'Vé tham quan',other:'Khác'},
  task(id) {
    const i=this.items.find(x=>x.id===id) || {title:'',category:'task',visibility:'shared',assignedTo:'',deadline:'',priority:'normal',completed:false,version:1};
    openModal(id?'Sửa công việc':'Thêm công việc',`<form>${field('Công việc','title',i.title,'text','required maxlength="200"')}${this.select('Loại','category',{task:'Công việc',packing:'Hành lý'},i.category)}${this.select('Hiển thị','visibility',{shared:'Cả nhóm',personal:'Chỉ mình tôi'},i.visibility)}${this.select('Phân công người đi','assignedTo',{'':'Chưa phân công',...Object.fromEntries(S.trip.travelers.map(p=>[p.id,p.name]))},i.assignedTo || '')}<div class="form-row">${field('Deadline','deadline',i.deadline,'date')}${this.select('Ưu tiên','priority',{low:'Thấp',normal:'Thường',high:'Cao'},i.priority)}</div>${end()}`,async f=>{
      const body={...Object.fromEntries(f),assignedTo:f.get('assignedTo') || null,completed:i.completed,version:i.version};
      await api(`/trips/${S.trip.id}/checklist${id?'/'+id:''}`,id?'PUT':'POST',body);modal.close();await this.render('checklist');
    });
  },
  document(id) {
    const d=this.docs.find(x=>x.id===id) || {title:'',category:'other',bookingCode:'',checkIn:'',checkOut:'',paymentStatus:'unpaid',notes:'',version:1};
    const options=items=>({'':'Không liên kết',...Object.fromEntries(items.map(x=>[x.id,x.title||x.name]))});
    openModal(id?'Sửa hồ sơ':'Thêm hồ sơ du lịch',`<form>${field('Tên hồ sơ','title',d.title,'text','required maxlength="200"')}${this.select('Loại hồ sơ','category',this.categories,d.category)}${field('Mã đặt chỗ','bookingCode',d.bookingCode,'text','maxlength="200"')}<div class="form-row">${field('Check-in','checkIn',d.checkIn,'datetime-local')}${field('Check-out','checkOut',d.checkOut,'datetime-local')}</div>${this.select('Thanh toán','paymentStatus',{unpaid:'Chưa thanh toán',deposit:'Đặt cọc',paid:'Đã thanh toán'},d.paymentStatus)}${this.select('Liên kết hoạt động','activityId',options(S.trip.activities),d.activityId)}${this.select('Liên kết người đi','travelerId',options(S.trip.travelers),d.travelerId)}${this.select('Liên kết khoản chi','expenseId',options(S.trip.expenses),d.expenseId)}${area('Ghi chú','notes',d.notes,'maxlength="2000"')}<p class="hint">Trạng thái thanh toán ở đây là ghi chú; không tự tạo giao dịch. Đính kèm file sau khi lưu.</p>${end()}`,async f=>{
      const body={...Object.fromEntries(f),version:d.version};for(const key of ['activityId','travelerId','expenseId'])body[key] ||= null;
      await api(`/trips/${S.trip.id}/wallet${id?'/'+id:''}`,id?'PUT':'POST',body);modal.close();await this.render('wallet');
    },true);
  },
  upload(id) {
    const d=this.docs.find(x=>x.id===id);
    openModal('Đính kèm file riêng tư',`<form><label>File PDF, PNG hoặc JPG<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg" required></label><p class="hint">Tối đa 8 MB. Thành viên có quyền vào chuyến đi được tải tài liệu này.</p>${end('Upload file')}</form>`,async f=>{
      if(f.get('file').size>8*1024*1024)throw Error('File tối đa 8 MB.');
      const r=await fetch(`/api/trips/${S.trip.id}/wallet/${id}/file?version=${d.version}`,{method:'POST',headers:{'X-CSRF-TOKEN':S.session.csrfToken},body:f});
      if(!r.ok)throw Error((await r.json()).error || 'Upload chưa thành công.');
      modal.close();await this.render('wallet');
    });
  }
};
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-action^="travel-"]');if(!b)return;
  try {
    const id=b.dataset.id, p=`/trips/${S.trip.id}`;
    switch(b.dataset.action){
      case 'travel-task':TravelUI.task(id);break;
      case 'travel-doc':TravelUI.document(id);break;
      case 'travel-file':TravelUI.upload(id);break;
      case 'travel-print':window.print();break;
      case 'travel-template':await api(p+'/checklist/templates','POST',{template:$('[name=template]').value});await TravelUI.render('checklist');break;
      case 'travel-toggle':{const i=TravelUI.items.find(x=>x.id===id);await api(p+'/checklist/'+id,'PUT',{...i,completed:!i.completed});await TravelUI.render('checklist');break;}
      case 'travel-delete-task':{const i=TravelUI.items.find(x=>x.id===id);if(confirm('Xóa công việc này?')){await api(p+`/checklist/${id}?version=${i.version}`,'DELETE');await TravelUI.render('checklist');}break;}
      case 'travel-delete-doc':{const d=TravelUI.docs.find(x=>x.id===id);if(confirm('Xóa hồ sơ và file đính kèm?')){await api(p+`/wallet/${id}?version=${d.version}`,'DELETE');await TravelUI.render('wallet');}break;}
    }
  }catch(e){toast(e.message);}
});
