import assert from 'node:assert/strict';
import {seedImport} from './import-fixture.mjs';
export async function importScenarios({owner,guest,stranger,data,base}){
  let n=0;const check=(ok,message)=>{assert.ok(ok,message);n++;};
  const t=await owner.request('/api/trips','POST',{name:'Freeform import isolated fixture',destination:'Dalat',startDate:'2027-01-01',days:3,budget:10000000});
  const p='/api/trips/'+t.id,people=[];
  for(const name of ['An','Binh','Chi'])people.push((await owner.request(p+'/travelers','POST',{name,age:25,interests:'Nature',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''})).id);
  const account=(await owner.session()).user.id;
  await guest.request('/api/trips/join','POST',{code:(await owner.request(p)).inviteCode});
  await stranger.request(p+'/imports/preview','POST',{text:'private',consent:true},404);
  await owner.request(p+'/imports/preview','POST',{text:'demo',consent:true},422);
  async function upload(name,bytes,expected,consent='true'){
    const body=new FormData();body.set('consent',consent);body.set('file',new Blob([bytes]),name);
    const res=await fetch(base+p+'/imports/preview',{method:'POST',headers:{Cookie:[...guest.cookies].map(([k,v])=>k+'='+v).join('; '),'X-CSRF-TOKEN':guest.csrf},body});
    check(res.status===expected,'Upload scope/type/body limit: '+name+' '+res.status);
  }
  async function uploadMany(files,expected,consent='true',consentLast=false,client=guest){
    const body=new FormData();
    if(!consentLast)body.set('consent',consent);
    for(const f of files)body.append('file',new Blob([f.bytes]),f.name);
    if(consentLast)body.set('consent',consent);
    const res=await fetch(base+p+'/imports/preview',{method:'POST',headers:{Cookie:[...client.cookies].map(([k,v])=>k+'='+v).join('; '),'X-CSRF-TOKEN':client.csrf},body});
    check(res.status===expected,'Upload batch scope/type/limit: '+files.map(f=>f.name).join(',')+' '+res.status);
  }
  const pngA=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(80000)]);
  const jpgB=Buffer.concat([Buffer.from([255,216,255,224]),Buffer.alloc(80000)]);
  await upload('not-image.png',Buffer.from('not-image'),400);
  await upload('large-valid-header.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(140000)]),422);
  await uploadMany([{name:'day1.png',bytes:pngA},{name:'day2.jpg',bytes:jpgB}],422);
  await uploadMany([{name:'day1.png',bytes:pngA},{name:'day2.jpg',bytes:jpgB}],422,'true',true);
  await uploadMany(Array.from({length:6},(_,i)=>({name:`day${i+1}.png`,bytes:Buffer.from([137,80,78,71,13,10,26,10,i])})),400,'true',false,owner);
  await uploadMany([{name:'day1.png',bytes:pngA},{name:'trip.csv',bytes:Buffer.from('a,b')}],400,'true',false,owner);
  await upload('trip.csv',Buffer.from('free layout, no standard headers'),400,'false');
  const items=[
    {id:'r1',type:'activity',title:'Station from free layout',day:1,time:'09:00',endTime:'10:00',location:'Unverified demo',amount:100000,currency:'VND',category:'activities',participantIds:people,selected:true,evidence:'Sheet one C4'},
    {id:'r2',type:'expense',title:'Hotel paid',day:1,amount:1200001,currency:'VND',category:'lodging',scope:'shared',participantIds:people,paidBy:people[0],customShares:{[people[0]]:400001,[people[1]]:300000,[people[2]]:500000},selected:true,evidence:'An paid hotel 1200001'},
    {id:'r3',type:'costPlan',title:'Planned dinner',day:2,amount:200000,currency:'VND',category:'food',scope:'shared',participantIds:people,selected:true,evidence:'Dinner planned'},
    {id:'r4',type:'settlement',title:'Binh repaid An',amount:100000,currency:'VND',fromId:people[1],toId:people[0],selected:true,evidence:'Repayment 100000'},
    {id:'r5',type:'unknown',title:'Unreadable advance',selected:false,needsReview:true,evidence:'An advanced ???'}
  ];
  const draft=seedImport(data,t.id,account,{items,warnings:['Provider output is a test fixture, not live OCR']});
  let preview=await owner.request(p+'/imports/'+draft.id);
  check(preview.items.length===5&&preview.items[4].errors.length>0,'Preview retains uncertain rows with errors');
  check((await owner.request(p)).activities.length===0,'Preview never writes official activities');
  await guest.request(p+'/imports/'+draft.id,'GET',undefined,404);
  await stranger.request(p+'/imports/'+draft.id,'GET',undefined,404);
  const apply=(rows=items,acknowledged=true)=>({acknowledged,items:rows});
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items,false),400);
  await guest.request(p+'/imports/'+draft.id+'/apply','POST',apply(),404);
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(),400,false);
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items.map(r=>r.id==='r2'?{...r,paidBy:'foreign'}:r)),400);
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items.map(r=>r.id==='r4'?{...r,amount:999999}:r)),400);
  let official=await owner.request(p);
  check(official.activities.length===0&&official.expenses.length===0&&official.settlements.length===0,'Late settlement error rolls back the whole import');
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items.map(r=>r.id==='r1'?{...r,id:'injected-row'}:r)),400);
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items.map(r=>r.id==='r2'?{...r,amount:1.5}:r)),400);
  // Endpoint-specific body limit permits a >128KB review, then normal field validation rejects it.
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items.map(r=>r.id==='r1'?{...r,notes:'x'.repeat(140000)}:r)),400);
  const actual=await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(items.map(r=>r.id==='r1'?{...r,title:'Station reviewed by user',locked:true,status:'confirmed'}:r)));
  check(actual.count===4&&actual.activities===1&&actual.expenses===1&&actual.costPlans===1&&actual.settlements===1,'Reviewed types imported together, ambiguous row excluded');
  official=await owner.request(p);
  check(official.spent===1200001&&official.balances.find(b=>b.id===people[0]).net===700000,'Exact custom shares and repayment conserve money');
  check(official.activities[0].title==='Station reviewed by user'&&!official.activities[0].locked&&official.activities[0].status==='planned','User edits retained; extra privileged fields ignored');
  check((await owner.request(p+'/budget')).planned===300000,'Activity estimate and independent plan remain planned');
  await owner.request(p+'/imports/'+draft.id+'/apply','POST',apply(),409);
  check((await owner.request(p)).expenses.length===1,'Apply replay cannot duplicate expense');
  const stale=seedImport(data,t.id,account,{items:[items[0]],warnings:[]});
  await owner.request(p+'/budget','PUT',{total:10000000,version:0,allocations:[]});
  await owner.request(p+'/imports/'+stale.id+'/apply','POST',{acknowledged:true,items:[items[0]]},409);
  const expired=seedImport(data,t.id,account,{items:[items[0]],warnings:[]},true);
  await owner.request(p+'/imports/'+expired.id+'/apply','POST',{acknowledged:true,items:[items[0]]},409);
  const headers={'Content-Type':'application/json',Cookie:[...owner.cookies].map(([k,v])=>k+'='+v).join('; '),'X-CSRF-TOKEN':owner.csrf};
  const huge=await fetch(base+p+'/imports/'+expired.id+'/apply',{method:'POST',headers,body:JSON.stringify({acknowledged:true,items:[{...items[0],notes:'x'.repeat(600000)}]})});
  check(huge.status===413,'Review JSON has a hard 512KB cap');
  console.log(`PASS: ${n} import permission/confirmation/atomicity/idempotency/size/ledger assertions plus HTTP checks.`);
  return {id:t.id,draft:draft.id};
}
