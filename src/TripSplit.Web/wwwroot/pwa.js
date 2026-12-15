"use strict";
let requestedPwaUpdate=false;
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js', {updateViaCache:'none'}).then(reg=>{
    const announce=()=>{if(reg.waiting && navigator.serviceWorker.controller){
      const b=document.createElement('button');b.className='btn secondary small';b.textContent='Cập nhật TripSplit';
      b.onclick=()=>{if(confirm('Tải lại để cập nhật? Hãy lưu các biểu mẫu đang nhập trước.')){requestedPwaUpdate=true;reg.waiting.postMessage('ACTIVATE_UPDATE');}};
      document.querySelector('footer').append(b);
    }};
    reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',announce);});announce();
  }).catch(()=>{});
  let reloading=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(requestedPwaUpdate&&!reloading){reloading=true;location.reload();}});
}
window.addEventListener('beforeinstallprompt',ev=>{
  ev.preventDefault();const b=document.createElement('button');b.className='btn secondary small';b.textContent='Cài TripSplit';
  b.onclick=async()=>{await ev.prompt();await ev.userChoice;b.remove();};document.querySelector('footer').append(b);
});
window.addEventListener('offline',()=>toast('Đang offline. Cần kết nối để xem dữ liệu riêng tư hoặc lưu thay đổi.'));
window.addEventListener('online',()=>toast('Đã có kết nối. Bạn có thể tải lại dữ liệu chuyến đi.'));
