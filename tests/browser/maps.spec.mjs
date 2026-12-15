import {test,expect} from '@playwright/test';

test('Maps URLs open search and ordered directions without keys, SDK or paid requests',async({page,context},info)=>{
  const errors=[],providerCalls=[];
  page.on('pageerror',e=>errors.push(e.message));
  context.on('request',r=>{if(/maps\.googleapis\.com|places\.googleapis\.com|routes\.googleapis\.com|\/maps\/(search|day|optimize)$/.test(r.url()))providerCalls.push(r.url());});
  // Verify outbound links without sending fixture locations to Google.
  await context.route('https://www.google.com/maps/**',r=>r.fulfill({contentType:'text/html',body:'<title>Maps URL fixture</title>'}));
  let session=await(await page.request.get('/api/session')).json();
  async function request(path,method='GET',data){const r=await page.request.fetch('/api'+path,{method,data,headers:{'X-CSRF-TOKEN':session.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();}
  await request('/auth/register','POST',{email:`maps-${info.project.name}-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),name:'Maps demo'});
  session=await request('/session');
  const trip=await request('/trips','POST',{name:'Maps URLs demo',destination:'Đà Lạt',startDate:'2027-01-01',days:4,budget:1000000}),p='/trips/'+trip.id;
  const person=await request(p+'/travelers','POST',{name:'Demo',age:25,interests:'',pace:'balanced',walkMinutes:30,dietary:'',avoid:''});
  async function activity(day,time,title,location,status='planned') {return request(p+'/activities','POST',{day,time,title,location,status,endTime:time.slice(0,3)+'30',description:'',reason:'',estimatedCost:0,participantIds:[person.id]});}
  const last=await activity(1,'12:00','Điểm cuối','Hồ Xuân Hương');
  const first=await activity(1,'08:00','Điểm đầu','Ga Đà Lạt & demo');
  await request(p+'/activities/'+first.id+'/place','PUT',{placeId:'fixture-id',version:1});
  await activity(1,'10:00','Điểm giữa','Quán <demo>');
  await activity(1,'07:00','Hoạt động đã hủy','Không được đưa vào tuyến','cancelled');
  for(let i=0;i<6;i++)await activity(2,String(8+i).padStart(2,'0')+':00','Điểm dài '+i,'Địa điểm demo '+i);
  await activity(3,'08:00','Trước điểm trống','Ga Đà Lạt');
  await activity(3,'09:00','Điểm trống','');
  await activity(3,'10:00','Sau điểm trống','Hồ Xuân Hương');
  const before=await request(p);
  await page.goto('/#trip/'+trip.id+'/map');
  await expect(page.getByRole('heading',{name:'Bản đồ hành trình'})).toBeVisible();
  await expect(page.getByText(/Không cần API key hoặc bật thanh toán Maps/)).toBeVisible();
  expect(await page.locator('[data-map-activity] h3').allTextContents()).toEqual(['Điểm đầu','Điểm giữa','Điểm cuối']);
  const whole=page.getByRole('link',{name:'Chỉ đường cả ngày ↗',exact:true});
  let url=new URL(await whole.getAttribute('href'));
  expect(url.searchParams.get('origin')).toBe('Ga Đà Lạt & demo');expect(url.searchParams.get('origin_place_id')).toBe('fixture-id');
  expect(url.searchParams.get('waypoints')).toBe('Quán <demo>');expect(url.searchParams.get('destination')).toBe('Hồ Xuân Hương');
  expect(url.searchParams.get('travelmode')).toBe('driving');expect(await whole.getAttribute('rel')).toBe('noopener noreferrer');
  await page.getByLabel('Di chuyển',{exact:true}).selectOption('WALK');
  expect(new URL(await whole.getAttribute('href')).searchParams.get('travelmode')).toBe('walking');
  expect(await page.getByRole('link',{name:/Chỉ đường chặng/}).count()).toBe(2);
  const popupPromise=context.waitForEvent('page');await whole.click();const popup=await popupPromise;await popup.waitForLoadState();
  expect(new URL(popup.url()).pathname).toBe('/maps/dir/');expect(await popup.evaluate(()=>window.opener===null)).toBe(true);await popup.close();
  const query='Cà phê Đà Lạt & <demo> ?';await page.getByRole('searchbox').fill(query);
  const searchPromise=context.waitForEvent('page');await page.getByRole('button',{name:'Tìm trên Google Maps ↗'}).click();const search=await searchPromise;await search.waitForLoadState();
  expect(new URL(search.url()).searchParams.get('query')).toBe(query);expect(new URL(search.url()).searchParams.get('api')).toBe('1');await search.close();
  await page.getByLabel('Ngày bản đồ',{exact:true}).selectOption('2');
  await expect(whole).toHaveCount(0);await expect(page.getByRole('link',{name:/Chỉ đường chặng/})).toHaveCount(5);
  await expect(page.locator('[data-map-activity]')).toHaveCount(6);
  await page.getByLabel('Ngày bản đồ',{exact:true}).selectOption('3');
  await expect(page.getByText('Chưa có địa điểm. Bấm Sửa hoạt động để bổ sung.')).toBeVisible();
  await expect(page.getByRole('link',{name:/Chỉ đường/})).toHaveCount(0);
  await page.getByLabel('Ngày bản đồ',{exact:true}).selectOption('4');
  await expect(page.getByRole('heading',{name:'Ngày này chưa có hoạt động'})).toBeVisible();
  await page.getByLabel('Ngày bản đồ',{exact:true}).selectOption('1');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  await page.screenshot({path:info.outputPath('maps-urls.png'),fullPage:true});
  const after=await request(p);expect(after.itineraryVersion).toBe(before.itineraryVersion);expect(after.activities).toEqual(before.activities);
  expect(await page.locator('script[src*="maps.googleapis.com"]').count()).toBe(0);expect(providerCalls).toEqual([]);expect(errors).toEqual([]);
});
