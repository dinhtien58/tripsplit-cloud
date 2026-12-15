import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
const port=await new Promise((resolve,reject)=>{const server=createServer();server.on('error',reject);server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>resolve(p));});});
const root=resolve(import.meta.dirname,'..'),data=mkdtempSync(join(tmpdir(),'tripsplit-mqtt-')),base='http://127.0.0.1:'+port,dotnet=process.env.DOTNET_EXE||'dotnet';
const credentials=JSON.parse(readFileSync(resolve(root,'.tools/mqtt-local/credentials.json'),'utf8'));
const dll=resolve(root,'src/TripSplit.Web/bin/Debug/net10.0/TripSplit.Web.dll'),checks=resolve(root,'tests/TripSplit.Checks/bin/Debug/net10.0/TripSplit.Checks.dll');
const output=join(data,'observed.jsonl');writeFileSync(output,'');let server,probe,logs='',probeLogs='';const streams=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label,timeout=20000){const start=Date.now();while(Date.now()-start<timeout){if(await predicate())return;await pause(100);}throw Error(label+' timed out. '+logs.slice(-2000)+' '+probeLogs.slice(-500));}
function launch(){server=spawn(dotnet,[dll,'--urls',base],{cwd:resolve(root,'src/TripSplit.Web'),env:{...process.env,DataDirectory:data,Ai__ApiKey:'',GoogleMaps__ServerApiKey:'',GoogleMaps__BrowserApiKey:'',Mqtt__Enabled:'true',Mqtt__Host:'127.0.0.1',Mqtt__Port:'18883',Mqtt__Username:'tripsplit-app',Mqtt__Password:credentials.app,Mqtt__UseTls:'false',Logging__LogLevel__Default:'Warning'},stdio:['ignore','pipe','pipe'],windowsHide:true});server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);}
async function stop(child){if(child && child.exitCode===null && child.signalCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});}
class Client{
 cookies=new Map();csrf='';
 async request(path,method='GET',body,status=200){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',Cookie:this.cookie(),'X-CSRF-TOKEN':this.csrf},body:body===undefined?undefined:JSON.stringify(body)});for(const c of r.headers.getSetCookie()){const [name,...v]=c.split(';')[0].split('=');this.cookies.set(name,v.join('='));}const text=await r.text();assert.equal(r.status,status,text);return text?JSON.parse(text):null;}
 cookie(){return [...this.cookies].map(([k,v])=>k+'='+v).join('; ');}
 async register(name){this.csrf=(await this.request('/api/session')).csrfToken;await this.request('/api/auth/register','POST',{name,email:name+'@example.test',password:crypto.randomUUID()});this.csrf=(await this.request('/api/session')).csrfToken;}
 async stream(path){const controller=new AbortController();const r=await fetch(base+path,{headers:{Cookie:this.cookie()},signal:controller.signal});assert.equal(r.status,200);const events=[],reader=r.body.getReader();let buffer='';const pump=(async()=>{try{for(;;){const {value,done}=await reader.read();if(done)break;buffer+=new TextDecoder().decode(value);let end;while((end=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,end);buffer=buffer.slice(end+2);if(block.startsWith('event: trip-update'))events.push({id:Number(block.match(/id: (\d+)/)[1]),data:JSON.parse(block.match(/data: (.+)/)[1])});}}}catch(e){if(e.name!=='AbortError')throw e;}})();const close=async()=>{controller.abort();await pump;};streams.push(close);return {events,close};}
}
try{
  launch();await until(async()=>{try{return(await fetch(base+'/health')).ok;}catch{return false;}},'App ready');
  const a=new Client(),b=new Client(),stranger=new Client();await a.register('mqtt-owner');await b.register('mqtt-member');await stranger.register('mqtt-stranger');
  const trip=await a.request('/api/trips','POST',{name:'MQTT local — demo',destination:'Đà Lạt',startDate:'2027-01-01',days:3,budget:10000000}),p='/api/trips/'+trip.id;
  const person=await a.request(p+'/travelers','POST',{name:'Con',age:25,interests:'Rest',pace:'relaxed',walkMinutes:15,dietary:'',avoid:''});
  const t=await a.request(p);await b.request('/api/trips/join','POST',{code:t.inviteCode});await stranger.request(p+'/events','GET',undefined,404);
  probe=spawn(dotnet,[checks,'--mqtt-probe',output],{env:{...process.env,TRIPSPLIT_TEST_MQTT_PASSWORD:credentials.observer},stdio:['ignore','pipe','pipe'],windowsHide:true});probe.stdout.on('data',d=>probeLogs+=d);probe.stderr.on('data',d=>probeLogs+=d);
  await until(()=>probeLogs.includes('READY:'),'Authenticated subscriber');
  const ownerStream=await a.stream(p+'/events'),guestStream=await b.stream(p+'/events');
  await a.request(p+'/checklist','POST',{title:'Private medicine list',visibility:'personal'});
  await until(()=>ownerStream.events.some(e=>e.data.type==='ChecklistUpdated'),'Owner personal invalidation');await pause(5500);
  assert.equal(guestStream.events.length,0,'Personal task must not notify another member');
  await a.request(p+'/checklist','POST',{title:'Shared packing list'});
  await until(()=>guestStream.events.some(e=>e.data.type==='ChecklistUpdated'),'Shared invalidation');
  const expense=amount=>({title:'MQTT expense demo',amount,paidBy:person.id,participantIds:[person.id],customShares:null,activityId:null,requestId:crypto.randomUUID()});
  await a.request(p+'/expenses','POST',expense(100001));
  await until(()=>guestStream.events.some(e=>e.data.type==='ExpenseCreated'),'Expense SSE');
  await until(()=>readFileSync(output,'utf8').includes('ExpenseCreated'),'Real Mosquitto subscriber');
  const packet=readFileSync(output,'utf8').trim().split('\n').map(x=>JSON.parse(x)).find(x=>x.Type==='ExpenseCreated');
  assert.deepEqual(Object.keys(packet).sort(),['Id','TripId','Type']);assert.equal((await a.request(p)).spent,100001);
  const duplicate=spawnSync(dotnet,[checks,'--mqtt-duplicate',trip.id,String(packet.Id),packet.Type],{env:{...process.env,TRIPSPLIT_TEST_MQTT_PASSWORD:credentials.app},encoding:'utf8',windowsHide:true});assert.equal(duplicate.status,0,duplicate.stderr);
  await pause(700);assert.equal((await a.request(p)).expenses.length,1);assert.ok(guestStream.events.every((e,i,list)=>i===0 || list[i-1].id<e.id));
  await until(async()=>!(await a.request(p+'/sync')).pending,'Outbox drained');
  await stop(probe);for(const close of streams.splice(0))await close();
  assert.equal(spawnSync('docker',['stop','tripsplit-mqtt-local'],{windowsHide:true}).status,0);
  await a.request(p+'/expenses','POST',expense(90001));await until(async()=>(await a.request(p+'/sync')).pending>0,'Pending during broker outage');
  await stop(server);launch();await until(async()=>{try{return(await fetch(base+'/health')).ok;}catch{return false;}},'Restart');
  assert.equal((await a.request(p)).spent,190002);assert.ok((await a.request(p+'/sync')).pending>0);
  assert.equal(spawnSync('docker',['start','tripsplit-mqtt-local'],{windowsHide:true}).status,0);
  await until(async()=>{const s=await a.request(p+'/sync');return s.mqttConnected&&s.pending===0;},'Reconnect and drain',45000);
  assert.equal((await a.request(p)).expenses.length,2);
  console.log('PASS: real local Mosquitto auth/ACL, post-commit publish, SSE trip privacy/order/deduplication, broker downtime, pending outbox across restart and reconnect drain.');
}finally{
  for(const close of streams)await close();await stop(probe);await stop(server);
  spawnSync('docker',['start','tripsplit-mqtt-local'],{windowsHide:true});
  if(data.startsWith(resolve(tmpdir()))&&data.includes('tripsplit-mqtt-'))rmSync(data,{recursive:true,force:true});
}
