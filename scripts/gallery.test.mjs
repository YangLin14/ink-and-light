import {test} from 'node:test';
import assert from 'node:assert/strict';
import {likes} from '../server/likes.mjs';
import {localDatabase} from '../server/local-db.mjs';
test('independent visitors share totals and repeated likes stay idempotent',async()=>{
  const db=localDatabase(),ids=new Set(['mist']),origin='https://portfolio.test';
  const read=async(cookie='')=>likes(new Request(origin+'/api/likes',{headers:{cookie}}),db,ids);
  const visitor=async()=>(await read()).headers.get('set-cookie').split(';')[0];
  const vote=(cookie,liked,id='mist')=>likes(new Request(origin+'/api/likes/'+id,{method:'PUT',headers:{cookie,origin},body:JSON.stringify({liked})}),db,ids);
  const a=await visitor(),b=await visitor();
  assert.deepEqual(await (await vote(a,true)).json(),{count:1,liked:true});
  assert.deepEqual(await (await vote(a,true)).json(),{count:1,liked:true});
  assert.deepEqual((await (await read(b)).json()).mist,{count:1,liked:false});
  assert.deepEqual(await (await vote(b,true)).json(),{count:2,liked:true});
  assert.deepEqual(await (await vote(a,false)).json(),{count:1,liked:false});
  assert.equal((await vote(a,true,'missing')).status,404);
});
