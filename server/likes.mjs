const sql = {
  all: 'SELECT photo_id, COUNT(*) AS count, MAX(visitor = ?) AS liked FROM photo_likes GROUP BY photo_id',
  one: 'SELECT COUNT(*) AS count, COALESCE(MAX(visitor = ?),0) AS liked FROM photo_likes WHERE photo_id = ?',
  add: 'INSERT OR IGNORE INTO photo_likes(photo_id, visitor) VALUES (?, ?)',
  remove: 'DELETE FROM photo_likes WHERE photo_id = ? AND visitor = ?'
};
function json(data, status=200, cookie) {
  const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
  if(cookie)headers['Set-Cookie']=cookie;
  return new Response(JSON.stringify(data),{status,headers});
}
export async function likes(request,db,validIds,schema) {
  if(!db)return json({error:'likes unavailable'},503);
  const url=new URL(request.url);
  const visitor=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)ink_visitor=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if(request.method==='GET'&&url.pathname==='/api/likes'){
    const key=visitor||crypto.randomUUID();
    const read=()=>db.prepare(sql.all).bind(key).all();
    let results;
    try{({results}=await read());}
    catch(error){
      // Bootstrap a newly provisioned D1 database only on its first read.
      if(!schema||!error.message.includes('no such table: photo_likes'))throw error;
      await db.prepare(schema).run();
      ({results}=await read());
    }
    const state=Object.fromEntries(results.filter(row=>validIds.has(row.photo_id)).map(row=>[row.photo_id,{count:row.count,liked:!!row.liked}]));
    const secure=url.protocol==='https:'?'; Secure':'';
    return json(state,200,visitor?undefined:'ink_visitor='+key+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000'+secure);
  }
  const id=url.pathname.slice('/api/likes/'.length);
  if(!url.pathname.startsWith('/api/likes/')||!validIds.has(id))return json({error:'unknown photo'},404);
  if(request.method!=='PUT')return json({error:'method not allowed'},405);
  if(!visitor||request.headers.get('Origin')!==url.origin)return json({error:'invalid visitor or origin'},403);
  const body=await request.json().catch(()=>null);
  if(typeof body?.liked!=='boolean')return json({error:'expected a boolean'},400);
  const [,result]=await db.batch([
    db.prepare(body.liked?sql.add:sql.remove).bind(id,visitor),
    db.prepare(sql.one).bind(visitor,id)
  ]);
  return json({count:result.results[0].count,liked:!!result.results[0].liked});
}
