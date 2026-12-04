import {existsSync} from 'node:fs';
import {readdir,readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {join,extname} from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.woff':'font/woff','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'};
const assets={};
async function collect(dir='') {
  for(const entry of await readdir(join('public',dir),{withFileTypes:true})){
    const file=join(dir,entry.name);
    if(entry.isDirectory()){await collect(file);continue;}
    const bytes=await readFile(join('public',file));
    assets['/'+file]=[types[extname(file)]||'application/octet-stream',bytes.toString('base64')];
  }
}
await collect();
const catalog=JSON.parse(await readFile('public/photos/credits.json','utf8'));
for(const p of catalog)if(!assets['/photos/'+p.file])throw Error('Missing image '+p.file);
if(new Set(catalog.map(p=>p.id)).size!==catalog.length)throw Error('Duplicate photo ID');
const api=await readFile('server/likes.mjs','utf8');
const worker=api+'\nconst assets='+JSON.stringify(assets)+';\nconst ids = new Set('+JSON.stringify(catalog.map(p=>p.id))+');\n'+`
export default {async fetch(request,env) {
  const path=new URL(request.url).pathname;
  if(path.startsWith('/api/'))return likes(request,env.DB,ids);
  const entry=assets[path==='/'?'/index.html':path];
  if(!entry)return new Response('Not found',{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  const headers={'Content-Type':entry[0],'Cache-Control':path.endsWith('.webp')?'public, max-age=86400':'no-cache','X-Content-Type-Options':'nosniff'};
  return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(entry[1]),c=>c.charCodeAt(0)),{headers});
}};
`;
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',worker);
if (existsSync('.openai')) await cp('.openai','dist/.openai',{recursive:true});
await cp('drizzle','dist/drizzle',{recursive:true});
