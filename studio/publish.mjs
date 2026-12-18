import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import assert from 'node:assert/strict';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const execute=(command,...args)=>execFileSync(command,args,{stdio:'inherit'});
const catalog='public/photos/credits.json';
assert.equal(git('branch','--show-current'),'main','Switch to main first.');
assert.match(git('remote','get-url','--push','origin'),/^https:\/\/github\.com\/YangLin14\/ink-and-light(?:\.git)?$/,'Check your GitHub remote.');
assert.equal(git('diff','--cached','--name-only'),'','Resolve staged changes first.');
execute('git','fetch','origin','main');
const head=git('rev-parse','HEAD'),remote=git('rev-parse','origin/main');
const retry=head!==remote;
if(retry){
  assert.equal(git('rev-parse','HEAD^'),remote,'Sync main before publishing.');
  assert.equal(git('log','-1','--format=%s'),'Update photographs in Ink & Light Studio','Review your local commits first.');
  assert.equal(git('status','--porcelain','--','public'),'','Push pending changes before editing again.');
}
const before=JSON.parse(git('show','origin/main:'+catalog));
const after=JSON.parse(readFileSync(catalog,'utf8'));
assert(after.every(p=>!p.hidden&&/^[a-z0-9-]+\.webp$/.test(p.file)),'Only public photos can be published.');
const allowed=new Set([catalog,'public/index.html','public/curation.js']);
for(const p of [...before,...after])for(const d of ['','medium/','thumb/'])allowed.add('public/photos/'+d+p.file);
const paths=[...new Set([git('diff','--name-only','origin/main','--','public'),git('ls-files','--others','--exclude-standard','public')].join('\n').split('\n').filter(Boolean))];
if(!paths.length){console.log('Your gallery is up to date.');process.exit(0)}
for(const path of paths)assert(allowed.has(path),'Review unrelated file '+path);
execute('npm','test');
execute('npm','run','build');
for(const [label,list,other] of [['Add',after,before],['Remove',before,after]]){
 for(const p of list)if(!other.some(x=>x.id===p.id))console.log(label,p.title,p.file);
}
for(const p of after){
 const old=before.find(x=>x.id===p.id);
 if(old&&JSON.stringify(old)!==JSON.stringify(p))console.log(old.file!==p.file?'Replace':'Edit',old.title,'→',p.title);
}
if(!process.argv.includes('--from-studio')){
  console.log(after.length+' photos · '+paths.length+' changed files.');
  const ui=createInterface({input:process.stdin,output:process.stdout});
  const answer=await ui.question('Publish to public GitHub and the live gallery? [y/N] ');
  ui.close();
  if(!/^y(es)?$/i.test(answer.trim())){console.log('Cancelled.');process.exit(0)}
}
if(!retry){
 execute('git','add','--',...paths);
 execute('git','commit','-m','Update photographs in Ink & Light Studio','--',...paths);
}
execute('git','push','origin','main');
console.log('Pushed to GitHub. Follow the Cloudflare build at https://github.com/YangLin14/ink-and-light/commit/'+git('rev-parse','HEAD')+'/checks');
