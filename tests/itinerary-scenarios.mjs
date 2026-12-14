import assert from 'node:assert/strict';

export async function itineraryScenarios({ owner, guest, stranger }) {
  let n=0; const check=(ok,message)=>{assert.ok(ok,message);n++;};
  const trip=await owner.request('/api/trips','POST',{name:'Dalat family UAT — isolated demo',destination:'Dalat',startDate:'2027-01-01',days:3,budget:1000000});
  const p='/api/trips/'+trip.id;
  const people=[];
  for(const [name,age] of [['Young adult',25],['Father',60],['Mother',58]]) people.push((await owner.request(p+'/travelers','POST',{name,age,interests:'Nature, rest',pace:'relaxed',walkMinutes:15,dietary:'',avoid:'Long walks'})).id);
  await guest.request('/api/trips/join','POST',{code:(await owner.request(p)).inviteCode});
  await stranger.request(p+'/itinerary','GET',undefined,404);
  await stranger.request(p+'/itinerary/proposals','POST',{strategy:'family'},404);
  const base={day:1,time:'09:00',endTime:'10:00',title:'Demo',location:'Unverified demo only',description:'',reason:'',estimatedCost:0,participantIds:people,category:'activities',travelMinutes:0,restMinutes:30,notes:'',bookingInfo:'',status:'planned',kind:'activity',fixedRole:'none',locked:false};
  const add=async patch=>{const input={...base,...patch};return {...input,id:(await owner.request(p+'/activities','POST',input)).id,version:1};};
  const outbound=await add({title:'Outbound flight — demo',time:'06:00',endTime:'08:00',kind:'flight',fixedRole:'arrival',locked:true,estimatedCost:200000});
  const hotel=await add({title:'Le Cherie — unverified booking demo',time:'14:00',endTime:'14:30',kind:'hotel',locked:true,bookingInfo:'DEMO-NOT-A-REAL-BOOKING',estimatedCost:200000});
  const inbound=await add({day:3,title:'Return flight — demo',time:'13:50',endTime:'15:30',kind:'flight',fixedRole:'departure',travelMinutes:90,locked:true,estimatedCost:200000});
  const view=await add({title:'Langbiang — demo estimate',estimatedCost:100000,travelMinutes:30});
  await add({title:'Truc Lam — demo',time:'09:30',endTime:'10:30'});
  await add({day:2,title:'Lac Hu — over budget demo',estimatedCost:900000});
  await add({day:2,title:'Dalat station — demo',time:'11:00',endTime:'12:00',estimatedCost:100000});
  await add({day:2,title:'Night market — demo',time:'19:00',endTime:'20:00',estimatedCost:50000});
  check((await owner.request(p+'/itinerary')).issues.some(i=>i.code==='overlap'),'Overlap detected for shared participants');
  await guest.request(p+'/activities/'+outbound.id+'/lock','POST',{locked:false,version:1},403);
  await stranger.request(p+'/activities/'+outbound.id+'/lock','POST',{locked:false,version:1},404);
  await guest.request(p+'/activities','POST',{...base,locked:true},403);
  await owner.request(p+'/activities/'+view.id+'/lock','POST',{locked:true,version:1});
  await owner.request(p+'/activities/'+view.id+'/lock','POST',{locked:false,version:1},409);
  await owner.request(p+'/activities/'+view.id+'/lock','POST',{locked:false,version:2});
  await owner.request(p+'/activities/'+outbound.id,'PUT',{...outbound,time:'07:00'},409);
  await owner.request(p+'/activities/'+outbound.id,'DELETE',undefined,409);
  await owner.request(p+'/activities','POST',{...base,endTime:'08:00'},400);
  await owner.request(p+'/activities','POST',{...base,hoursConfirmed:true,openingTime:'09:00',closingTime:'18:00',hoursSource:'http://insecure.test'},400);
  let t=await owner.request(p);
  const order={version:t.itineraryVersion,items:t.activities.map(a=>({id:a.id,day:a.id===outbound.id?2:a.day}))};
  await owner.request(p+'/itinerary/order','PUT',order,409);
  check((await owner.request(p)).activities.find(a=>a.id===outbound.id).day===1,'Rejected move transaction leaves anchors unchanged');
  const copy=await owner.request(p+'/activities/'+hotel.id+'/copy','POST',{day:2,time:'14:00',endTime:'14:30',version:t.itineraryVersion});
  t=await owner.request(p);const copied=t.activities.find(a=>a.id===copy.id);
  check(!copied.locked && copied.bookingInfo==='' && copied.feedback.length===0 && copied.fixedRole==='none','Copy excludes locks, booking and votes');
  check(copied.status==='planned' && t.expenses.length===0,'Copy creates no real payment');
  await owner.request(p+'/activities/'+copy.id,'DELETE');
  // Manual move preserves times, detects revision races, and never reorders via AI.
  t=await owner.request(p);const good={version:t.itineraryVersion,items:t.activities.map(a=>({id:a.id,day:a.id===view.id?2:a.day}))};
  await guest.request(p+'/itinerary/order','PUT',good);
  await owner.request(p+'/itinerary/order','PUT',good,409);
  check((await owner.request(p)).activities.find(a=>a.id===view.id).time==='09:00','Day move preserves entered time');
  const before=await owner.request(p),ledgerBefore=JSON.stringify(before.balances);
  for(const strategy of ['economy','balanced','experience','relaxed','family']){
    const draft=await owner.request(p+'/itinerary/proposals','POST',{strategy});
    for(const a of [outbound,hotel,inbound]) {const c=draft.changes.find(x=>x.activityId===a.id);check(c.included&&c.day===a.day&&c.time===a.time&&c.endTime===a.endTime, strategy+' preserves anchor');}
    check(draft.afterPlanned<=1000000,strategy+' respects entered budget');
  }
  check((await owner.request(p)).itineraryVersion===before.itineraryVersion,'Comparisons never change official schedule');
  const stale=await owner.request(p+'/itinerary/proposals','POST',{strategy:'family'});
  await owner.request(p+'/travelers/'+people[0],'PUT',{name:'Young adult',age:25,interests:'Nature',pace:'relaxed',walkMinutes:10,dietary:'',avoid:'Long walks'});
  await owner.request(p+'/itinerary/proposals/'+stale.id+'/apply','POST',{},409);
  const draft=await owner.request(p+'/itinerary/proposals','POST',{strategy:'family'});
  await guest.request(p+'/itinerary/proposals/'+draft.id+'/apply','POST',{},404);
  await stranger.request(p+'/itinerary/proposals/'+draft.id+'/apply','POST',{},404);
  await owner.request(p+'/itinerary/proposals/'+draft.id+'/apply','POST',{});
  await owner.request(p+'/itinerary/proposals/'+draft.id+'/apply','POST',{},409);
  t=await owner.request(p);
  check(t.activities.length===before.activities.length && t.activities.some(a=>a.status==='deferred'),'Apply retains deferred activities instead of deleting');
  check(JSON.stringify(t.balances)===ledgerBefore && t.expenses.length===0,'Apply never alters financial ledger');
  check(!(await owner.request(p+'/itinerary')).issues.some(i=>i.code==='overlap'),'Applied proposal has no overlap');
  for(const a of [outbound,hotel,inbound]){const current=t.activities.find(x=>x.id===a.id);check(current.locked&&current.day===a.day&&current.time===a.time&&current.bookingInfo===a.bookingInfo,'Apply preserves fixed booking metadata');}
  const finalView=t.activities.find(a=>a.id===view.id);
  await owner.request(p+'/activities/'+view.id,'PUT',{...finalView,notes:'Updated note'});
  await owner.request(p+'/activities/'+view.id,'PUT',{...finalView,notes:'Stale edit'},409);
  console.log(`PASS: ${n} itinerary UAT assertions plus HTTP status/permission/revision checks.`);
  return {id:trip.id,anchor:outbound.id};
}
