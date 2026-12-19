import {existsSync} from 'node:fs';
import {readFile,writeFile,mkdir,cp,rm} from 'node:fs/promises';
import {indexPhotoRoutes,photoPath} from '../public/curation.js';
import {homePage,photoPage,redirects} from './pages.mjs';

const catalog=JSON.parse(await readFile('public/photos/credits.json','utf8')).filter(p=>!p.hidden);
if(new Set(catalog.map(p=>p.id)).size!==catalog.length)throw Error('Duplicate photo ID');
indexPhotoRoutes(catalog);

// Ship only the catalogued files. Keep large binaries out of the Worker bundle.
const images=[];
for(const {file} of catalog){
  if(!/^[a-z0-9-]+\.webp$/.test(file))throw Error('Invalid image name '+file);
  for(const dir of ['','thumb/','medium/']){
    const path='photos/'+dir+file;
    if(!existsSync('public/'+path))throw Error('Missing image '+path);
    images.push(path);
  }
}
const pages=['index.html','gallery.js','curation.js','zoom.js','style.css','serif.woff','seal.svg','font-license.txt'];
await rm('dist/public',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});
await mkdir('dist/public/photos',{recursive:true});
await writeFile('dist/public/photos/credits.json',JSON.stringify(catalog));
for(const file of [...pages,...images])await cp('public/'+file,'dist/public/'+file);
await writeFile('dist/public/_headers','/photos/*.webp\n  Cache-Control: public, max-age=86400\n');
// Every photo gets a static page at /photo/<slug> so link previews can show it.
const template=await readFile('public/index.html','utf8');
await writeFile('dist/public/index.html',homePage(template,catalog));
await mkdir('dist/public/photo');
for(const p of catalog){
  if(!/^photo\/[a-z0-9-]+$/.test(photoPath(p)))throw Error('Invalid photo address '+photoPath(p));
  await writeFile('dist/public/'+photoPath(p)+'.html',photoPage(template,p));
}
const moved=redirects(catalog);
if(moved)await writeFile('dist/public/_redirects',moved);
const api=await readFile('server/likes.mjs','utf8');
const schema=await readFile('drizzle/0001_photo_likes.sql','utf8');
const worker=api+'\nconst schema = '+JSON.stringify(schema)+';\nconst ids = new Set('+JSON.stringify(catalog.map(p=>p.id))+');\n'+`
export default {async fetch(request,env) {
  const path=new URL(request.url).pathname;
  if(path.startsWith('/api/'))return likes(request,env.DB,ids,schema);
  const response=await env.ASSETS.fetch(request);
  if(path!=='/photos/credits.json'||!env.DB)return response;
  const result=new Response(response.body,response);
  result.headers.set('X-Likes-API','/api/likes');
  return result;
}};
`;
await writeFile('dist/server/index.js',worker);
if (existsSync('.openai')) await cp('.openai','dist/.openai',{recursive:true});
await cp('drizzle','dist/drizzle',{recursive:true});
