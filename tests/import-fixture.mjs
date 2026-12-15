import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
export function seedImport(data,tripId,accountId,extraction,expired=false){
  const result=spawnSync(process.env.DOTNET_EXE||'dotnet',[resolve(import.meta.dirname,'TripSplit.Checks/bin/Debug/net10.0/TripSplit.Checks.dll'),'--seed-import',join(data,'tripsplit.db'),tripId,accountId],{input:JSON.stringify({extraction,expired}),encoding:'utf8'});
  if(result.status!==0)throw Error('Import test fixture failed: '+result.stderr+result.stdout);
  return JSON.parse(result.stdout.trim());
}
