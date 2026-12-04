const $ = id => document.getElementById(id);
const paths = {
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/>',
  left:'<path d="m14 5-7 7 7 7"/>',right:'<path d="m10 5 7 7-7 7"/>', down:'<path d="m6 9 6 6 6-6"/>',
  pause:'<path d="M9 5v14M15 5v14" stroke-width="2.5"/>', play:'<path d="m8 4 11 8-11 8z" fill="currentColor"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',sort:'<path d="M4 6h16M4 12h11M4 18h6"/>',
  heart:'<path d="M20.7 4.8a5.3 5.3 0 0 0-7.6 0L12 6l-1.1-1.2a5.3 5.3 0 0 0-7.6 7.5L12 21l8.7-8.7a5.3 5.3 0 0 0 0-7.5z"/>'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[name]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML=icon(el.dataset.icon); });
const photos = await fetch('/photos/credits.json').then(r=>r.json());
const features = photos.filter(p=>p.featured).sort((a,b)=>a.featured-b.featured);
const names = {風景:'Landscape', 日常:'Everyday', 人物:'Portrait', 教會:'Church', 家人:'Family'};
const categoryNames = [...new Set(['風景','日常','人物','教會','家人', ...photos.map(p=>p.category)])].filter(c=>photos.some(p=>p.category===c));
let category='全部', slide=0, timer, opener, sequence=[], current=null, votes={}, ready=false;
const pending=new Set(), reduced=matchMedia('(prefers-reduced-motion: reduce)');
let playing=!reduced.matches;
const viewer=$('viewer'), image=$('picture');
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node;};
const path=p=>'/photos/'+encodeURIComponent(p.file);
const summary=p=>votes[p.id]||{count:0,liked:false};
const likeLabel=p=>(summary(p).liked?'取消讚':'按讚')+'，'+p.title;

function renderLike(button,p){
  const {liked,count}=summary(p);
  button.innerHTML=icon('heart')+'<span>'+ (ready?count:'—')+'</span>';
  button.setAttribute('aria-pressed',String(liked));
  button.setAttribute('aria-label',likeLabel(p));
  button.disabled=!ready||pending.has(p.id);
}
function filtered(){
  const list=photos.filter(p=>category==='全部'||p.category===category);
  return $('sort').value==='likes'?list.sort((a,b)=>summary(b).count-summary(a).count):list;
}
function renderGrid(){
  const focused=document.activeElement?.dataset.focus;
  const items=filtered(), frag=document.createDocumentFragment();
  $('photo-count').textContent=items.length+' 幅作品';
  items.forEach((p,n)=>{
    const card=el('article','card'), tile=el('button','tile'), img=el('img');
    tile.setAttribute('aria-label','放大觀看'+p.title);tile.dataset.focus='open-'+p.id;
    img.src=path(p);img.alt=p.alt;img.loading=n<3?'eager':'lazy';img.width=p.width;img.height=p.height;
    if(p.position)img.style.objectPosition=p.position;
    tile.append(img);tile.onclick=()=>openPhoto(p,items,tile);
    const caption=el('div','caption'),label=el('div'),like=el('button','like');
    label.append(el('h3','',p.title),el('p','category-name',p.category+(names[p.category]?' / '+names[p.category]:'')));
    renderLike(like,p);like.dataset.focus='like-'+p.id;like.onclick=()=>changeLike(p,!summary(p).liked);
    caption.append(label,like);card.append(tile,caption);frag.append(card);
  });
  $('grid').replaceChildren(frag);
  if(focused)document.querySelector('[data-focus="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
}
for(const c of ['全部',...categoryNames]){
  const b=el('button','filter',c);b.setAttribute('aria-pressed',String(c===category));
  b.onclick=()=>{category=c;for(const node of $('categories').children)node.setAttribute('aria-pressed',String(node===b));renderGrid();};
  $('categories').append(b);
}
$('sort').onchange=renderGrid;
const status=msg=>{ $('status').textContent=msg; };
async function loadLikes(){
  try{
    const res=await fetch('/api/likes',{cache:'no-store'});
    if(!res.ok)throw Error();
    votes=await res.json();ready=true;
  }catch{status('暫時無法載入按讚數，請稍後重新整理。');}
  renderGrid();if(current)renderLike($('picture-like'),current);
}
async function changeLike(p,liked){
  if(!ready||pending.has(p.id)||summary(p).liked===liked)return;
  pending.add(p.id);
  try{
    const res=await fetch('/api/likes/'+encodeURIComponent(p.id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({liked})});
    if(!res.ok)throw Error();
    votes[p.id]=await res.json();status('');
    if(liked&&viewer.open&&current===p){const heart=document.querySelector('.burst');heart.classList.remove('flash');void heart.offsetWidth;heart.classList.add('flash');}
  }catch{status('按讚沒有儲存成功，請再試一次。');}
  finally{pending.delete(p.id);renderGrid();if(current)renderLike($('picture-like'),current);}
}
features.forEach((p,n)=>{const img=el('img','hero-image');img.src=path(p);img.alt='';img.fetchPriority=n===0?'high':'low';$('hero-images').append(img);});
function restart(){
  clearInterval(timer);
  if(features.length>1&&playing&&!document.hidden&&!document.querySelector('dialog[open]'))timer=setInterval(()=>showSlide(slide+1),8500);
  $('pause').innerHTML=icon(playing?'pause':'play');$('pause').setAttribute('aria-label',playing?'暫停輪播':'播放輪播');
}
function showSlide(index){
  if(!features.length){document.querySelector('.hero').hidden=true;return;}
  slide=(index+features.length)%features.length;const p=features[slide];
  [...$('hero-images').children].forEach((img,i)=>img.classList.toggle('current',i===slide));
  $('hero-title').textContent=p.title;$('hero-en').textContent=p.english||'';$('hero-category').textContent=p.category;
  $('hero-collection').textContent=names[p.category]||'';$('slide-number').textContent=String(slide+1).padStart(2,'0');$('slide-total').textContent=String(features.length).padStart(2,'0');
}
function selectSlide(step){showSlide(slide+step);restart();}
$('previous').onclick=()=>selectSlide(-1);$('next').onclick=()=>selectSlide(1);$('pause').onclick=()=>{playing=!playing;restart();};
reduced.addEventListener('change',()=>{playing=!reduced.matches;restart();});document.addEventListener('visibilitychange',restart);
$('hero-open').onclick=()=>openPhoto(features[slide],features,$('hero-open'));
function openPhoto(p,list,source){opener=source;sequence=list.slice();current=p;renderViewer();viewer.showModal();restart();}
function renderViewer(){
  const p=current;image.src=path(p);image.alt=p.alt;$('picture-title').textContent=p.title;$('picture-category').textContent=p.category;
  $('position').textContent=(sequence.indexOf(p)+1)+' / '+sequence.length;renderLike($('picture-like'),p);
  $('vprev').disabled=$('vnext').disabled=sequence.length<2;
}
function advance(delta){current=sequence[(sequence.indexOf(current)+delta+sequence.length)%sequence.length];renderViewer();}
$('vprev').onclick=()=>advance(-1);$('vnext').onclick=()=>advance(1);$('picture-like').onclick=()=>changeLike(current,!summary(current).liked);
viewer.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();advance(e.key==='ArrowLeft'?-1:1);}};
viewer.onclick=e=>{if(!e.target.closest('button,#picture-wrap,.viewer-foot h2,.viewer-foot span'))viewer.close();};
viewer.onclose=()=>{current=null;lastTap=null;(opener?.isConnected?opener:document.querySelector('[data-focus="'+CSS.escape(opener?.dataset.focus||'')+'"]'))?.focus({preventScroll:true});restart();};
let start=null,lastTap=null;
image.onpointerdown=e=>{if(!e.isPrimary)return;image.setPointerCapture(e.pointerId);start={x:e.clientX,y:e.clientY,id:e.pointerId};};
image.onpointercancel=()=>{start=null;lastTap=null;};
image.onpointerup=e=>{
  if(!start||e.pointerId!==start.id)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3){lastTap=null;advance(dx<0?1:-1);return;}
  if(Math.hypot(dx,dy)>12){lastTap=null;return;}
  const now=performance.now();
  if(lastTap&&now-lastTap.t<340&&lastTap.p===current&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<35){changeLike(current,true);lastTap=null;}
  else lastTap={t:now,x:e.clientX,y:e.clientY,p:current};
};
for(const id of ['about','credits']){
  const sheet=$(id);$(id+'-open').onclick=()=>{sheet.showModal();restart();};
  sheet.onclose=restart;sheet.onclick=e=>{const b=sheet.getBoundingClientRect();if(e.target===sheet&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))sheet.close();};
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
for(const p of photos.filter(p=>p.source)){
  const li=el('li'),a=el('a','',p.photographer);a.href=p.source;a.target='_blank';a.rel='noopener noreferrer';li.append(p.title+' — ',a);$('credit-list').append(li);
}
showSlide(0);restart();renderGrid();loadLikes();
const hero=document.querySelector('.hero');
let heroStart=null, swipedAt=-Infinity;
hero.addEventListener('pointerdown',e=>{
  if(e.isPrimary&&!e.target.closest('.slide-controls'))heroStart={x:e.clientX,y:e.clientY};
});
hero.addEventListener('pointerup',e=>{
  if(!heroStart)return;
  const dx=e.clientX-heroStart.x,dy=e.clientY-heroStart.y;heroStart=null;
  if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.3){
    swipedAt=performance.now();selectSlide(dx<0?1:-1);
  }
});
hero.addEventListener('pointercancel',()=>{heroStart=null;});
hero.addEventListener('click',e=>{if(performance.now()-swipedAt<350){e.preventDefault();e.stopPropagation();}},true);
