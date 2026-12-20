import {createServer} from 'node:http';
import {createHash, randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile,mkdir,rename,rm,mkdtemp} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {collections,indexPhotoRoutes,names,readRoute} from '../public/curation.js';
import {updatePhotoRoutes} from './routes.mjs';

const run=promisify(execFile);
const python=process.env.INK_PYTHON || (existsSync('/opt/anaconda3/bin/python3')?'/opt/anaconda3/bin/python3':'python3');
const convert=async(...args)=>(await run(python,['studio/photos.py',...args],{encoding:'buffer',maxBuffer:16*1024*1024})).stdout;
const host='127.0.0.1',port=Number(process.env.INK_PORT||8734),origin='http://'+host+':'+port;
const root='public/photos/',catalog=root+'credits.json';
const sizes=['thumb/','medium/',''];
const hash=data=>createHash('sha256').update(data).digest('hex');
const files=['public/index.html','public/curation.js',catalog];
const snapshot=async()=>Promise.all(files.map(path=>readFile(path,'utf8')));
const version=data=>hash(JSON.stringify(data));
const check=(truth,reason)=>{if(!truth)throw Error(reason);};
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
let inbox=[],busy=false;
async function library(){
  const data=await snapshot();
  inbox=JSON.parse(await convert('scan'));
  const imports=existsSync('.local/imports.json')?JSON.parse(await readFile('.local/imports.json','utf8')):{};
  const ids=new Set(JSON.parse(data[2]).map(p=>p.id));
  for(const item of inbox)item.used=ids.has(imports[item.key]);
  return {photos:JSON.parse(data[2]),version:version(data),inbox,groups:true,publish:true};
}

function updateHome(html,photos,previous){
  const p=photos.find(x=>x.featured===1);
  const old=previous.find(x=>x.featured===1);
  check(p&&old,'Keep at least one slideshow photo.');
  check(p.width>p.height,'The first slide needs a landscape photo.');
  html=html.replaceAll(old.file,p.file).replace(old.width+'w" imagesizes',p.width+'w" imagesizes');
  const labels={'hero-title':p.title,'hero-en':p.english,'hero-category':p.category,
    'hero-collection':names[p.category],'slide-total':String(photos.filter(x=>x.featured).length).padStart(2,'0')};
  for(const [id,value] of Object.entries(labels)){
    html=html.replace(new RegExp('id="'+id+'">[^<]*'),()=> 'id="'+id+'">'+escape(value));
  }
  return html;
}

async function save(input){
  const originals=await snapshot();
  check(input.version===version(originals),'The gallery changed. Reload before editing.');
  const before=JSON.parse(originals[2]),old=new Map(before.map(p=>[p.id,p]));
  const seen=new Set(),sources=new Set(),newFiles=[];
  const photos=input.photos.map((item,index)=>{
    const prior=old.get(item.id);
    check(prior||item.source,'Unrecognized photo');
    const p=prior?{...prior}:{id:'photo-'+randomUUID().slice(0,12)};
    check(!seen.has(p.id),'Duplicate photo');seen.add(p.id);
    for(const key of ['title','english','date','category','alt']){
      p[key]=String(item[key]||'').trim();
      check(p[key], 'Photo '+(index+1)+' needs '+key);
    }
    check(Object.hasOwn(names,p.category),'Choose a category');
    check(/^\d{4}-\d\d-\d\d$/.test(p.date)&&new Date(p.date).toISOString().startsWith(p.date),'Check date for '+p.title);
    p.collections=[...new Set(item.collections)];
    check(p.collections.length&&p.collections.every(id=>collections.some(s=>s.id===id)),'Choose a collection for '+p.title);
    p.tags=[...new Set(item.tags.map(t=>String(t).trim()).filter(Boolean))];
    for(const rank of ['featured','highlight']){
      if(Number.isInteger(item[rank])&&item[rank]>0)p[rank]=item[rank];
      else delete p[rank];
    }
    if(item.stack){
      check(/^[a-z0-9-]{1,80}$/.test(item.stack)&&Number.isInteger(item.frame)&&item.frame>=1&&item.frame<=5,'Invalid group for '+p.title);
      p.stack=item.stack;p.frame=item.frame;
    }else{
      delete p.stack;delete p.frame;
    }
    check(!(p.highlight&&p.featured),'Choose either highlight or slideshow.');
    if(item.source){
      const entry=inbox.find(x=>x.key===item.source);
      check(entry&&!sources.has(entry.key),'The inbox photo changed or was used twice. Refresh the inbox.');
      sources.add(entry.key);
      newFiles.push({p,entry});
    }
    return p;
  });
  updatePhotoRoutes(photos,old);
  for(const rank of ['featured','highlight']){
    const ranked=photos.filter(x=>x[rank]).sort((a,b)=>a[rank]-b[rank]);
    check(ranked.length,'Keep at least one photo in '+rank);
    ranked.forEach((p,i)=>p[rank]=i+1);
  }
  for(const key of new Set(photos.map(p=>p.stack).filter(Boolean))){
    const list=photos.filter(p=>p.stack===key).sort((a,b)=>a.frame-b.frame);
    check(list.length>=2&&list.length<=5,'Keep 2–5 photos in a group.');
    check(list.every((p,i)=>p.frame===i+1 && (!i||(!p.highlight&&!p.featured))),'Check the group cover for '+list[0].title);
  }
  let curation=originals[1];
  for(const s of collections){
    const members=photos.filter(p=>p.collections.includes(s.id));
    check(members.length,'Keep one photo in '+s.title);
    const row=curation.split('\n').find(line=>line.includes("['"+s.id+"',"));
    const current=row?.split("'")[7];
    check(current,'Check cover for '+s.title);
    if(!members.some(p=>p.id===current)){
      const updated=row.replace("'"+current+"'","'"+members[0].id+"'");
      curation=curation.replace(row,updated);
    }
  }
  await mkdir('.local',{recursive:true});
  const tmp=await mkdtemp('.local/render-');
  const backup='.local/history/'+Date.now();
  const moves=[];
  async function move(from,to){
    await rename(from,to);
    moves.push([from,to]);
  }
  try{
    const imports=existsSync('.local/imports.json')?JSON.parse(await readFile('.local/imports.json','utf8')):{};
    const fresh=newFiles.length?JSON.parse(await convert('scan')):[];
    for(const {p,entry} of newFiles){
      check(fresh.some(x=>x.key===entry.key),'Photo changed. Refresh inbox first.');
      check(!seen.has(imports[entry.key])||imports[entry.key]===p.id,'Already in this gallery: '+entry.name);
      for(const key of Object.keys(imports))if(imports[key]===p.id)delete imports[key];
      imports[entry.key]=p.id;
      const dir=tmp+'/'+p.id;
      await mkdir(dir);
      const {width,height,digest,capture}=JSON.parse(await convert('export',entry.name,p.category,dir));
      if(Object.keys(capture).length)p.capture=capture;
      else delete p.capture;
      p.width=width;p.height=height;p.file=p.id+'-'+digest.slice(0,12)+'.webp';
      check(!photos.some(x=>x!==p&&x.file?.endsWith('-'+digest.slice(0,12)+'.webp')),'Duplicate image: '+p.title);
    }
    const output=[updateHome(originals[0],photos,before),curation,JSON.stringify(photos,null,2)+'\n'];
    check(input.version===version(await snapshot()),'Another edit was saved. Reload the gallery.');
    for(const dir of sizes)await mkdir(backup+'/'+dir,{recursive:true});
    for(const [i,content] of output.entries())await writeFile(tmp+'/'+i,content);
    for(const {p} of newFiles){
      if(old.get(p.id)?.file===p.file)continue;
      for(const dir of sizes){
        check(!existsSync(root+dir+p.file),'File already exists');
        await move(tmp+'/'+p.id+'/'+(dir.slice(0,-1)||'large'),root+dir+p.file);
      }
    }
    for(const [i,path] of files.entries()){
      if(output[i]===originals[i])continue;
      await move(path,backup+'/'+path.split('/').at(-1));
      await move(tmp+'/'+i,path);
    }
    for(const p of before){
      if(photos.some(x=>x.file===p.file))continue;
      for(const dir of sizes)await move(root+dir+p.file,backup+'/'+dir+p.file);
    }
    if(newFiles.length){
      await writeFile(tmp+'/imports.json',JSON.stringify(imports));
      await rename(tmp+'/imports.json','.local/imports.json');
    }
    return {ok:true};
  }catch(error){
    for(const [from,to] of moves.reverse())await rename(to,from);
    throw error;
  }finally{await rm(tmp,{recursive:true,force:true});}
}

const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',svg:'image/svg+xml',woff:'font/woff'};
createServer(async(req,res)=>{
  function send(type,data,status=200){
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});
    res.end(data);
  }
  try{
    if(req.headers.host!==host+':'+port)return send('text/plain','Invalid host',403);
    const path=new URL(req.url,origin).pathname;
    if(req.method==='POST'&&(path==='/save'||path==='/publish')){
      if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send('text/plain','Invalid origin',403);
      if(busy)return send('text/plain','A save or publish is already running',409);
      busy=true;
      try{
        let data='';req.setEncoding('utf8');
        for await(const part of req){data+=part;check(data.length<5000000,'Catalog too large');}
        const input=JSON.parse(data);
        if(path==='/save')return send(mime.json,JSON.stringify(await save(input)));
        if(input.confirmed!==true)return send('text/plain','Confirmation required',400);
        check(input.version===version(await snapshot()),'Gallery changed. Reload Studio before publishing.');
        if(input.photos)await save(input);
        try{
          const {stdout}=await run(process.execPath,['studio/publish.mjs','--from-studio'],{
            env:{...process.env,GIT_TERMINAL_PROMPT:'0'},maxBuffer:2*1024*1024
          });
          const unchanged=stdout.includes('Your gallery is up to date.');
          return send(mime.json,JSON.stringify({unchanged}));
        }catch(error){
          console.error(error.stdout,error.stderr);
          const detail=(error.stderr||'').split('\n').find(line=>/fatal:|AssertionError|error:|rejected/i.test(line));
          return send(mime.json,JSON.stringify({failed:true,message:detail||'See the Studio terminal for details.'}));
        }
      }finally{busy=false;}
    }
    if(req.method!=='GET')return send('text/plain','Method not allowed',405);
    if(path==='/studio-version')return send('text/plain','publish-v5');
    if(path==='/library')return send(mime.json,JSON.stringify(await library()));
    const entry=inbox.find(x=>'/inbox/'+x.key===path);
    if(entry)return send('image/jpeg',await convert('preview',entry.name));
    // Reloaded addresses such as /preview/archive need the gallery page with the preview root as its base.
    const view=path.startsWith('/preview/')&&path!=='/preview/'&&!path.includes('.')?readRoute({pathname:path,search:'',hash:''},'/preview/'):null;
    if(view&&(view.photo?indexPhotoRoutes(JSON.parse(await readFile(catalog,'utf8')).filter(p=>!p.hidden)).has(view.photo):view.path)){
      const page=await readFile('public/index.html','utf8');
      return send(mime.html,page.replace('<base href="./">','<base href="/preview/">'));
    }
    const file=path==='/'?'studio/index.html':path==='/preview/'?'public/index.html':
      /^\/preview\/[a-z0-9/-]+\.(js|css|json|webp|woff|svg)$/.test(path)?path.replace('/preview/','public/'):'';
    if(file)return send(mime[file.split('.').at(-1)],await readFile(file));
    send('text/plain','Not found',404);
  }catch(e){
    const reason=e.stderr?.toString().trim().split('\n').at(-1)||e.message;
    send('text/plain',reason,e.code==='ENOENT'?404:400);
  }
}).listen(port,host,()=>console.log('墨光 Studio   '+origin));
