import {test} from 'node:test';
import assert from 'node:assert/strict';
import {likes} from '../server/likes.mjs';
import {localDatabase} from '../server/local-db.mjs';
test('favorites are private per visitor, repeat saves are idempotent and counts stay hidden',async()=>{
  const db=localDatabase(),ids=new Set(['mist']),origin='https://portfolio.test';
  const read=async(cookie='')=>likes(new Request(origin+'/api/likes',{headers:{cookie}}),db,ids);
  const visitor=async()=>(await read()).headers.get('set-cookie').split(';')[0];
  const vote=(cookie,liked,id='mist')=>likes(new Request(origin+'/api/likes/'+id,{method:'PUT',headers:{cookie,origin},body:JSON.stringify({liked})}),db,ids);
  const a=await visitor(),b=await visitor();
  assert.deepEqual(await (await vote(a,true)).json(),{liked:true});
  assert.deepEqual(await (await vote(a,true)).json(),{liked:true});
  assert.deepEqual(await (await read(a)).json(),{mist:{liked:true}});
  assert.deepEqual(await (await read(b)).json(),{});
  assert.deepEqual(await (await vote(b,true)).json(),{liked:true});
  assert.deepEqual(await (await vote(a,false)).json(),{liked:false});
  assert.deepEqual(await (await read(a)).json(),{});
  assert.deepEqual(await (await read(b)).json(),{mist:{liked:true}});
  assert.equal((await vote(a,true,'missing')).status,404);
});

test('every photo has a valid calendar date in YYYY-MM-DD format',async()=>{
  const {readFile}=await import('node:fs/promises');
  const catalog=JSON.parse(await readFile(new URL('../public/photos/credits.json',import.meta.url),'utf8'));
  for(const {file,date} of catalog){
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/,file);
    assert.equal(new Date(date).toISOString().slice(0,10),date,file);
  }
});

test('the gallery ships a complete set of responsive WebPs for each photo',async()=>{
  const {readFile,readdir}=await import('node:fs/promises');
  const root=new URL('../public/photos/',import.meta.url);
  const catalog=JSON.parse(await readFile(new URL('credits.json',root),'utf8'));
  const files=catalog.map(p=>p.file).sort();
  assert.equal(new Set(files).size,catalog.length);
  assert.equal(new Set(catalog.map(p=>p.id)).size,catalog.length);
  const profiles=new Map();
  for(const [folder,edge] of [['thumb/',720],['medium/',1440],['',2400]]){
    const dir=new URL(folder,root);
    assert.deepEqual((await readdir(dir)).filter(name=>name.endsWith('.webp')).sort(),files);
    for(const p of catalog){
      const data=await readFile(new URL(p.file,dir));
      assert.equal(data.toString('ascii',8,12),'WEBP',p.file);
      // Profiled WebPs store VP8X and ICCP chunks before the image frame.
      const chunks=new Map();
      for(let pos=12;pos<data.length;){
        const size=data.readUInt32LE(pos+4);
        assert.ok(pos+8+size<=data.length,p.file);
        chunks.set(data.toString('ascii',pos,pos+4),data.subarray(pos+8,pos+8+size));
        pos+=8+size+(size%2);
      }
      assert.ok(!chunks.has('EXIF')&&!chunks.has('XMP '),p.file);
      const profile=chunks.get('ICCP');
      if(profile)assert.equal(profile.toString('ascii',36,40),'acsp',p.file);
      if(profiles.has(p.file))assert.deepEqual(profile,profiles.get(p.file),p.file);
      else profiles.set(p.file,profile);
      const frame=chunks.get('VP8 ');
      assert.ok(frame,p.file);
      const w=frame.readUInt16LE(6)&0x3fff,h=frame.readUInt16LE(8)&0x3fff;
      assert.equal(Math.max(w,h),edge,p.file);
      assert.ok(Math.abs(w/h-p.width/p.height)<0.01,p.file);
      if(!folder)assert.deepEqual([w,h],[p.width,p.height],p.file);
    }
  }
  const hero=catalog.find(p=>p.featured===1);
  const page=await readFile(new URL('../index.html',root),'utf8');
  assert.ok(page.includes('href="photos/medium/'+hero.file+'"'));
});

import {availableSubjects,collections,exposureLabel,findPhotos,indexFrames,indexPhotoRoutes,photoPath,readRoute,archivePath,collectionPath,routeTitle,stories,subjectLabels} from '../public/curation.js';
import {homePage,monthRange,photoPage,previewImage,redirects,site,sitePages} from './pages.mjs';
import {updatePhotoRoutes} from '../studio/routes.mjs';
import {readFile} from 'node:fs/promises';
const visible=JSON.parse(await readFile(new URL('../public/photos/credits.json',import.meta.url),'utf8')).filter(p=>!p.hidden);

test('viewer formats short and long exposures and skips unavailable settings',()=>{
  assert.equal(exposureLabel({aperture:7.1,shutter:'1/125',focalLength:85,iso:5000}),'ƒ/7.1 · 1/125 s · 85mm · ISO 5000');
  assert.equal(exposureLabel({aperture:4,shutter:'15',focalLength:24,iso:6400}),'ƒ/4 · 15 s · 24mm · ISO 6400');
  assert.equal(exposureLabel({shutter:'0.3',iso:320}),'0.3 s · ISO 320');
  assert.equal(exposureLabel(), '');
});

test('capture data contains only public camera settings with valid values',()=>{
  for(const {file,capture} of visible){
    if(!capture)continue; // Studio also accepts exports without EXIF.
    for(const [key,value] of Object.entries(capture)){
      assert.ok(['camera','aperture','shutter','focalLength','iso'].includes(key),file);
      if(key==='camera')assert.ok(typeof value==='string'&&value.trim(),file);
      else if(key==='shutter'){
        assert.match(value,/^(?:1\/[1-9]\d*|\d+(?:\.\d+)?)$/,file);
        assert.ok(parseFloat(value)>0,file);
      }else assert.ok(Number.isFinite(value)&&value>0,file);
    }
  }
});

const read=(url,root='/')=>readRoute(new URL(url,site),root);
const open=(routes,url)=>routes.get(read(url).photo);
test('each photo address and older hash link opens the same individual frame',()=>{
  const routes=indexPhotoRoutes(visible);
  for(const p of visible){
    assert.match(photoPath(p),/^photo\/[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(open(routes,'/'+photoPath(p)),p);
    assert.equal(routes.get(read('/preview/'+photoPath(p),'/preview/').photo),p);
    assert.equal(open(routes,'/#photos/'+photoPath(p).slice(6)),p);
    assert.equal(open(routes,'/#photo/'+p.id),p);
    for(const alias of p.aliases||[])assert.equal(open(routes,'/photo/'+alias),p);
  }
  for(const url of ['/','/#archive?series=stars','/#about','/photo/','/photos/x.webp'])assert.equal(open(routes,url),undefined);
});

test('photo pages carry their own link preview and load the gallery from the site root',async()=>{
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const p=visible.find(x=>x.id==='the-patterned-chair')||visible[0];
  const page=photoPage(template,p);
  const meta=key=>page.match(new RegExp('<meta (?:property|name)="'+key+'" content="([^"]*)">'))?.[1];
  assert.ok(page.includes('<base href="../">'));
  assert.equal(meta('og:url'),site+'/'+photoPath(p));
  assert.ok(page.includes('<link rel="canonical" href="'+site+'/'+photoPath(p)+'">'));
  assert.equal(meta('og:title'),[p.title,p.english].join(' · ').replaceAll('&','&amp;'));
  assert.equal(meta('og:description'),'墨光 Ink &amp; Light — Yang Lin');
  assert.equal(meta('og:site_name'),'墨光 Ink &amp; Light');
  assert.ok(meta('og:image').startsWith(site+'/photos/'));
  assert.ok(meta('og:image:alt'));
  assert.equal(meta('twitter:card'),'summary_large_image');
  assert.ok(page.includes('href="photos/thumb/'+p.file+'"'));
  assert.equal(page.match(/<title>/g).length,1);
  const home=homePage(template,visible);
  assert.equal(home.match(/property="og:url" content="([^"]*)"/)[1],site+'/');
  assert.ok(home.includes('<base href="./">'));
  assert.ok(template.includes('<base href="./">'));
  const tricky={...p,title:'"<夜>"',english:'Rock & Roll',alt:'a "quoted" <alt>'};
  assert.ok(photoPage(template,tricky).includes('content="&quot;&lt;夜&gt;&quot; · Rock &amp; Roll"'));
});

test('every view has a clean address, and older hash links map to the same view',()=>{
  const stars=collections.find(s=>s.id==='stars');
  const cases={
    '/':['top',''],'/index.html':['top',''],'/#top':['top',''],
    '/highlights':['highlights','highlights'],'/#highlights':['highlights','highlights'],
    '/collections':['collections','collections'],'/#collections':['collections','collections'],
    '/about':['about','about'],'/#about':['about','about'],
    '/archive':['archive','archive'],'/#archive':['archive','archive'],'/#collection':['archive','archive'],
    '/favorites':['archive','favorites'],'/#archive?series=favorites':['archive','favorites'],
    '/collection/under-the-stars':['archive','collection/under-the-stars'],
    '/archive?series=stars':['archive','collection/under-the-stars'],
    '/#archive?series=stars&category=剪影':['archive','collection/under-the-stars?category=%E5%89%AA%E5%BD%B1'],
    '/archive?category=人物&period=2026-11&sort=curated':['archive','archive?category=%E4%BA%BA%E7%89%A9&period=2026-11'],
    '/collection/not-a-collection':['top',''],'/?fbclid=x':['top',''],
    '/archive.html':['archive','archive'],'/collection/under-the-stars.html':['archive','collection/under-the-stars'],'/about.html':['about','about']
  };
  for(const [url,[section,path]] of Object.entries(cases)){
    const route=read(url);
    assert.deepEqual([route.section,route.path],[section,path],url);
  }
  assert.equal(read('/collection/under-the-stars?category=剪影').filters.category,'剪影');
  assert.equal(read('/preview/collection/under-the-stars','/preview/').filters.series,'stars');
  assert.equal(read('/photo/x').photo,'photo/x');
  assert.equal(read('/about#archive').path,'archive');
  assert.equal(read('/collection/under-the-stars#about').path,'about');
  assert.equal(read('/archive#unrelated').path,'archive');
  assert.equal(read('/#about-title').path,'');
  assert.throws(()=>sitePages('<base href="./">',visible.map(p=>({...p,featured:undefined}))),/first slide/);
  assert.equal(read('/photo/x.html').photo,'photo/x');
  assert.equal(read('/gallery/collection/under-the-stars','/gallery/').filters.series,'stars');
  assert.equal(collectionPath(stars),'collection/under-the-stars');
  assert.equal(archivePath({series:'stars',q:'流星 2026'}),'collection/under-the-stars?q=%E6%B5%81%E6%98%9F+2026');
  for(const s of collections){
    assert.equal(read('/'+collectionPath(s)).filters.series,s.id,s.id);
    assert.equal(read('/'+collectionPath(s)).path,collectionPath(s));
  }
  assert.equal(routeTitle(read('/collection/under-the-stars')),'星夜之約 · Under the Stars｜墨光 Ink & Light');
  assert.equal(routeTitle(read('/favorites')),'心之所藏 Favorites｜墨光 Ink & Light');
});

test('the build writes a page for every view, with collection previews and a private favorites page',async()=>{
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const pages=sitePages(template,visible);
  for(const path of ['index','highlights','collections','archive','about','favorites'])assert.ok(pages.has(path),path);
  for(const s of collections)assert.ok(pages.has(collectionPath(s)),s.id);
  for(const p of visible)assert.ok(pages.has(photoPath(p)),p.id);
  const stars=pages.get('collection/under-the-stars');
  const count=findPhotos(visible,{series:'stars'}).length;
  assert.ok(stars.includes('<meta property="og:title" content="星夜之約 · Under the Stars">'));
  assert.ok(stars.includes('content="'+count+(count===1?' photograph · ':' photographs · ')));
  assert.ok(stars.includes(stories.stars.zh.split('\n')[0]));
  assert.ok(stars.includes('<link rel="canonical" href="'+site+'/collection/under-the-stars">'));
  const favorites=pages.get('favorites');
  assert.ok(favorites.includes('<meta name="robots" content="noindex">'));
  assert.ok(!favorites.includes('og:')&&!favorites.includes('canonical'));
  // Relative bases keep the build working under a subfolder.
  for(const [path,html] of pages)assert.ok(html.includes('<base href="'+(path.includes('/')?'../':'./')+'">'),path);
  assert.equal(monthRange(['2026-12-01','2026-12-20']),'December 2026');
  assert.equal(monthRange(['2026-12-01','2026-08-20']),'August – December 2026');
  assert.equal(monthRange(['2025-08-01','2026-12-20']),'August 2025 – December 2026');
});

test('in-page navigation produces the same head as loading each generated page',async()=>{
  const {viewMeta,headTags,siteUrl}=await import('../public/curation.js');
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const pages=sitePages(template,visible);
  const routes=indexPhotoRoutes(visible);
  const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  for(const [path,html] of pages){
    // Studio and local servers still name the public site in the canonical link.
    const route=readRoute(new URL('http://127.0.0.1:8734/preview/'+(path==='index'?'':path)),'/preview/');
    const meta=viewMeta(visible,route,routes.get(route.photo));
    assert.ok(html.includes('<title>'+escape(meta.title)+'</title>'),path);
    for(const [,attrs] of headTags(meta)){
      const [key,value]=Object.entries(attrs).at(-1);
      assert.ok(html.includes(key+'="'+escape(value)+'"'),path+' '+JSON.stringify(attrs));
    }
  }
  const favorites=headTags(viewMeta(visible,read('/favorites')));
  assert.deepEqual(favorites,[['meta',{name:'robots',content:'noindex'}]]);
  const filtered=headTags(viewMeta(visible,read('/collection/under-the-stars?category=剪影')));
  assert.equal(filtered.find(([,a])=>a.rel==='canonical')[1].href,siteUrl+'/collection/under-the-stars');
  // The served page and the page after the script runs agree for a filtered address.
  const served=pages.get('archive'),rendered=headTags(viewMeta(visible,read('/archive?q=night')));
  for(const [,attrs] of rendered)assert.ok(served.includes(Object.values(attrs).at(-1).replaceAll('&','&amp;')),JSON.stringify(attrs));
  // Fallback section links stay on the loaded page.
  for(const path of ['about','collection/under-the-stars','photo/'+photoPath(visible[0]).slice(6)]){
    const html=pages.get(path),base=html.match(/<base href="([^"]*)">/)[1];
    for(const [,href] of html.matchAll(/<a [^>]*href="([^"]*#[^"]*)"/g)){
      assert.equal(new URL(href,new URL(base,site+'/'+path)).pathname,'/'+path,path+' '+href);
    }
  }
});

test('every preview image is at least 900 pixels wide and aliases redirect to the current title',()=>{
  for(const p of visible){
    const image=previewImage(p);
    assert.ok(image.width>=900||image.width===p.width,p.file);
    assert.ok(Math.abs(image.width/image.height-p.width/p.height)<0.01,p.file);
  }
  assert.equal(redirects([{id:'a',english:'New Name',aliases:['old-name']}]),'/photo/old-name /photo/new-name 301\n');
});

test('Studio keeps old links through title changes, punctuation, duplicates and reordering',()=>{
  const first={id:'first',english:'The Captain’s Invitation'};
  const second={id:'the-captains-invitation',english:'Café & Rain'};
  const previous=photos=>new Map(photos.map(p=>[p.id,p]));
  const renamed={...first,english:'Café and Rain'};
  const added={id:'new',english:'The Captain\'s Invitation'};
  const next=[added,renamed,second];
  updatePhotoRoutes(next,previous([first,second]));
  const routes=indexPhotoRoutes(next);
  assert.equal(photoPath(second),'photo/cafe-and-rain');
  assert.equal(photoPath(renamed),'photo/cafe-and-rain-2');
  assert.equal(photoPath(added),'photo/the-captains-invitation-2');
  assert.equal(open(routes,'/#photo/the-captains-invitation'),second);
  assert.equal(open(routes,'/#photos/the-captains-invitation'),renamed);
  assert.equal(open(routes,'/photo/the-captains-invitation'),renamed);
  assert.equal(redirects(next),'/photo/the-captains-invitation /photo/cafe-and-rain-2 301\n');
  const reverted={...renamed,english:first.english};
  const final=[second,reverted,added];
  updatePhotoRoutes(final,previous(next));
  assert.equal(photoPath(reverted),photoPath(first));
  assert.equal(indexPhotoRoutes(final).get(photoPath(renamed)),reverted);
  assert.throws(()=>indexPhotoRoutes([first,renamed]),/Duplicate photo route/);
});

test('highlights and collections reference public photos without duplicating work',()=>{
  const picks=visible.filter(p=>p.highlight);
  const slides=visible.filter(p=>p.featured);
  assert.deepEqual(slides.map(p=>p.featured).sort((a,b)=>a-b),slides.map((_,i)=>i+1));
  assert.ok(picks.length);
  assert.deepEqual(picks.map(p=>p.highlight).sort((a,b)=>a-b),picks.map((_,i)=>i+1));
  assert.ok(picks.every(p=>!p.featured));
  const ids=new Set(collections.map(s=>s.id));
  assert.equal(ids.size,collections.length);
  for(const p of visible){
    assert.ok(p.collections?.length && p.collections.every(id=>ids.has(id)),p.id);
    assert.equal(new Set(p.collections).size,p.collections.length,p.id);
  }
  for(const {id,cover} of collections){
    assert.ok(findPhotos(visible,{series:id}).some(p=>p.id===cover),id);
  }
});

test('search combines tags, bilingual titles, date, collection and secondary subjects',()=>{
  const results=findPhotos(visible,{category:'人物',series:'stars',period:'2026-12',q:'silhouette 2026.12.14'});
  assert.ok(results.some(p=>p.id==='meteors-3052'));
  assert.ok(results.every(p=>p.date==='2026-12-14' && p.tags.includes('人物') && p.collections.includes('stars')));
  const star=visible.find(p=>p.id==='meteors-3052');
  const query=star.title+' '+star.english.toUpperCase()+' 2026/12/14';
  assert.equal(findPhotos(visible,{q:query})[0].id,star.id);
  assert.deepEqual(findPhotos(visible,{q:star.title,series:'anime'}),[]);
  assert.ok(findPhotos(visible,{category:'動漫展',q:'cosplay'}).length);
  assert.ok(findPhotos(visible,{category:'動漫展',q:'figurines'}).length);
});

test('archive subjects narrow the current selection, including secondary tags',()=>{
  const portrait={category:'動漫展',tags:['人物','扮裝']};
  const figure={category:'動漫展',tags:['靜物','模型']};
  const sketch={category:'動漫展',tags:['插畫','靜物']};
  const group=[portrait,figure,sketch];
  assert.deepEqual(availableSubjects(group),['人物','靜物']);
  assert.deepEqual(availableSubjects(group,'anime'),['人物','靜物','插畫']);
  assert.deepEqual(findPhotos(group,{category:'人物'}),[portrait]);
  assert.deepEqual(findPhotos(group,{category:'靜物'}),[figure,sketch]);
  assert.deepEqual(findPhotos(group,{category:'動漫展'}),group);
  assert.deepEqual(availableSubjects([portrait],'anime'),[]);
  assert.deepEqual(availableSubjects([]),[]);
});

test('every offered filter is bilingual and returns a useful subset of its collection',()=>{
  for(const series of ['',...collections.map(s=>s.id)]){
    const selection=findPhotos(visible,{series});
    for(const category of availableSubjects(selection,series)){
      assert.ok(subjectLabels[category],category);
      const matches=findPhotos(visible,{series,category});
      assert.ok(matches.length>0&&matches.length<selection.length,series+category);
    }
  }
});

test('collection stories and their curated order preserve all member photos',()=>{
  for(const {id} of collections){
    const story=stories[id];
    assert.ok(story.zh&&story.en,id);
    const members=visible.filter(p=>p.collections.includes(id));
    const ordered=findPhotos(visible,{series:id,sort:'curated'});
    assert.deepEqual(new Set(ordered),new Set(members));
    const anchors=[...story.start,...story.end];
    assert.deepEqual(ordered.filter(p=>anchors.includes(p.id)).map(p=>p.id),anchors.filter(key=>members.some(p=>p.id===key)));
  }
});

test('archive sorts by date while retaining curated order for ties',()=>{
  const photos=[{date:'2026-08-04'},{date:'2026-02-05'},{date:'2026-08-04'}];
  const [a,b,c]=photos;
  assert.deepEqual(findPhotos(photos,{sort:'newest'}),[a,c,b]);
  assert.deepEqual(findPhotos(photos,{sort:'oldest'}),[b,a,c]);
  assert.deepEqual(findPhotos(photos,{period:'2026-08'}),[a,c]);
  assert.deepEqual(findPhotos(photos,{period:'2026'}),[a,b,c]);
  assert.deepEqual(photos,[a,b,c]);
});

test('the default Archive defers complete homepage groups and follows Studio edits',()=>{
  const slide={featured:1},pick={stack:'a',frame:1,highlight:1},alt={stack:'a',frame:2};
  const first={},last={};
  const photos=[alt,slide,first,pick,last];
  const {archiveEntries,framesOf}=indexFrames(photos);
  assert.deepEqual(archiveEntries(photos).flatMap(framesOf),[first,last,pick,alt,slide]);
  delete pick.highlight;
  last.highlight=1;
  assert.deepEqual(archiveEntries(photos,{sort:'curated'}).flatMap(framesOf),[pick,alt,first,slide,last]);
  assert.deepEqual(photos,[alt,slide,first,pick,last]);
});

test('search, filters, collections, favorites and date sorts preserve their selection order',()=>{
  const {archiveEntries,covers}=indexFrames(visible);
  for(const filters of [{q:'2026'},{category:'人物'},{period:'2026-08'},{sort:'oldest'},{sort:'newest'},
    ...collections.map(s=>({series:s.id}))]){
    const matches=findPhotos(visible,filters);
    assert.deepEqual(archiveEntries(matches,filters),covers(matches,filters.sort));
  }
  assert.deepEqual(archiveEntries(visible,{series:'favorites'}),visible);
});

test('first visitor initializes a fresh D1 table and untrusted votes fail',async()=>{
  const db=localDatabase(),origin='https://portfolio.test',ids=new Set(['mist']);
  db.prepare('DROP TABLE photo_likes').bind().run();
  const schema=await readFile(new URL('../drizzle/0001_photo_likes.sql',import.meta.url),'utf8');
  const result=await likes(new Request(origin+'/api/likes'),db,ids,schema);
  assert.deepEqual(await result.json(),{});
  assert.equal(result.headers.get('cache-control'),'private, no-store');
  const cookie=result.headers.get('set-cookie').split(';')[0];
  const vote=new Request(origin+'/api/likes/mist',{method:'PUT',headers:{cookie,origin:'https://elsewhere.test'},body:'{"liked":true}'});
  assert.equal((await likes(vote,db,ids,schema)).status,403);
});

test('each group has one ordered cover and every visible frame can be reached',()=>{
  const {framesOf,covers,archiveEntries}=indexFrames(visible);
  const entries=archiveEntries(visible);
  const original=covers(visible);
  assert.deepEqual(entries,[...original.filter(p=>!p.featured&&!p.highlight),...original.filter(p=>p.featured||p.highlight)]);
  const reached=entries.flatMap(framesOf);
  assert.equal(reached.length,visible.length);
  assert.deepEqual(new Set(reached),new Set(visible));
  for(const p of entries.filter(p=>p.stack)){
    const group=framesOf(p);
    assert.equal(p,group[0]);
    assert.ok(group.length>=2 && group.length<=5,p.stack);
    assert.deepEqual(group.map(x=>x.frame),group.map((_,i)=>i+1));
    assert.ok(group.slice(1).every(x=>!x.highlight&&!x.featured),p.stack);
  }
});

test('an alternate can lead a search result or a sorted group without losing its other frames',()=>{
  const cover={stack:'m',frame:1},single={},other={stack:'m',frame:2};
  const photos=[other,single,cover];
  const {framesOf,covers}=indexFrames(photos);
  assert.deepEqual(covers(photos),[cover,single]);
  assert.deepEqual(covers([other]),[other]);
  assert.deepEqual(covers(photos,'newest'),[other,single]);
  assert.deepEqual(framesOf(other),[cover,other]);
  assert.deepEqual(framesOf(single),[single]);
});
