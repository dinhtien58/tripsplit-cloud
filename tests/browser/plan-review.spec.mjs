import {test,expect} from '@playwright/test';

test('Gợi ý AI/Khung selects items, replaces a chosen activity, rerolls one and confirms atomically',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let session=await(await page.request.get('/api/session')).json();
  async function request(path,method='GET',data){const r=await page.request.fetch('/api'+path,{method,data,headers:{'X-CSRF-TOKEN':session.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();}
  await request('/auth/register','POST',{email:`review-${info.project.name}-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),name:'Review demo'});session=await request('/session');
  const trip=await request('/trips','POST',{name:'Review choices demo',destination:'Demo',startDate:'2027-01-01',days:2,budget:1000000}),p='/trips/'+trip.id;
  const person=await request(p+'/travelers','POST',{name:'Demo',age:25,interests:'',pace:'balanced',walkMinutes:30,dietary:'',avoid:''});
  const base={day:1,time:'08:00',endTime:'09:00',title:'Buổi sáng đang có',location:'Demo',description:'',reason:'',estimatedCost:100000,participantIds:[person.id]};
  const original=await request(p+'/activities','POST',base);
  const fixed=await request(p+'/activities','POST',{...base,title:'Mốc khóa',time:'17:00',endTime:'18:00',locked:true});
  await page.goto('/#trip/'+trip.id+'/plan');
  const dialog=page.getByRole('dialog');
  async function generate(){await page.getByRole('button',{name:'Gợi ý AI / khung',exact:true}).click();await dialog.getByRole('button',{name:'Tạo bản xem trước',exact:true}).click();await expect(dialog.getByRole('heading',{name:'Chọn gợi ý — chưa thay đổi lịch'})).toBeVisible();}
  await generate();
  const confirm=()=>dialog.getByRole('button',{name:'Xác nhận áp dụng các mục đã chọn',exact:true});
  await expect(confirm()).toBeDisabled();
  const before=await request(p);
  await dialog.getByLabel('Dùng gợi ý 1',{exact:true}).check();
  await dialog.getByLabel('Dùng gợi ý 2',{exact:true}).check();
  await dialog.getByLabel('Áp dụng gợi ý 2',{exact:true}).selectOption('replace');
  await dialog.getByLabel('Hoạt động thay bởi gợi ý 2',{exact:true}).selectOption(original.id);
  await expect(dialog.getByLabel('Hoạt động thay bởi gợi ý 2',{exact:true}).locator(`option[value="${fixed.id}"]`)).toBeDisabled();
  await expect(dialog.locator('[data-plan-before-after]').nth(1)).toContainText('Buổi sáng đang có');
  const originalThird=await dialog.locator('[data-plan-item] h3').nth(2).textContent();
  const originalFirst=await dialog.locator('[data-plan-item] h3').nth(0).textContent();
  await dialog.getByText('Không thích? Chọn gợi ý khác',{exact:true}).first().click();
  await dialog.getByRole('button',{name:'Gợi ý khác cho mục 1',exact:true}).click();
  await expect(dialog.locator('[data-plan-item] h3').first()).not.toHaveText(originalFirst);
  await expect(dialog.locator('[data-plan-item] h3').nth(2)).toHaveText(originalThird);
  await expect(dialog.getByLabel('Dùng gợi ý 1',{exact:true})).toBeChecked();await expect(dialog.getByLabel('Dùng gợi ý 2',{exact:true})).toBeChecked();
  await expect(dialog.getByLabel('Áp dụng gợi ý 2',{exact:true})).toHaveValue('replace');await expect(dialog.getByLabel('Hoạt động thay bởi gợi ý 2',{exact:true})).toHaveValue(original.id);
  expect((await request(p)).activities).toEqual(before.activities);
  await expect(dialog.locator('#plan-selection-summary')).toContainText('Đã chọn 2/6 gợi ý; thay 1 hoạt động');
  await dialog.locator('[data-plan-item]').nth(1).screenshot({path:info.outputPath('plan-replacement.png')});
  // Failed regeneration keeps the review and all choices; it never silently replaces the provider with rules.
  await page.route('**/plan/*/reroll',r=>r.fulfill({status:422,json:{error:'Gemini tạm thời chưa sẵn sàng (fixture 503). Bản gợi ý được giữ.'}}));
  const preservedFirst=await dialog.locator('[data-plan-item] h3').first().textContent();
  await dialog.getByText('Không thích? Chọn gợi ý khác',{exact:true}).first().click();
  await dialog.getByRole('button',{name:'Gợi ý khác cho mục 1',exact:true}).click();
  await expect(dialog.locator('.form-error')).toContainText('fixture 503');await expect(dialog.locator('[data-plan-item] h3').first()).toHaveText(preservedFirst);
  await expect(dialog.getByLabel('Dùng gợi ý 2',{exact:true})).toBeChecked();
  await page.unroute('**/plan/*/reroll');
  await dialog.getByLabel('Tôi đã rà soát các mục được chọn và các hoạt động sẽ thay.',{exact:true}).check();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  await dialog.screenshot({path:info.outputPath('plan-review.png')});
  await confirm().click();await expect(dialog).not.toBeVisible();
  const after=await request(p);expect(after.activities).toHaveLength(before.activities.length+2);
  expect(after.activities.find(a=>a.id===original.id).status).toBe('deferred');expect(after.activities.find(a=>a.id===fixed.id)).toEqual(before.activities.find(a=>a.id===fixed.id));
  expect(after.expenses).toEqual([]);expect(after.spent).toBe(0);
  await generate();await dialog.getByLabel('Dùng gợi ý 1',{exact:true}).check();await dialog.getByLabel('Tôi đã rà soát các mục được chọn và các hoạt động sẽ thay.',{exact:true}).check();
  await request(p+'/activities','POST',{...base,title:'Concurrent fixture',estimatedCost:0});
  await confirm().click();await expect(dialog.locator('.form-error')).toContainText('dữ liệu chuyến đi đã thay đổi');
  await dialog.getByRole('button',{name:'Đóng',exact:true}).click();expect((await request(p)).activities).toHaveLength(after.activities.length+1);
  expect(errors).toEqual([]);
});
