import {createServer} from 'node:http';
import {existsSync,mkdirSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {localDatabase} from '../server/local-db.mjs';
import './build.mjs';
const {default:worker}=await import('../dist/server/index.js');
mkdirSync('.local',{recursive:true});
const DB=localDatabase('.local/gallery.db');
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.woff':'font/woff','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'};
// Mirror Cloudflare: extensionless pages such as /archive and redirects for renamed titles.
const moved=new Map(existsSync('dist/public/_redirects')?(await readFile('dist/public/_redirects','utf8')).trim().split('\n').map(line=>line.split(' ')):[]);
const ASSETS={async fetch(request){
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  const path=new URL(request.url).pathname;
  if(moved.has(path))return new Response(null,{status:301,headers:{Location:moved.get(path)}});
  const file=path==='/'?'/index.html':/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(path)?path+'.html':path;
  const type=types[extname(file)];
  if(!type||!/^\/[a-z0-9/-]+\.[a-z]+$/.test(file))return new Response(null,{status:404});
  try{
    const data=await readFile('dist/public'+file);
    return new Response(request.method==='HEAD'?null:data,{headers:{
      'Content-Type':type,'Content-Length':String(data.length),
      'Cache-Control':type==='image/webp'?'public, max-age=86400':'no-cache',
      'X-Content-Type-Options':'nosniff'
    }});
  }catch(error){
    if(error.code==='ENOENT')return new Response(null,{status:404});
    throw error;
  }
}};
const port=Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||3000;
createServer(async(req,res)=>{
  try{
    const base='http://'+req.headers.host;
    const headers=new Headers(req.headers);
    // The managed preview terminates TLS before forwarding to this HTTP server.
    const origin=headers.get('origin');
    if(origin&&new URL(origin).host===req.headers.host)headers.set('origin',base);
    const input={method:req.method,headers};
    if(!['GET','HEAD'].includes(req.method)){input.body=req;input.duplex='half';}
    const response=await worker.fetch(new Request(new URL(req.url,base),input),{DB,ASSETS});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){console.error(error);res.writeHead(500);res.end();}
}).listen(port,'0.0.0.0');
