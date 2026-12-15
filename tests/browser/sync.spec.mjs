import {test,expect} from '@playwright/test';

test('two members receive shared checklist and expense changes without reload',async({page,browser},info)=>{
  const peerContext=await browser.newContext({baseURL:'http://127.0.0.1:5199',viewport:page.viewportSize()});
  const peer=await peerContext.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));peer.on('pageerror',e=>errors.push(e.message));
  let releaseEvents;const subscribeGate=new Promise(resolve=>{releaseEvents=resolve;});
  await peer.route('**/events',async route=>{await subscribeGate;await route.continue();});
  async function client(context,name){let s=await(await context.request.get('/api/session')).json();const req=async(path,method='GET',body)=>{const r=await context.request.fetch('/api'+path,{method,data:body,headers:{'X-CSRF-TOKEN':s.csrfToken}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();};await req('/auth/register','POST',{name,email:`sync-${name}-${info.project.name}-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID()});s=await req('/session');return req;}
  try{
    const a=await client(page.context(),'owner'),b=await client(peerContext,'peer');
    const t=await a('/trips','POST',{name:'Live group — demo',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:1000000}),p='/trips/'+t.id;
    const person=await a(p+'/travelers','POST',{name:'Con',age:25,interests:'Rest',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''});
    const trip=await a(p);await b('/trips/join','POST',{code:trip.inviteCode});
    await page.goto('/#trip/'+t.id+'/checklist');await peer.goto('/#trip/'+t.id+'/checklist');
    await expect(peer.getByRole('heading',{name:'Chuẩn bị cho chuyến đi'})).toBeVisible();
    await a(p+'/checklist','POST',{title:'Shared realtime task'});
    // Commit after the visible snapshot but before SSE subscribes; ready must reconcile this gap.
    releaseEvents();
    await expect(peer.getByRole('heading',{name:'Shared realtime task'})).toBeVisible({timeout:12000});
    await a(p+'/checklist','POST',{title:'Private realtime task',visibility:'personal'});
    expect((await b(p+'/checklist')).items.some(x=>x.title==='Private realtime task')).toBe(false);
    await expect(peer.getByRole('heading',{name:'Private realtime task'})).toHaveCount(0);
    await peer.getByRole('link',{name:'Chi tiêu & chia tiền',exact:true}).click();
    await a(p+'/expenses','POST',{title:'Live expense 100001',amount:100001,paidBy:person.id,participantIds:[person.id],customShares:null,activityId:null,requestId:crypto.randomUUID()});
    await expect(peer.getByText('Live expense 100001',{exact:true})).toBeVisible({timeout:12000});
    expect((await b(p)).spent).toBe(100001);expect(errors).toEqual([]);
  }finally{releaseEvents();await peerContext.close();}
});
