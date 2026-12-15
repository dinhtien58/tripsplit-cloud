import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,copyFileSync,existsSync,readFileSync,chmodSync} from 'node:fs';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'.tools/mqtt-local');
mkdirSync(dir,{recursive:true});
const run=(args)=>{const r=spawnSync('docker',args,{encoding:'utf8',windowsHide:true});if(r.status!==0)throw Error(r.stderr||r.stdout);return r.stdout;};
// Ephemeral local test credentials are generated here, never committed or printed.
let credentials;
if(existsSync(resolve(dir,'credentials.json')))credentials=JSON.parse(readFileSync(resolve(dir,'credentials.json'),'utf8'));
else{credentials={app:randomBytes(24).toString('hex'),observer:randomBytes(24).toString('hex')};writeFileSync(resolve(dir,'credentials.json'),JSON.stringify(credentials),{mode:0o600});}
copyFileSync(resolve(root,'deploy/mqtt/mosquitto.conf'),resolve(dir,'mosquitto.conf'));
copyFileSync(resolve(root,'deploy/mqtt/acl'),resolve(dir,'acl'));
const image='eclipse-mosquitto:2.0.22';
run(['run','--rm','--entrypoint','mosquitto_passwd','-v',dir+':/mosquitto/config',image,'-b','-c','/mosquitto/config/passwords','tripsplit-app',credentials.app]);
run(['run','--rm','--entrypoint','mosquitto_passwd','-v',dir+':/mosquitto/config',image,'-b','/mosquitto/config/passwords','tripsplit-observer',credentials.observer]);
// Test-only password hashes must be readable by the container UID on Linux bind mounts.
if(process.platform!=='win32')chmodSync(resolve(dir,'passwords'),0o644);
const check=spawnSync('docker',['inspect','tripsplit-mqtt-local'],{encoding:'utf8',windowsHide:true});
if(check.status===0)run(['start','tripsplit-mqtt-local']);
else run(['run','-d','--name','tripsplit-mqtt-local','-p','127.0.0.1:18883:1883','-v',dir+':/mosquitto/config','-v','tripsplit-mqtt-local-data:/mosquitto/data',image]);
console.log('Local Mosquitto started on 127.0.0.1:18883 with authentication and topic ACL. Test credentials stay in ignored .tools/mqtt-local/credentials.json.');
