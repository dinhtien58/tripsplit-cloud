import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,copyFileSync,existsSync,readFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'.tools/mqtt-local'),configDir=resolve(dir,'config');
mkdirSync(configDir,{recursive:true});
const run=(args)=>{const r=spawnSync('docker',args,{encoding:'utf8',windowsHide:true});if(r.status!==0)throw Error(r.stderr||r.stdout);return r.stdout;};
// Ephemeral local test credentials are generated here, never committed or printed.
let credentials;
if(existsSync(resolve(dir,'credentials.json')))credentials=JSON.parse(readFileSync(resolve(dir,'credentials.json'),'utf8'));
else{credentials={app:randomBytes(24).toString('hex'),observer:randomBytes(24).toString('hex')};writeFileSync(resolve(dir,'credentials.json'),JSON.stringify(credentials),{mode:0o600});}
copyFileSync(resolve(root,'deploy/mqtt/mosquitto.conf'),resolve(configDir,'mosquitto.conf'));
copyFileSync(resolve(root,'deploy/mqtt/acl'),resolve(configDir,'acl'));
const image='eclipse-mosquitto:2.0.22';
run(['run','--rm','--entrypoint','mosquitto_passwd','-v',configDir+':/mosquitto/config',image,'-b','-c','/mosquitto/config/passwords','tripsplit-app',credentials.app]);
run(['run','--rm','--entrypoint','mosquitto_passwd','-v',configDir+':/mosquitto/config',image,'-b','/mosquitto/config/passwords','tripsplit-observer',credentials.observer]);
// The password utility runs as container root. Restore host ownership and allow only the broker group to read.
if(process.platform!=='win32')run(['run','--rm','--user','0','--entrypoint','sh','-v',configDir+':/mosquitto/config',image,'-c',
  `chown ${process.getuid()}:1883 /mosquitto/config/passwords /mosquitto/config/acl && chmod 640 /mosquitto/config/passwords /mosquitto/config/acl`]);
const check=spawnSync('docker',['inspect','tripsplit-mqtt-local'],{encoding:'utf8',windowsHide:true});
if(check.status===0){
  const existing=JSON.parse(check.stdout)[0],source=existing.Mounts.find(m=>m.Destination==='/mosquitto/config')?.Source;
  const normalize=p=>p?.replaceAll('\\','/').toLowerCase();
  if(existing.Config.Image!==image || ![normalize(dir),normalize(configDir)].includes(normalize(source)))throw Error('Existing broker container uses unrelated configuration; refusing to replace it.');
  // Replace only this fixture container, preserving its named data volume and host credentials.
  run(['stop','tripsplit-mqtt-local']);run(['rm','tripsplit-mqtt-local']);
}
run(['run','--rm','--user','0','--entrypoint','sh','-v','tripsplit-mqtt-local-data:/mosquitto/data',image,'-c','chown -R 1883:1883 /mosquitto/data']);
// Skip the image entrypoint's recursive config chown; it must never see the host-only credential JSON.
run(['run','-d','--name','tripsplit-mqtt-local','--user','1883:1883','--entrypoint','mosquitto','-p','127.0.0.1:18883:1883',
  '-v',configDir+':/mosquitto/config:ro','-v','tripsplit-mqtt-local-data:/mosquitto/data',image,'-c','/mosquitto/config/mosquitto.conf']);
let ready=false;const deadline=Date.now()+30000;
while(Date.now()<deadline){
  ready=await new Promise(resolve=>{const socket=createConnection({host:'127.0.0.1',port:18883});socket.setTimeout(500);socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>resolve(false));socket.once('timeout',()=>{socket.destroy();resolve(false);});});
  if(ready)break;await new Promise(resolve=>setTimeout(resolve,200));
}
if(!ready)throw Error('Local Mosquitto did not open its loopback port; inspect docker logs tripsplit-mqtt-local.');
console.log('Local Mosquitto started on 127.0.0.1:18883 with authentication and topic ACL. Test credentials stay in ignored .tools/mqtt-local/credentials.json.');
