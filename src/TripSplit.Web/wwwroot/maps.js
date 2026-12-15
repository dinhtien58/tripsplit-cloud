"use strict";

// Build links locally. No SDK, geocoding or route request is sent from TripSplit.
const MapsLinks = {
  url(action, parameters) {
    const url = new URL(`https://www.google.com/maps/${action}/`);
    url.searchParams.set('api', '1');
    for (const [key, value] of Object.entries(parameters)) if (value) url.searchParams.set(key, value);
    if (url.href.length > 2048) throw Error('Địa chỉ quá dài để mở Google Maps. Hãy rút gọn địa điểm trong lịch trình.');
    return url.href;
  },
  point(activity) {
    const placeId = /^[A-Za-z0-9_-]{1,255}$/.test(activity.googlePlaceId || '') ? activity.googlePlaceId : '';
    const query = (activity.location || '').trim() || (placeId ? activity.title.trim() : '');
    return query ? { query, placeId } : null;
  },
  search(query, placeId = '') {
    if (!query.trim()) throw Error('Nhập địa điểm muốn tìm.');
    return this.url('search', { query: query.trim(), query_place_id: placeId });
  },
  directions(activities, mode) {
    if (activities.length < 2 || activities.length > 5) throw Error('Một tuyến gồm 2–5 điểm. Với ngày dài hơn, hãy mở từng chặng.');
    const points = activities.map(a => this.point(a));
    if (points.some(p => !p)) throw Error('Bổ sung địa điểm cho các hoạt động trước khi mở tuyến đường.');
    const travelmode = { DRIVE: 'driving', WALK: 'walking', BICYCLE: 'bicycling' }[mode];
    if (!travelmode) throw Error('Chế độ di chuyển không hợp lệ.');
    // A pipe separates waypoints in Maps URLs, so don't let an address introduce an extra stop.
    const address = p => p.query.replaceAll('|', ' ');
    const middle = points.slice(1, -1);
    return this.url('dir', {
      origin: address(points[0]), origin_place_id: points[0].placeId,
      destination: address(points.at(-1)), destination_place_id: points.at(-1).placeId,
      travelmode, waypoints: middle.map(address).join('|'),
      waypoint_place_ids: middle.length && middle.every(p => p.placeId) ? middle.map(p => p.placeId).join('|') : ''
    });
  },
  day(trip, day) {
    return trip.activities.filter(a => a.day === day && !['cancelled', 'deferred'].includes(a.status))
      .sort((a, b) => a.time.localeCompare(b.time) || (a.sortOrder || 0) - (b.sortOrder || 0));
  }
};

const MapsUI = {
  link(label, url, cls = 'secondary') {
    return `<a class="btn ${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
  },
  render() {
    const trip = S.trip;
    $('#trip-content').innerHTML = `<div class="section-head"><div><h2>Bản đồ hành trình</h2><p class="muted">Mở địa điểm và chỉ đường bên Google Maps.</p></div></div>
      <p class="notice">Không cần API key hoặc bật thanh toán Maps. Chỉ gửi địa điểm sang Google Maps khi bạn mở liên kết.</p>
      <form id="map-search" class="card spacer">
        ${field('Tìm địa điểm, khách sạn, quán ăn…', 'query', trip.destination, 'search', 'required maxlength="200"')}
        <button class="btn spacer" type="submit">Tìm trên Google Maps ↗</button>
      </form>
      <div class="actions spacer">${TravelUI.select('Ngày bản đồ', 'mapDay', Object.fromEntries(Array.from({length:trip.days}, (_, i) => [i + 1, 'Ngày ' + (i + 1)])), '1')}${TravelUI.select('Di chuyển', 'mapMode', {DRIVE:'Ô tô', WALK:'Đi bộ', BICYCLE:'Xe đạp'}, 'DRIVE')}</div>
      <p class="hint">Tuyến giữ thứ tự giờ trong lịch. Xem khoảng cách, thời gian và kiểm tra đúng địa điểm trên Google Maps; kết quả không tự cập nhật vào lịch.</p>
      <div id="map-day-details" aria-live="polite"></div>`;
    $('#map-search').onsubmit = event => {
      event.preventDefault();
      const query = event.currentTarget.elements.query;
      try { window.open(MapsLinks.search(query.value), '_blank', 'noopener,noreferrer'); }
      catch (error) { query.setCustomValidity(error.message); query.reportValidity(); }
    };
    $('#map-search [name=query]').oninput = event => event.target.setCustomValidity('');
    $('[name=mapDay]').onchange = () => this.renderDay();
    $('[name=mapMode]').onchange = () => this.renderDay();
    this.renderDay();
  },
  renderDay() {
    const day = Number($('[name=mapDay]').value), mode = $('[name=mapMode]').value;
    const activities = MapsLinks.day(S.trip, day);
    const route = (points, label) => {
      try { return this.link(label, MapsLinks.directions(points, mode)); }
      catch (error) { return `<p class="hint">${esc(error.message)}</p>`; }
    };
    $('#map-day-details').innerHTML = activities.length ? `
      <section class="card spacer"><h3>Ngày ${day} · ${activities.length} hoạt động</h3>
        ${activities.length >= 2 && activities.length <= 5 ? route(activities, 'Chỉ đường cả ngày') : ''}
        ${activities.length > 5 ? '<p class="hint">Ngày có hơn 5 điểm. Mở từng chặng bên dưới để giữ đủ các điểm trên điện thoại.</p>' : ''}
        <p class="hint">Google Maps có thể không hỗ trợ điểm dừng trung gian trên một số thiết bị. Các liên kết từng chặng luôn có bên dưới.</p>
      </section>
      <div class="cards spacer">${activities.map((activity, index) => {
        const point = MapsLinks.point(activity);
        let placeLink = '<p class="notice warning">Chưa có địa điểm. Bấm Sửa hoạt động để bổ sung.</p>';
        if (point) {
          try { placeLink = this.link('Xem địa điểm', MapsLinks.search(point.query, point.placeId), 'secondary small'); }
          catch (error) { placeLink = `<p class="notice warning">${esc(error.message)}</p>`; }
        }
        return `<article class="card" data-map-activity="${esc(activity.id)}"><p class="tag">${index + 1} · ${esc(activity.time)}</p><h3>${esc(activity.title)}</h3><p>${esc(activity.location || 'Chưa có địa điểm')}</p>
          <div class="actions">${placeLink}${button('Sửa hoạt động', 'activity', 'secondary small', `data-id="${esc(activity.id)}"`)}</div>
          ${index < activities.length - 1 ? `<div class="spacer"><p class="small">Tiếp theo: ${esc(activities[index + 1].title)}</p>${route([activity, activities[index + 1]], 'Chỉ đường chặng ' + (index + 1))}</div>` : ''}</article>`;
      }).join('')}</div>` : '<div class="empty spacer"><h3>Ngày này chưa có hoạt động</h3><p>Thêm địa điểm trong lịch trình để mở chỉ đường.</p></div>';
  }
};
