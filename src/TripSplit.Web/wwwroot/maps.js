"use strict";
const MapsUI = {
  config:null, map:null, overlays:[],
  async render() {
    const root=$('#trip-content'),id=S.trip.id;this.map=null;this.overlays=[];
    root.innerHTML='<p role="status" class="loading">Đang kiểm tra cấu hình bản đồ…</p>';
    try{
      const cfg=await api(`/trips/${id}/maps/config`);if(S.trip?.id!==id || S.tab!=='map' || !root.isConnected)return;this.config=cfg;
      const ready=cfg.serverConfigured&&cfg.browserConfigured;
      root.innerHTML=`<div class="section-head"><div><h2>Bản đồ hành trình</h2><p class="muted">Tìm địa điểm thực tế và xem tuyến đường theo ngày.</p></div></div><p class="notice">${esc(cfg.notice)}</p>${!ready?`<div class="notice warning spacer">Chưa cấu hình ${!cfg.browserConfigured?'Browser Key (Maps JavaScript API)':''}${!cfg.browserConfigured&&!cfg.serverConfigured?' và ':''}${!cfg.serverConfigured?'Server Key (Places API New / Routes API)':''}. Nhập trong cấu hình máy chủ; xem docs/GOOGLE_MAPS_SETUP.md.</div>`:''}<div class="actions spacer">${button('Mở bản đồ Google','maps-load','secondary',ready?'':'disabled')}${TravelUI.select('Ngày bản đồ','mapDay',Object.fromEntries(Array.from({length:S.trip.days},(_,i)=>[i+1,'Ngày '+(i+1)])),'1')}${TravelUI.select('Di chuyển','mapMode',{DRIVE:'Ô tô',WALK:'Đi bộ',BICYCLE:'Xe đạp'},'DRIVE')}${button('Xem tuyến đường','maps-route','secondary',ready?'':'disabled')}${button('So sánh tối ưu','maps-optimize','secondary',ready?'':'disabled')}</div><p class="hint">Mỗi lần xem tuyến gọi Places/Routes; so sánh tối ưu gọi ma trận tối đa 100 phần tử. Giờ mở cửa và giá có thể chưa được Google cung cấp. Không lưu kết quả Google vào bộ nhớ offline.</p><div id="google-map" class="map-canvas spacer" aria-label="Bản đồ Google"><p class="empty">Bấm Mở bản đồ Google để tải. Địa điểm và tọa độ không được tự suy đoán.</p></div><form id="map-search" class="card spacer">${field('Tìm địa điểm, khách sạn, quán ăn…','query','','search','required maxlength="200"')}${TravelUI.select('Gắn địa điểm vào hoạt động','activityId',{'':'Chỉ tìm kiếm',...Object.fromEntries(S.trip.activities.map(a=>[a.id,`Ngày ${a.day} · ${a.title}${a.googlePlaceId?' ✓':''}`]))})}<button class="btn spacer" type="submit" ${ready?'':'disabled'}>Tìm trên Google Maps</button><div class="form-error" role="alert"></div></form><div id="map-result" aria-live="polite"></div>`;
      $('#map-search').onsubmit=ev=>this.search(ev);
    }catch(e){if(root.isConnected)root.innerHTML=`<p role="alert" class="notice danger">${esc(e.message)}</p>`;}
  },
  async load() {
    if(this.map)return;
    if(!this.config?.browserConfigured)throw Error('Chưa cấu hình Browser API Key.');
    if(!window.google?.maps?.importLibrary){
      if(!this.loading)this.loading=new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src=`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(this.config.browserApiKey)}&v=weekly&libraries=geometry&loading=async&callback=tripSplitMapsLoaded`;
        window.tripSplitMapsLoaded=resolve;script.onerror=()=>{this.loading=null;reject(Error('Chưa tải được Google Maps. Kiểm tra kết nối và Browser Key.'));};document.head.append(script);
      });
      await this.loading;
    }
    const {Map}=await google.maps.importLibrary('maps');
    const box=$('#google-map');if(!box)throw Error('Hãy mở lại màn hình bản đồ.');
    box.replaceChildren();this.map=new Map(box,{center:{lat:16,lng:106},zoom:5,mapTypeControl:false,streetViewControl:false});
  },
  clear(){for(const o of this.overlays)o.setMap(null);this.overlays=[];},
  safeUrl(url){try{const u=new URL(url);return u.protocol==='https:'?esc(u.href):'https://maps.google.com/';}catch{return 'https://maps.google.com/';}},
  place(p){return `<h3>${esc(p.name)}</h3><p>${esc(p.address)}</p><p class="small">${p.rating!=null?'Đánh giá: '+p.rating:'Chưa có đánh giá'}${p.priceLevel?' · '+esc(p.priceLevel):''}</p>${p.hours?.length?`<p class="small">${p.hours.map(esc).join('<br>')}</p>`:'<p class="hint">Google chưa cung cấp giờ mở cửa.</p>'}<a class="text-btn" href="${this.safeUrl(p.mapsUrl)}" target="_blank" rel="noopener">Mở trong Google Maps ↗</a>${(p.attributions||[]).map(a=>`<p class="small"><a href="${this.safeUrl(a.providerUri)}" target="_blank" rel="noopener">${esc(a.provider||'Nguồn dữ liệu')}</a></p>`).join('')}`;},
  async search(ev){
    ev.preventDefault();const f=ev.currentTarget,b=$('[type=submit]',f);b.disabled=true;
    const id=S.trip.id,activityId=f.elements.activityId.value;
    try{
      await this.load();const places=await api(`/trips/${id}/maps/search`,'POST',{query:f.elements.query.value});
      if(S.trip?.id!==id || S.tab!=='map')return;
      this.clear();const bounds=new google.maps.LatLngBounds();
      for(const [i,p] of places.entries()){const position={lat:p.lat,lng:p.lng};bounds.extend(position);this.overlays.push(new google.maps.Marker({map:this.map,position,label:String(i+1),title:p.name}));}
      if(places.length)this.map.fitBounds(bounds);
      $('#map-result').innerHTML=`<div class="cards spacer">${places.map((p,i)=>`<article class="card">${this.place(p)}${activityId?button('Liên kết Place ID','maps-link','secondary spacer',`data-index="${i}"`):''}</article>`).join('')||'<p class="empty">Không tìm thấy địa điểm phù hợp.</p>'}</div>`;
      $('#map-result').onclick=async ev=>{const button=ev.target.closest('[data-action=maps-link]');if(!button)return;try{const a=S.trip.activities.find(x=>x.id===activityId);await api(`/trips/${id}/activities/${activityId}/place`,'PUT',{placeId:places[Number(button.dataset.index)].id,version:a.version});await refresh();toast('Đã liên kết Place ID. Tên và địa chỉ Google không được sao chép vào dữ liệu lịch.');}catch(e){toast(e.message);}};
    }catch(e){toast(e.message);}finally{if(b.isConnected)b.disabled=false;}
  },
  async day(optimize=false){
    await this.load();const id=S.trip.id,day=Number($('[name=mapDay]').value),mode=$('[name=mapMode]').value;
    const root=$('#map-result');root.innerHTML='<p role="status">Đang gọi Google Maps…</p>';
    const data=await api(`/trips/${id}/maps/${optimize?'optimize':'day'}`,'POST',{day,mode});
    if(S.trip?.id!==id || S.tab!=='map' || !root.isConnected)return;
    if(optimize){root.innerHTML=`<div class="card spacer"><h3>So sánh phương án — chưa lưu</h3><p>Quãng đường: ${(data.before.distanceMeters/1000).toFixed(1)} → ${(data.after.distanceMeters/1000).toFixed(1)} km</p><p>Di chuyển: ${Math.ceil(data.before.durationSeconds/60)} → ${Math.ceil(data.after.durationSeconds/60)} phút</p><p>Dự kiến: ${money(data.plannedCost)}</p>${data.changes.map(c=>`<p>${esc(c.time)}–${esc(c.endTime)} · ${esc(c.title)} ${c.changed?'(thay đổi)':''}</p>`).join('')}<p class="hint">${esc(data.notice)}</p></div>`;return;}
    this.clear();const bounds=new google.maps.LatLngBounds(),color=['#0c655b','#b75f20','#4b5abe'][day%3];
    data.points.forEach((point,i)=>{const position={lat:point.place.lat,lng:point.place.lng};bounds.extend(position);const marker=new google.maps.Marker({map:this.map,position,label:String(i+1),title:point.title});marker.addListener('click',()=>{const row=$(`#map-point-${i}`);row?.scrollIntoView({behavior:'smooth',block:'center'});});this.overlays.push(marker);});
    if(data.points.length)this.map.fitBounds(bounds);
    if(data.route)this.overlays.push(new google.maps.Polyline({map:this.map,path:google.maps.geometry.encoding.decodePath(data.route.polyline),strokeColor:color,strokeWeight:5}));
    root.innerHTML=`${data.route?`<p class="notice spacer">Google Maps: ${(data.route.distanceMeters/1000).toFixed(1)} km · ${Math.ceil(data.route.durationSeconds/60)} phút di chuyển (không gồm nghỉ / tham quan).</p>`:''}<div class="cards spacer">${data.points.map((p,i)=>`<article class="card" id="map-point-${i}"><p class="tag">${i+1} · ${esc(p.time)} · ${esc(p.title)}</p>${this.place(p.place)}</article>`).join('')}</div>`;
  }
};
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-action]');if(!b)return;try{switch(b.dataset.action){case 'maps-load':await MapsUI.load();break;case 'maps-route':case 'maps-optimize':b.disabled=true;try{await MapsUI.day(b.dataset.action==='maps-optimize');}finally{if(b.isConnected)b.disabled=false;}break;}}catch(e){toast(e.message);}});
