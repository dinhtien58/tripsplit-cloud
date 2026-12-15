import {test,expect} from '@playwright/test';

test('travel checklist, private wallet upload, recap, no-key Maps and public-only PWA',async({page,context},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let s=await(await page.request.get('/api/session')).json();
  async function request(path,method='GET',data){const r=await page.request.fetch('/api'+path,{method,data,headers:{'X-CSRF-TOKEN':s.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();}
  await request('/auth/register','POST',{email:`travel-${info.project.name}-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),name:'Travel demo'});s=await request('/session');
  const t=await request('/trips','POST',{name:'Travel toolkit — demo',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:10000000});
  await page.goto('/#trip/'+t.id+'/checklist');
  await expect(page.getByRole('heading',{name:'Chuẩn bị cho chuyến đi'})).toBeVisible();
  await page.getByRole('button',{name:'+ Công việc',exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.getByLabel('Công việc',{exact:true}).fill('Mang thuốc cho bố');
  await dialog.getByLabel('Hiển thị',{exact:true}).selectOption('personal');
  await dialog.getByRole('button',{name:'Lưu thông tin',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Mang thuốc cho bố'})).toBeVisible();
  await page.getByRole('button',{name:'Hoàn thành',exact:true}).click();await expect(page.getByText('1/1 đã hoàn thành',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Thêm danh sách mẫu',exact:true}).click();await expect(page.getByText('1/4 đã hoàn thành',{exact:false})).toBeVisible();
  await page.getByRole('link',{name:'Ví hồ sơ',exact:true}).click();await page.getByRole('button',{name:'+ Hồ sơ',exact:true}).click();
  await dialog.getByLabel('Tên hồ sơ',{exact:true}).fill('Booking demo');await dialog.getByLabel('Mã đặt chỗ',{exact:true}).fill('DEMO-123');
  await dialog.getByRole('button',{name:'Lưu thông tin',exact:true}).click();await expect(page.getByRole('heading',{name:'Booking demo'})).toBeVisible();
  await page.getByRole('button',{name:'Đính kèm file',exact:true}).click();
  await dialog.getByLabel('File PDF, PNG hoặc JPG',{exact:true}).setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cFcsAAAAASUVORK5CYII=','base64')});
  await dialog.getByRole('button',{name:'Upload file',exact:true}).click();await expect(page.getByRole('link',{name:'Tải file',exact:true})).toBeVisible();
  await page.reload();await expect(page.getByRole('heading',{name:'Booking demo'})).toBeVisible();
  await page.getByRole('link',{name:'Tổng kết',exact:true}).click();await expect(page.getByRole('heading',{name:'Tổng kết chuyến đi'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Xuất CSV'})).toHaveAttribute('href',`/api/trips/${t.id}/recap.csv`);
  await page.getByRole('link',{name:'Bản đồ',exact:true}).click();await expect(page.getByText(/Không cần API key hoặc bật thanh toán Maps/)).toBeVisible();await expect(page.getByRole('button',{name:'Tìm trên Google Maps ↗'})).toBeEnabled();
  await page.evaluate(()=>navigator.serviceWorker.ready);
  const cached=await page.evaluate(async()=>{const all=[];for(const key of await caches.keys()){const c=await caches.open(key);all.push(...(await c.keys()).map(r=>r.url));}return all;});
  expect(cached.some(x=>new URL(x).pathname.startsWith('/api'))).toBe(false);expect(cached.some(x=>x.includes('/icons/icon-192.png'))).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  await page.screenshot({path:info.outputPath('maps-no-key.png'),fullPage:true});
  await context.setOffline(true);await page.reload();await expect(page.getByRole('heading',{name:'Chưa kết nối được máy chủ'})).toBeVisible();
  await expect(page.getByText('DEMO-123')).toHaveCount(0);await context.setOffline(false);await page.reload();
  expect(errors).toEqual([]);
});
