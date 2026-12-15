import assert from 'node:assert/strict';

export async function travelScenarios({owner,guest,stranger,base}) {
  const trip=await owner.request('/api/trips','POST',{name:'Travel toolkit — demo',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:10000000});
  const p='/api/trips/'+trip.id;
  const person=await owner.request(p+'/travelers','POST',{name:'Con',age:25,interests:'Rest',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''});
  const t=await owner.request(p);await guest.request('/api/trips/join','POST',{code:t.inviteCode});
  await stranger.request(p+'/checklist','GET',undefined,404);
  await stranger.request(p+'/wallet','GET',undefined,404);
  await stranger.request(p+'/recap','GET',undefined,404);
  const personal=await owner.request(p+'/checklist','POST',{title:'Thuốc cá nhân',visibility:'personal',assignedTo:person.id,deadline:'2026-12-31',priority:'high'});
  assert.equal((await guest.request(p+'/checklist')).total,0);
  await guest.request(p+'/checklist/'+personal.id,'PUT',{...personal,completed:true},404);
  await guest.request(p+'/checklist/'+personal.id+'?version=1','DELETE',undefined,404);
  await owner.request(p+'/checklist','POST',{title:'Bad',assignedTo:'foreign'},400);
  await owner.request(p+'/checklist','POST',{title:'Bad',deadline:'2027-02-30'},400);
  const shared=await owner.request(p+'/checklist','POST',{title:'Đồ bơi',category:'packing'});
  await guest.request(p+'/checklist/'+shared.id,'PUT',{...shared,visibility:'personal'},403);
  const completed=await guest.request(p+'/checklist/'+shared.id,'PUT',{...shared,completed:true});
  await owner.request(p+'/checklist/'+shared.id,'PUT',{...shared,completed:false},409);
  assert.equal(completed.version,2);
  await owner.request(p+'/checklist/templates','POST',{template:'family'});
  assert.equal((await owner.request(p+'/checklist/templates','POST',{template:'family'})).added,0);
  const doc=await owner.request(p+'/wallet','POST',{title:'Vé tàu',category:'train',bookingCode:'DEMO-123',travelerId:person.id,checkIn:'2027-01-01T06:00'});
  assert.equal(doc.hasFile,false);assert.equal(doc.storageKey,undefined);
  await owner.request(p+'/travelers/'+person.id,'DELETE',undefined,409);
  await owner.request(p+'/wallet','POST',{title:'Bad',activityId:'foreign'},400);
  await guest.request(p+'/wallet/'+doc.id,'PUT',{...doc,title:'Changed'},403);
  async function upload(client,blob,name,status) {
    const form=new FormData();form.append('file',blob,name);
    const r=await fetch(base+p+`/wallet/${doc.id}/file?version=1`,{method:'POST',headers:{Cookie:[...client.cookies].map(([k,v])=>k+'='+v).join('; '),'X-CSRF-TOKEN':client.csrf},body:form});
    assert.equal(r.status,status,await r.text());
  }
  const png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cFcsAAAAASUVORK5CYII=','base64')],{type:'image/png'});
  await upload(stranger,png,'file.png',404);
  await upload(guest,png,'file.png',403);
  await upload(owner,new Blob(['<svg>unsafe</svg>'],{type:'image/png'}),'fake.png',400);
  await upload(owner,png,'../../unsafe.png',200);
  const list=await owner.request(p+'/wallet');assert.equal(list[0].hasFile,true);assert.equal(list[0].version,2);
  await stranger.request(p+`/wallet/${doc.id}/file`,'GET',undefined,404);
  const download=await fetch(base+p+`/wallet/${doc.id}/file`,{headers:{Cookie:[...guest.cookies].map(([k,v])=>k+'='+v).join('; ')}});
  assert.equal(download.status,200);assert.match(download.headers.get('Cache-Control'),/no-store/);assert.equal(download.headers.get('Content-Type'),'image/png');
  assert.equal((await owner.request(p+'/recap')).budget.actual,0);
  await owner.request(p+'/wallet/'+doc.id+'?version=1','DELETE',undefined,409);
  await owner.request(p+'/wallet/'+doc.id+'?version=2','DELETE');
  await owner.request(p+`/wallet/${doc.id}/file`,'GET',undefined,404);
  const remaining=await owner.request(p+'/checklist');assert.equal(remaining.total,5);assert.equal(remaining.completed,1);
  const csv=await fetch(base+p+'/recap.csv',{headers:{Cookie:[...owner.cookies].map(([k,v])=>k+'='+v).join('; ')}});assert.equal(csv.status,200);assert.match(await csv.text(),/planned_vnd,actual_vnd/);
  console.log('PASS: travel toolkit privacy, assignment, stale writes, templates, private file authorization/signatures, recap and CSV scenarios.');
  return {id:trip.id,personal:personal.id};
}
