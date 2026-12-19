import {availableSubjects,collections,findPhotos,hasSubject,names,indexFrames,subjectLabels} from './curation.js';
import {photoZoom} from './zoom.js';
const $ = id => document.getElementById(id);
const paths = {
  stack:'<rect x="7" y="4" width="14" height="13" rx="2"/><path d="M3 8v10a3 3 0 0 0 3 3h11"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  single:'<rect x="3" y="4" width="18" height="16" rx="2"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
  link:'<path d="m9 15 6-6m-3 8-2 2a5 5 0 0 1-7-7l3-3m6-2 2-2a5 5 0 0 1 7 7l-3 3"/>',
  up:'<path d="m5 12 7-7 7 7M12 5v15"/>',
  left:'<path d="m14 5-7 7 7 7"/>',right:'<path d="m10 5 7 7-7 7"/>', down:'<path d="m6 9 6 6 6-6"/>',
  pause:'<path d="M9 5v14M15 5v14" stroke-width="2.5"/>', play:'<path d="m8 4 11 8-11 8z" fill="currentColor"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  heart:'<path d="M20.7 4.8a5.3 5.3 0 0 0-7.6 0L12 6l-1.1-1.2a5.3 5.3 0 0 0-7.6 7.5L12 21l8.7-8.7a5.3 5.3 0 0 0 0-7.5z"/>'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[name]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML=icon(el.dataset.icon); });
const catalog = await fetch('photos/credits.json');
const photos = (await catalog.json()).filter(p=>!p.hidden);
const {framesOf,covers}=indexFrames(photos);
// Only the Worker advertises shared likes. Static previews keep their own votes.
const likesApi = catalog.headers.get('X-Likes-API');
const localKey = p => 'ink-and-light:like:'+p.id;
const features = photos.filter(p=>p.featured).sort((a,b)=>a.featured-b.featured);
const categoryNames = Object.keys(subjectLabels);
let category='', slide=0, timer, opener, sequence=[], current=null, votes={}, ready=false;
const pending=new Set(), reduced=matchMedia('(prefers-reduced-motion: reduce)');
let playing=!reduced.matches;
const viewer=$('viewer'), image=$('picture');
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node;};
const path=(p,size='')=>'photos/'+size+encodeURIComponent(p.file);
// Reserve each frame's aspect ratio up front, then fetch just ahead of scrolling.
const thumbs=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!isIntersecting)continue;
    if(target.dataset.srcset){
      target.sizes=target.clientWidth+'px';
      target.srcset=target.dataset.srcset;
    }
    target.src=target.dataset.src;
    thumbs.unobserve(target);
  }
},{rootMargin:'320px 0px'});
const cards=new Map();
const summary=p=>votes[p.id]||{count:0,liked:false};
const likeLabel=p=>(summary(p).liked?'取消讚 / Unlike':'按讚 / Like')+' '+photoTitle(p);

const photoTitle = p => [p.title, p.english].filter(Boolean).join(' · ');
const categoryLabel = c => subjectLabels[c] ? c + ' / ' + subjectLabels[c] : c;

function renderLike(button,p){
  const {liked,count}=summary(p);
  button.innerHTML=icon('heart')+'<span>'+ (ready?count:'—')+'</span>';
  button.setAttribute('aria-pressed',String(liked));
  button.setAttribute('aria-label',likeLabel(p));
  button.disabled=!ready||pending.has(p.id);
}
const picks=photos.filter(p=>p.highlight).sort((a,b)=>a.highlight-b.highlight);
const pickCards=new Map();
const batch=30;
let results=[], shown=0;

function appendCards(container,items,start,end,buttons){
  const frag=document.createDocumentFragment();
  for(const p of items.slice(start,end)){
    const card=el('article','card'), tile=el('button','tile'), img=el('img');
    const key=container.id+'-'+p.id;
    tile.setAttribute('aria-label','放大觀看 / View '+photoTitle(p));tile.dataset.focus='open-'+key;
    card.style.setProperty('--ratio',p.width/p.height);
    img.alt=p.alt;img.width=p.width;img.height=p.height;img.decoding='async';
    if(container.id==='picks'){
      img.dataset.src=path(p,'medium/');
      img.dataset.srcset=photoSources(p);
    }else img.dataset.src=path(p,'thumb/');
    thumbs.observe(img);
    tile.append(img);
    const n=framesOf(p).length;
    if(n>1){
      const badge=el('span','frame-count');
      badge.innerHTML=icon('stack')+n;
      tile.append(badge);
      tile.setAttribute('aria-label',tile.getAttribute('aria-label')+' · '+n+' 張 / '+n+' frames');
    }
    tile.onclick=()=>openPhoto(p,items,tile);
    const caption=el('div','caption'),label=el('div'),like=el('button','like');
    const title=el('h3','',p.title);
    if(p.english)title.append(el('small','english-title',p.english));
    label.append(title,el('p','category-name',categoryLabel(p.category)));
    renderLike(like,p);like.dataset.focus='like-'+key;like.onclick=()=>changeLike(p,!summary(p).liked);
    buttons.set(p,like);
    caption.append(label,like);card.append(tile,caption);frag.append(card);
  }
  container.append(frag);
}
function showUntil(limit){
  const end=Math.min(limit,results.length);
  appendCards($('grid'),results,shown,end,cards);
  shown=end;
  $('progress').textContent=shown+' / '+results.length+' 組及單張 · Entries';
  $('more-row').hidden=shown===results.length;
}
function loadMore(focusFirst=false){
  if(shown>=results.length)return;
  const start=shown;
  showUntil(shown+batch);
  if(focusFirst)$('grid').children[start].querySelector('.tile').focus();
}
$('more').onclick=e=>loadMore(e.detail===0);

// Allow a small gap for fractional scrolling and mobile browser chrome.
function nearBottom(){
  const page=document.scrollingElement;
  return page.scrollHeight-page.clientHeight-page.scrollTop<=36;
}
function canScrollForMore(){
  return shown<results.length && nearBottom() && !document.querySelector('dialog[open]');
}
let lastWheel=-Infinity,lastDelta=0,nearBottomSince=Infinity;
addEventListener('wheel',e=>{
  if(e.ctrlKey||e.shiftKey||e.deltaY<=Math.abs(e.deltaX))return;
  // Let repeated wheel ticks through immediately, but ignore fading trackpad inertia.
  const fading=e.timeStamp-lastWheel<65&&(e.deltaY<lastDelta||e.deltaY<=2);
  lastWheel=e.timeStamp;
  lastDelta=e.deltaY;
  if(!fading&&e.timeStamp>nearBottomSince&&canScrollForMore())loadMore();
},{passive:true});

let bottomTouch=null;
addEventListener('touchstart',e=>{
  bottomTouch=e.touches.length===1&&canScrollForMore()?e.touches[0]:null;
},{passive:true});
addEventListener('touchmove',e=>{
  if(!bottomTouch||e.touches.length!==1)return;
  const touch=e.touches[0];
  const dy=bottomTouch.clientY-touch.clientY;
  if(dy>=14&&dy>Math.abs(touch.clientX-bottomTouch.clientX)&&canScrollForMore()){
    bottomTouch=null;
    loadMore();
  }
},{passive:true});
addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  if(!['ArrowDown','PageDown',' '].includes(e.key)||e.target.closest('input,select,textarea,button,[contenteditable]'))return;
  if(canScrollForMore())loadMore();
});

function filters(){
  return {category,series:$('series').value,period:$('period').value,q:$('q').value,sort:$('sort').value};
}
function archiveHash(){
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(filters())){
    if(value && !(key==='sort' && value==='curated'))params.set(key,value);
  }
  return '#archive'+(params.size?'?'+params:'');
}
function renderGrid(limit=batch,scopeChanged=false){
  const focused=document.activeElement?.dataset.focus;
  for(const img of $('grid').querySelectorAll('img'))thumbs.unobserve(img);
  $('grid').replaceChildren();
  cards.clear();
  const {series,period,q,sort}=filters();
  const selection=findPhotos(photos,{series,period,q,sort},p=>summary(p).count);
  const subjects=availableSubjects(selection,series);
  if(scopeChanged&&!subjects.includes(category))category='';
  const matches=category?selection.filter(p=>hasSubject(p,category)):selection;
  results=covers(matches,sort);
  shown=0;
  showUntil(limit);
  $('photo-count').textContent=matches.length+' 幅 / '+(matches.length===1?'Photo':'Photos');
  for(const select of document.querySelectorAll('.archive-tools select')){
    const [title,english]=select.selectedOptions[0].text.split(' / ');
    const caption=select.nextElementSibling;
    caption.textContent=title;
    if(english)caption.append(el('small','',english));
  }
  $('empty').hidden=results.length>0;
  $('reset').hidden=archiveHash()==='#archive';
  $('categories').hidden=!subjects.length&&!category;
  for(const node of $('categories').children){
    // Keep old shared links (e.g. Anime Con) visible and easy to clear.
    node.hidden=!!node.value&&node.value!==category&&!subjects.includes(node.value);
    node.setAttribute('aria-pressed',String(node.value===category));
  }
  if(focused)document.querySelector('[data-focus="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
}
function applyFilters(hash,limit=batch){
  const params=new URLSearchParams(hash.split('?')[1]);
  category=categoryNames.includes(params.get('category'))?params.get('category'):'';
  $('q').value=params.get('q')||'';
  for(const id of ['series','period','sort']){
    const select=$(id);
    select.value=params.get(id)||'';
    if(select.selectedIndex<0)select.selectedIndex=0;
  }
  renderGrid(limit);
}
function updateFilters(event){
  const control=event?.target.id;
  renderGrid(batch,control==='series'||control==='period');
  history.replaceState(null,'',archiveHash());
}
for(const c of ['',...categoryNames]){
  const b=el('button','collection-control',c||'全部');
  b.value=c;
  b.setAttribute('aria-label',c?categoryLabel(c):'全部 / All');
  b.append(el('span','',subjectLabels[c]||'All'));
  b.onclick=()=>{category=c;updateFilters();};
  $('categories').append(b);
}
const months=[...new Set(photos.map(p=>p.date.slice(0,7)))].sort().reverse();
for(const year of new Set(months.map(m=>m.slice(0,4)))){
  const group=el('optgroup');
  group.label=year;
  group.append(new Option(year+' 全年 / All year',year));
  for(const month of months.filter(m=>m.startsWith(year)))group.append(new Option(month.replace('-','.'),month));
  $('period').append(group);
}
for(const id of ['series','period','sort'])$(id).onchange=updateFilters;
$('q').oninput=updateFilters;
$('reset').onclick=$('clear-empty').onclick=()=>{
  applyFilters('#archive');
  history.replaceState(null,'','#archive');
  $('q').focus({preventScroll:true});
};

const previewCount=6;
for(const s of collections){
  const items=findPhotos(photos,{series:s.id});
  if(!items.length)continue;
  $('series').append(new Option(s.title+' / '+s.english,s.id));
  const photo=items.find(p=>p.id===s.cover)||items[0];
  const link=el('a','cover'), img=el('img');
  link.href='#archive?series='+s.id;
  img.alt='';img.decoding='async';img.dataset.src=path(photo,'thumb/');
  if(s.position)img.style.objectPosition=s.position;
  thumbs.observe(img);
  const dates=items.map(p=>p.date.slice(0,7).replace('-','.')).sort();
  const range=[...new Set([dates[0],dates.at(-1)])].join(' – ');
  const title=el('h3','',s.title);
  title.append(el('em','',s.english));
  const arrow=el('i');
  arrow.innerHTML=icon('right');
  const details=el('small','',range);
  details.append(el('span','',items.length+' 幅 / '+(items.length===1?'Photo':'Photos')));
  link.append(img,title,details,arrow);
  $('covers').append(link);
}
// Keep the platform picker, with a two-line caption where space is tight.
for(const select of document.querySelectorAll('.archive-tools select')){
  const wrap=el('div','picker'),caption=el('span');
  caption.setAttribute('aria-hidden','true');
  select.before(wrap);
  wrap.append(select,caption);
  wrap.insertAdjacentHTML('beforeend',icon('down'));
}
function expandSeries(expanded){
  const covers=[...$('covers').children], toggle=$('show-series');
  covers.forEach((link,i)=>link.hidden=!expanded&&i>=previewCount);
  toggle.hidden=covers.length<=previewCount;
  toggle.setAttribute('aria-expanded',String(expanded));
  toggle.innerHTML=(expanded?'收起 <span>Show less</span>':'全部系列 <span>All '+covers.length+'</span>')+icon(expanded?'up':'down');
}
$('show-series').onclick=()=>expandSeries($('show-series').getAttribute('aria-expanded')!=='true');

// Save the visible batch and scroll position once per jump. Typing never adds Back steps.
history.scrollRestoration='manual';
function remember(){
  history.replaceState({y:scrollY,archive:archiveHash(),shown,expanded:$('show-series').getAttribute('aria-expanded')==='true'},'');
}
function jump(id){
  const target=$(id);
  target.scrollIntoView({behavior:id==='top'&&!reduced.matches?'smooth':'instant'});
  target.tabIndex=-1;
  target.focus({preventScroll:true});
}
function navigate(hash){
  remember();
  history.pushState(null,'',hash);
  if(hash.startsWith('#archive') && hash!==archiveHash())applyFilters(hash);
  jump(hash.slice(1).split('?')[0]);
}
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#"]');
  if(!link||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
  e.preventDefault();
  navigate(link.matches('nav [href="#archive"]')?archiveHash():link.hash);
});
$('search-open').onclick=()=>{
  const query=$('q').value;
  navigate(query?'#archive?'+new URLSearchParams({q:query}):'#archive');
  $('q').focus({preventScroll:true});
  $('q').select();
};
function restore(){
  const hash=location.hash, state=history.state;
  const photo=photos.find(p=>hash==='#photo/'+p.id);
  if(viewer.open && !photo)viewer.close();
  expandSeries(state?.expanded||false);
  const archive=state?.archive||(hash.startsWith('#archive')?hash:'#archive');
  if(archive!==archiveHash()||!shown||(state?.shown && state.shown!==shown))applyFilters(archive,state?.shown||batch);
  if(state?.y!=null){
    scrollTo({top:state.y,behavior:'instant'});
    if(!photo)return;
  }
  if(photo){
    const list=state?.source==='picks'?picks:state?.source==='hero'?features:results;
    openPhoto(photo,list.some(p=>framesOf(p).includes(photo))?list:covers(photos),null);
  }else if(hash.startsWith('#archive')||hash==='#collection')jump('archive');
  else if(hash==='#collections'||hash==='#highlights'||hash==='#top')jump(hash.slice(1));
}
addEventListener('popstate',restore);
const sections=[...document.querySelectorAll('.topbar nav a')];
let currentSection;
function updateNav(event){
  if(!nearBottom())nearBottomSince=Infinity;
  else if(nearBottomSince===Infinity)nearBottomSince=event?.timeStamp??performance.now();
  const offset=document.querySelector('.masthead').offsetHeight+10;
  const active=$('archive').getBoundingClientRect().top<=offset?'#archive':
    $('collections').getBoundingClientRect().top<=offset?'#collections':'#top';
  if(active!==currentSection){
    for(const link of sections){
      if(link.hash===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
    currentSection=active;
  }
  const hideTop=scrollY<innerHeight;
  if($('back-top').hidden!==hideTop)$('back-top').hidden=hideTop;
}
addEventListener('scroll',updateNav,{passive:true});
addEventListener('resize',updateNav);

let noteTimer;
async function copyLink(hash,note){
  const url=new URL(hash,location.href).href;
  try{await navigator.clipboard.writeText(url);}
  catch{window.prompt('複製連結 / Copy link',url);return;}
  clearTimeout(noteTimer);
  $('status').textContent=$('copy-note').textContent='';
  note.textContent='已複製連結 / Link copied';
  noteTimer=setTimeout(()=>note.textContent='',2000);
}
$('share').onclick=()=>copyLink(archiveHash(),$('status'));
$('photo-link').onclick=()=>copyLink('#photo/'+current.id,$('copy-note'));
const status=msg=>{ $('status').textContent=msg; };
async function loadLikes(){
  try{
    if(likesApi){
      const res=await fetch(likesApi,{cache:'no-store'});
      if(!res.ok)throw Error();
      votes=await res.json();
    }else{
      for(const p of photos){
        if(localStorage.getItem(localKey(p)))votes[p.id]={count:1,liked:true};
      }
    }
    ready=true;
  }catch{status('暫時無法載入按讚數，請稍後重新整理。 Refresh to reload likes.');}
  if($('sort').value==='likes')renderGrid(shown);
  else for(const [photo,button] of cards)renderLike(button,photo);
  for(const [photo,button] of pickCards)renderLike(button,photo);
  if(current)renderLike($('picture-like'),current);
}
const heart=viewer.querySelector('.burst');
let viewVersion=0;
function resetHeart(){
  // A delayed like response belongs only to the view that requested it.
  viewVersion++;
  heart.classList.remove('flash');
}
heart.onanimationend=()=>heart.classList.remove('flash');
async function changeLike(p,liked){
  if(!ready||pending.has(p.id)||summary(p).liked===liked)return;
  const view=viewer.open&&current===p&&!stage.hidden?viewVersion:null;
  pending.add(p.id);
  try{
    if(likesApi){
      const res=await fetch(likesApi+'/'+encodeURIComponent(p.id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({liked})});
      if(!res.ok)throw Error();
      votes[p.id]=await res.json();
    }else{
      if(liked)localStorage.setItem(localKey(p),'1');
      else localStorage.removeItem(localKey(p));
      votes[p.id]={count:Number(liked),liked};
    }
    status('');
    if(viewer.open&&view===viewVersion)heart.classList.toggle('flash',liked&&!reduced.matches);
  }catch{status('按讚沒有儲存成功，請再試一次。 Please try again.');}
  finally{
    pending.delete(p.id);
    if($('sort').value==='likes')renderGrid(shown);
    else if(cards.has(p))renderLike(cards.get(p),p);
    if(pickCards.has(p))renderLike(pickCards.get(p),p);
    if(current)renderLike($('picture-like'),current);
  }
}
function photoSources(p){
  const mediumWidth=Math.round(p.width*1440/Math.max(p.width,p.height));
  return path(p,'medium/')+' '+mediumWidth+'w, '+path(p)+' '+p.width+'w';
}
features.forEach((p,n)=>{
  const img=el('img','hero-image');
  img.alt='';img.fetchPriority=n===0?'high':'low';
  if(p.width<p.height)img.classList.add('portrait');
  if(p.heroFull)img.classList.add('uncropped');
  if(p.heroCaption)img.dataset.caption=p.heroCaption;
  if(p.heroPosition)img.style.objectPosition=p.heroPosition;
  $('hero-images').append(img);
});
function loadSlide(index){
  const img=$('hero-images').children[index],p=features[index];
  if(!img.hasAttribute('src')){
    img.sizes=img.classList.contains('portrait')?'(max-width: 720px) 50vw, 400px':'100vw';
    img.srcset=photoSources(p);
    img.src=path(p,'medium/');
  }
  return img;
}
let preloadTimer,slideRequest=0,heroVisible=false;
function restart(){
  clearTimeout(timer);
  clearTimeout(preloadTimer);
  if(features.length>1&&playing&&heroVisible&&!document.hidden&&!document.querySelector('dialog[open]')){
    if(!navigator.connection?.saveData)preloadTimer=setTimeout(()=>loadSlide((slide+1)%features.length),6500);
    timer=setTimeout(()=>{showSlide(slide+1);restart();},8500);
  }
  $('pause').innerHTML=icon(playing?'pause':'play');$('pause').setAttribute('aria-label',playing?'暫停輪播 / Pause slideshow':'播放輪播 / Play slideshow');
}
async function showSlide(index){
  if(!features.length){document.querySelector('.hero').hidden=true;return;}
  slide=(index+features.length)%features.length;const p=features[slide];
  const request=++slideRequest;
  const next=loadSlide(slide);
  if($('hero-images').querySelector('.current')){
    try{await next.decode();}catch{return;}
  }
  if(request!==slideRequest)return;
  [...$('hero-images').children].forEach(img=>img.classList.toggle('current',img===next));
  document.querySelector('.hero-story').dataset.placement=p.heroCaption||'';
  $('hero-title').textContent=p.title;$('hero-en').textContent=p.english||'';$('hero-category').textContent=p.category;
  $('hero-collection').textContent=names[p.category]||'';$('slide-number').textContent=String(slide+1).padStart(2,'0');$('slide-total').textContent=String(features.length).padStart(2,'0');
}
function selectSlide(step){showSlide(slide+step);restart();}
$('previous').onclick=()=>selectSlide(-1);$('next').onclick=()=>selectSlide(1);$('pause').onclick=()=>{playing=!playing;restart();};
reduced.addEventListener('change',()=>{playing=!reduced.matches;restart();});document.addEventListener('visibilitychange',restart);
$('hero-open').onclick=()=>{
  const visible=[...$('hero-images').children].findIndex(img=>img.classList.contains('current'));
  openPhoto(features[visible],features,$('hero-open'));
};
function openPhoto(p,list,source){
  if(!p)return;
  if(source){
    remember();
    history.pushState({...history.state,viewer:true,source:list===features?'hero':list===picks?'picks':'grid'},'','#photo/'+p.id);
  }
  opener=source;sequence=list.slice();current=p;renderViewer();viewer.showModal();restart();
}
const strip=$('filmstrip'),frames=$('frames'),comparison=$('compare-grid');
const stage=viewer.querySelector('.viewer-stage');
const zoom=photoZoom(image,$('zoom'),{
  onZoom:()=>loadPicture(current,path(current)),
  onSwipe:advance,
  onDoubleTap:()=>changeLike(current,true)
});
function compare(show){
  if(show){resetHeart();zoom.reset();}
  $('zoom').hidden=show;
  stage.hidden=show;
  comparison.hidden=!show;
  $('compare').setAttribute('aria-pressed',String(show));
  $('compare').innerHTML=icon(show?'single':'grid');
  const label=show?'單張觀看 / Single photo':'並排比較 / Compare frames';
  $('compare').title=label;
  $('compare').setAttribute('aria-label',label);
  comparison.replaceChildren();
  if(show){
    const list=framesOf(current);
    comparison.dataset.count=list.length;
    for(const p of list)comparison.append(frameButton(p,true));
  }
}
function frameButton(p,big){
  const button=el('button'),img=el('img');
  button.setAttribute('aria-label',photoTitle(p));
  button.setAttribute('aria-pressed',String(p===current));
  img.alt=p.alt;img.decoding='async';img.src=path(p,big&&!navigator.connection?.saveData?'medium/':'thumb/');
  button.append(img);
  button.onclick=()=>{
    current=p;renderViewer();
    if(big)frames.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  };
  return button;
}
$('compare').onclick=()=>compare(comparison.hidden);
function renderFrames(){
  const list=framesOf(current);
  compare(false);
  strip.hidden=list.length<2;
  viewer.classList.toggle('grouped',!strip.hidden);
  if(strip.hidden)frames.replaceChildren();
  else if(frames.dataset.cover!==list[0].id){
    frames.replaceChildren(...list.map(p=>frameButton(p,false)));
  }else{
    [...frames.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(list[i]===current)));
  }
  frames.dataset.cover=strip.hidden?'':list[0].id;
  const i=sequence.findIndex(p=>list.includes(p));
  $('position').textContent=(i+1)+' / '+sequence.length;
  if(!strip.hidden){
    const counter=el('span','frame-number');
    counter.innerHTML=icon('stack')+(list.indexOf(current)+1)+' / '+list.length;
    $('position').append(counter);
  }
  return !strip.hidden;
}
let requestedImage;
function loadPicture(p,src,preview){
  if(!preview&&requestedImage===src)return;
  requestedImage=src;
  const full=new Image();
  full.src=src;
  if(preview)image.src=full.complete&&full.naturalWidth?src:preview;
  // A zoom or a frame change can supersede an in-flight preview.
  full.decode().then(()=>{
    if(current===p&&requestedImage===src)image.src=src;
  }).catch(()=>{
    if(current===p&&requestedImage===src)requestedImage=null;
  });
}
function renderViewer(){
  resetHeart();
  zoom.reset();
  $('copy-note').textContent='';
  history.replaceState(history.state,'','#photo/'+current.id);
  const p=current;
  const grouped=renderFrames();
  const reserved=grouped?254:190;
  const ratio=p.width/p.height;
  $('picture-wrap').style.setProperty('--ratio',ratio);
  $('picture-wrap').style.setProperty('--picture-width','min('+p.width+'px, calc((100dvh - '+reserved+'px) * '+ratio+'))');
  const width=Math.min(innerWidth,(innerHeight-reserved)*ratio);
  const mediumWidth=1440*Math.min(1,ratio);
  const highlight=pickCards.get(p)?.closest('.card').querySelector('img');
  const preview=highlight?.naturalWidth?highlight.currentSrc:path(p,'thumb/');
  const large=preview.endsWith(path(p))||(!navigator.connection?.saveData&&width*devicePixelRatio>mediumWidth);
  loadPicture(p,path(p,large?'':'medium/'),preview);
  image.alt=p.alt;
  $('picture-title').textContent=photoTitle(p);$('picture-category').textContent=categoryLabel(p.category);
  const date=$('picture-date');
  date.hidden=!p.date;
  date.dateTime=p.date||'';
  date.textContent=date.dateTime.replaceAll('-','.');
  renderLike($('picture-like'),p);
  $('vprev').disabled=$('vnext').disabled=sequence.length<2;
}
function advance(delta){
  const list=framesOf(current);
  const i=sequence.findIndex(p=>list.includes(p));
  current=sequence[(i+delta+sequence.length)%sequence.length];
  renderViewer();
}
$('vprev').onclick=()=>advance(-1);$('vnext').onclick=()=>advance(1);$('picture-like').onclick=()=>changeLike(current,!summary(current).liked);
viewer.onkeydown=e=>{
  if(e.key==='Escape'&&!comparison.hidden){e.preventDefault();compare(false);$('compare').focus();return;}
  if(comparison.hidden&&zoom.keydown(e))return;
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();
  const step=e.key==='ArrowLeft'?-1:1;
  if(frames.contains(e.target)){
    const list=framesOf(current);
    const next=frames.children[(list.indexOf(current)+step+list.length)%list.length];
    next.click();next.focus({preventScroll:true});
  }else advance(step);
};
// A like or a comparison can replace its own icon during the click.
viewer.onclick=e=>{
  if(!e.composedPath().some(node=>node.matches?.('button,#picture-wrap,#filmstrip,#compare-grid,.viewer-foot h2,.viewer-foot span')))viewer.close();
};
viewer.onclose=()=>{
  resetHeart();
  if(location.hash.startsWith('#photo/')){
    if(history.state?.viewer)history.back();
    else history.replaceState(null,'','#top');
  }
  frames.replaceChildren();frames.dataset.cover='';comparison.replaceChildren();
  zoom.reset();
  current=null;
  const target=opener?.isConnected?opener:document.querySelector('[data-focus="'+CSS.escape(opener?.dataset.focus||'')+'"]');
  target?.focus({preventScroll:true});
  restart();
};
const about=$('about');
$('about-open').onclick=()=>{about.showModal();restart();};
about.onclose=restart;
about.onclick=e=>{
  const b=about.getBoundingClientRect();
  if(e.target===about&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))about.close();
};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
appendCards($('picks'),picks,0,picks.length,pickCards);
showSlide(0);restart();restore();updateNav();loadLikes();
const hero=document.querySelector('.hero');
new IntersectionObserver(([entry])=>{
  heroVisible=entry.isIntersecting;
  restart();
}).observe(hero);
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
hero.addEventListener('click',e=>{
  if(!e.target.closest('button,.slide-controls'))$('hero-open').click();
});
