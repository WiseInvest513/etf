import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

async function tests(root){
  const entries=await readdir(root,{withFileTypes:true});
  const nested=await Promise.all(entries.map(entry=>entry.isDirectory()?tests(path.join(root,entry.name)):
    entry.name.endsWith('.test.js')?[path.join(root,entry.name)]:[]));
  return nested.flat();
}
const files=(await Promise.all(['src','stocks-preview'].map(tests))).flat().sort();
const result=spawnSync(process.execPath,['--test',...files],{stdio:'inherit'});
process.exit(result.status??1);
