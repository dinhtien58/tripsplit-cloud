import { test, expect } from '@playwright/test';

test('fixed booking, copy, list movement, comparison and explicit apply',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Seed a separate demo via the real authenticated API; all interaction below uses UI.
  let session=await (await page.request.get('/api/session')).json();
  async function request(path,method='GET',data){const r=await page.request.fetch('/api'+path,{method,data,headers:{'X-CSRF-TOKEN':session.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return (await r.text())?r.json():null;}
  await request('/auth/register','POST',{email:`itinerary-${info.project.name}-${crypto.randomUUID()}@example.test`,password:'browser-test-pass-2027',name:'Family demo'});
  session=await request('/session');
  const t=await request('/trips','POST',{name:'Đà Lạt — lịch demo',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:1000000});
  const p='/trips/'+t.id,people=[];
  for(const [name,age] of [['Con',25],['Bố',60],['Mẹ',58]]) people.push((await request(p+'/travelers','POST',{name,age,interests:'Thiên nhiên',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''})).id);
  const base={day:1,time:'09:00',endTime:'10:00',title:'Langbiang — demo',location:'Địa điểm demo chưa xác minh',description:'',reason:'',estimatedCost:100000,participantIds:people,travelMinutes:15,restMinutes:30};
  const flight=await request(p+'/activities','POST',{...base,title:'Chuyến bay đi — demo',time:'06:00',endTime:'08:00',kind:'flight',fixedRole:'arrival',locked:true,bookingInfo:'DEMO-ONLY'});
  const view=await request(p+'/activities','POST',base);
  const station=await request(p+'/activities','POST',{...base,title:'Ga Đà Lạt — demo',time:'11:00',endTime:'12:00'});
  await page.goto('/#trip/'+t.id+'/plan');
  await expect(page.getByRole('heading',{name:'Lịch trình có thể cùng điều chỉnh'})).toBeVisible();
  const card=id=>page.locator(`[data-activity-id="${id}"]`);
  await expect(card(flight.id).getByRole('button',{name:'Xóa',exact:true})).toBeDisabled();
  await expect(card(flight.id).getByText('Đặt chỗ: DEMO-ONLY')).toBeVisible();
  await card(view.id).getByRole('button',{name:'Khóa',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
  await expect(card(view.id).getByRole('button',{name:'Xóa',exact:true})).toBeDisabled();
  await card(view.id).getByRole('button',{name:'Mở khóa',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
  await expect(card(view.id).getByRole('button',{name:'Xóa',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Lịch theo ngày',exact:true}).click();
  await expect(page.locator('.itinerary-calendar').getByText('Ga Đà Lạt — demo',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Timeline',exact:true}).click();
  await card(view.id).getByRole('button',{name:'Sửa',exact:true}).click();
  let form=page.getByRole('dialog');
  await form.getByLabel('Giờ kết thúc',{exact:true}).fill('10:15');
  await form.getByLabel('Ghi chú',{exact:true}).fill('Nghỉ nhiều, giá chỉ là demo');
  await form.getByRole('button',{name:'Lưu thông tin',exact:true}).click();
  await expect(form).not.toBeVisible();
  await expect(card(view.id)).toContainText('75 phút hoạt động');
  await card(flight.id).getByRole('button',{name:'Sao chép',exact:true}).click();
  form=page.getByRole('dialog');
  await form.getByLabel('Ngày thứ',{exact:true}).fill('2');
  await form.getByRole('button',{name:'Tạo bản sao',exact:true}).click();
  await expect(form).not.toBeVisible();
  const copy=page.locator('.activity-card').filter({has:page.getByRole('heading',{name:'Chuyến bay đi — demo (bản sao)',exact:true})});
  await expect(copy).toBeVisible();
  await expect(copy).not.toContainText('DEMO-ONLY');
  await expect(copy.getByRole('button',{name:'Khóa',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Danh sách / sắp xếp',exact:true}).click();
  if(info.project.name==='desktop'){
    const moved=page.waitForResponse(r=>r.url().endsWith('/itinerary/order')&&r.request().method()==='PUT');
    await card(station.id).dragTo(card(view.id));
    expect((await moved).status()).toBe(200);
    await expect(page.locator('.day-column[data-day="1"] .activity-card').nth(1)).toHaveAttribute('data-activity-id',station.id);
  }
  await card(view.id).getByRole('button',{name:'Chuyển ngày',exact:true}).click();
  form=page.getByRole('dialog');await form.getByLabel('Ngày thứ',{exact:true}).fill('2');
  await form.getByRole('button',{name:'Chuyển ngày',exact:true}).click();
  await expect(form).not.toBeVisible();
  await expect(page.locator('.day-column[data-day="2"]').locator(`[data-activity-id="${view.id}"]`)).toBeVisible();
  // Preview is non-mutating; dismiss and reopen before explicit confirmation.
  const before=(await request(p)).itineraryVersion;
  await page.getByRole('button',{name:'So sánh phương án',exact:true}).click();
  form=page.getByRole('dialog');await form.getByRole('combobox',{name:'Phương án',exact:true}).selectOption('family');
  await form.getByRole('button',{name:'Xem trước phương án',exact:true}).click();
  await expect(form.getByRole('heading',{name:'So sánh — lịch chính thức chưa thay đổi'})).toBeVisible();
  expect((await request(p)).itineraryVersion).toBe(before);
  await form.getByRole('button',{name:'Xác nhận dùng phương án',exact:true}).click();
  await expect(form).not.toBeVisible();
  await expect(card(flight.id)).toContainText('06:00 — 08:00');
  await page.reload();await expect(card(flight.id)).toContainText('Đặt chỗ: DEMO-ONLY');
  expect((await request(p)).expenses).toHaveLength(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({path:info.outputPath('itinerary.png'),fullPage:true});
});
