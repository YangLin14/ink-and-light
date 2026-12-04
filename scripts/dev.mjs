import {createServer} from 'node:http';
import {mkdirSync} from 'node:fs';
import {localDatabase} from '../server/local-db.mjs';
import './build.mjs';
const {default:worker}=await import('../dist/server/index.js');
mkdirSync('.local',{recursive:true});
const DB=localDatabase('.local/gallery.db');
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
    const response=await worker.fetch(new Request(new URL(req.url,base),input),{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){console.error(error);res.writeHead(500);res.end();}
}).listen(port,'0.0.0.0');
