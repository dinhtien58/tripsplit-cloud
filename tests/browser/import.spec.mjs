import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {seedImport} from '../import-fixture.mjs';

test('free-layout import review edits, excludes uncertain row and confirms exact expense',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let session=await (await page.request.get('/api/session')).json();
  async function request(path,method='GET',data){const r=await page.request.fetch('/api'+path,{method,data,headers:{'X-CSRF-TOKEN':session.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();}
  await request('/auth/register','POST',{email:`import-${info.project.name}-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),name:'Import demo'});session=await request('/session');
  const trip=await request('/trips','POST',{name:'Nhập lịch tự do — demo',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:5000000}),p='/trips/'+trip.id;
  const people=[];for(const name of ['An','Bình','Chi'])people.push((await request(p+'/travelers','POST',{name,age:25,interests:'Rest',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''})).id);
  const extraction={items:[
    {id:'r1',type:'activity',title:'Ga Đà Lạt',day:1,time:'09:00',endTime:'10:00',location:'Chưa xác minh — demo',amount:null,currency:'',category:'activities',participantIds:people,selected:true,needsReview:false,evidence:'Sáng ngày 1 lúc 9h tham quan ga'},
    {id:'r2',type:'expense',title:'Tiền phòng',day:1,amount:1200000,currency:'VND',category:'lodging',scope:'shared',participantIds:people,paidBy:people[0],selected:true,needsReview:false,evidence:'An đã trả 1 triệu 2 tiền phòng, chia ba người'},
    {id:'r3',type:'unknown',title:'Khoản chưa rõ',day:99,amount:-10,selected:false,needsReview:true,evidence:'Ứng tiền ???',participantIds:[]}
  ],warnings:['Đây là dữ liệu giả lập để kiểm thử giao diện, không phải bằng chứng OCR thật.']};
  const {data}=JSON.parse(readFileSync(resolve(import.meta.dirname,'../../.tools/browser-data.json'),'utf8'));
  const draft=seedImport(data,trip.id,session.user.id,extraction);const preview=await request(p+'/imports/'+draft.id);
  await page.route('**/api/session',async route=>{const response=await route.fetch();const body=await response.json();await route.fulfill({response,json:{...body,aiConfigured:true}});});
  let received=false;
  await page.route('**/imports/preview',async route=>{
    const body=route.request().postData()||'';received=body.includes('free-layout.csv')&&body.includes('consent');
    await route.fulfill({json:preview,headers:{'Cache-Control':'no-store'}});
  });
  await page.goto('/#trip/'+trip.id+'/import');
  await expect(page.getByRole('heading',{name:'Đưa kế hoạch của bạn vào TripSplit'})).toBeVisible();
  await page.getByLabel('File lịch trình hoặc chi tiêu',{exact:true}).setInputFiles({name:'free-layout.csv',mimeType:'text/csv',buffer:Buffer.from('No standard header\n1/1/2027 9h: station\nAn paid hotel 1200000 VND')});
  await page.getByRole('button',{name:'Đọc bằng AI → xem trước',exact:true}).click();
  expect(received).toBe(false); // Browser required consent prevents submission.
  await page.getByLabel('Tôi đồng ý gửi nội dung nguồn và tên/ID người đi của chuyến này tới Google Gemini để đọc.',{exact:true}).check();
  await page.getByRole('button',{name:'Đọc bằng AI → xem trước',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Bản xem trước — chưa ghi vào chuyến đi'})).toBeVisible();expect(received).toBe(true);
  expect((await request(p)).expenses).toHaveLength(0);
  const row=i=>page.locator(`[data-row="${i}"]`);
  await expect(row(1).getByLabel('Nội dung',{exact:true})).toHaveValue('Tiền phòng');
  await expect(row(2).getByRole('checkbox',{name:'Nhập dòng 3 sau khi đã rà soát'})).not.toBeChecked();
  await row(0).getByLabel('Nội dung',{exact:true}).fill('Ga Đà Lạt — đã đối chiếu');
  await row(0).getByLabel('Loại dữ liệu',{exact:true}).selectOption('expense');
  await row(0).getByLabel('Loại dữ liệu',{exact:true}).selectOption('activity');
  await page.screenshot({path:info.outputPath('import-review.png'),fullPage:true});
  await page.getByLabel('Tôi đã đối chiếu nguồn, kiểm tra ngày/giờ, người và số tiền của các dòng đã chọn. Chỉ ghi các dòng này.',{exact:true}).check();
  await page.getByRole('button',{name:'Xác nhận nhập các dòng đã chọn',exact:true}).click();
  await expect(page.getByText(/Đã nhập 2 dòng:/)).toBeVisible();
  const official=await request(p);expect(official.expenses[0].amount).toBe(1200000);expect(official.expenses[0].shares.map(s=>s.amount)).toEqual([400000,400000,400000]);expect(official.activities[0].title).toBe('Ga Đà Lạt — đã đối chiếu');
  await page.reload();await expect(page.getByRole('heading',{name:'Đưa kế hoạch của bạn vào TripSplit'})).toBeVisible();
  expect((await request(p)).expenses).toHaveLength(1);expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  await page.screenshot({path:info.outputPath('import.png'),fullPage:true});
});

test('multi-image import allows selecting, adding, reordering and uploading multiple images',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let session=await (await page.request.get('/api/session')).json();
  async function request(path,method='GET',data){const r=await page.request.fetch('/api'+path,{method,data,headers:{'X-CSRF-TOKEN':session.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();}
  await request('/auth/register','POST',{email:`import-multi-${info.project.name}-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),name:'Multi image demo'});session=await request('/session');
  const trip=await request('/trips','POST',{name:'Nhiều ảnh Đà Lạt',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:5000000}),p='/trips/'+trip.id;
  const pid=(await request(p+'/travelers','POST',{name:'An',age:25,interests:'Rest',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''})).id;
  const extraction={items:[{id:'r1',type:'activity',title:'Bánh căn xíu mại',day:1,time:'07:00',endTime:'',location:'01 Thông Thiên Học',amount:null,currency:'',category:'food',participantIds:[pid],selected:true,needsReview:false,evidence:'Ảnh 1: 07:00 - Bánh căn xíu mại'}],warnings:[]};
  const {data}=JSON.parse(readFileSync(resolve(import.meta.dirname,'../../.tools/browser-data.json'),'utf8'));
  const draft=seedImport(data,trip.id,session.user.id,extraction);const preview=await request(p+'/imports/'+draft.id);
  await page.route('**/api/session',async route=>{const response=await route.fetch();const body=await response.json();await route.fulfill({response,json:{...body,aiConfigured:true}});});
  let uploadedBody='';
  await page.route('**/imports/preview',async route=>{
    uploadedBody=route.request().postData()||'';
    await route.fulfill({json:preview,headers:{'Cache-Control':'no-store'}});
  });
  await page.goto('/#trip/'+trip.id+'/import');
  const png1x1=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  await page.getByLabel('File lịch trình hoặc chi tiêu',{exact:true}).setInputFiles([
    {name:'day1.png',mimeType:'image/png',buffer:png1x1},
    {name:'day2.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,224,0,16])}
  ]);
  await expect(page.getByText('Đã chọn 2/5 ảnh')).toBeVisible();
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'+ Thêm ảnh'}).click()]);
  await chooser.setFiles([{name:'day3.webp',mimeType:'image/webp',buffer:Buffer.from('RIFF\x00\x00\x00\x00WEBP')}]);
  await expect(page.getByText('Đã chọn 3/5 ảnh')).toBeVisible();
  await page.getByRole('button',{name:'Bỏ day2.jpg'}).click();
  await expect(page.getByText('Đã chọn 2/5 ảnh')).toBeVisible();
  await page.getByRole('button',{name:'Đưa ảnh 2 lên'}).click();
  await page.getByLabel('Tôi đồng ý gửi nội dung nguồn và tên/ID người đi của chuyến này tới Google Gemini để đọc.',{exact:true}).check();
  await page.getByRole('button',{name:'Đọc bằng AI → xem trước',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Bản xem trước — chưa ghi vào chuyến đi'})).toBeVisible();
  const idx3=uploadedBody.indexOf('day3.webp'),idx1=uploadedBody.indexOf('day1.png');
  expect(idx3).toBeGreaterThan(-1);expect(idx1).toBeGreaterThan(idx3);
  expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});
