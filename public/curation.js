// The first six covers appear on the homepage. References use permanent photo IDs.
export const collections = [
  ['stars', '星夜之約', 'Under the Stars', 'one-red-light'],
  ['hongkong', '港城漫遊', 'Hong Kong Diaries', 'through-the-trees'],
  ['anime', '次元之間', 'Beyond Reality', 'silver-plate'],
  ['piano', '琴與墨', 'Piano & Ink', 'solo', '50% 40%'],
  ['coast', '海岸線', 'Along the Coast', 'pastel-bay'],
  ['quartet', '光的四重奏', 'A Quartet of Light', 'under-a-streetlamp', '50% 36%'],
  ['friends', '我們的日子', 'Days Together', 'shared-laughter'],
  ['aquarium', '水下世界', 'Underwater Worlds', 'clownfish-in-formation'],
  ['neon', '霓虹之後', 'After Neon', 'leaning-forward'],
  ['stage', '光與聲', 'Light & Sound', 'in-full-voice'],
  ['garden', '庭園漫步', 'Garden Walks', 'sunlight-on-stone', '50% 67%'],
  ['table', '餐桌記憶', 'Around the Table', 'sashimi'],
  ['city', '城市散步', 'City Walks', 'striped-facade'],
  ['objects', '小物日記', 'Everyday Objects', 'two-prints-and-a-lamp']
].map(([id,title,english,cover,position])=>({id,title,english,cover,position}));

// A photo's primary caption can be more specific than the archive filters.
const commonSubjects = {風景:'Landscape', 人物:'Portraits', 靜物:'Still Life', 日常:'Everyday', 建築:'Architecture', 夜景:'Night'};
export const names = {...commonSubjects, 星空:'Night Sky', 舞台:'Stage', 動漫展:'Anime Con'};
export const subjectLabels = {
  ...names, 剪影:'Silhouettes', 夕陽:'Sunset', 美食:'Food', 插畫:'Illustration',
  體育:'Sports', 花草:'Plants', 動物:'Animals', 吉他:'Guitar', 演唱:'Vocals'
};
const collectionSubjects = {
  stars:['剪影'], hongkong:['美食'], anime:['插畫','舞台'], coast:['夕陽'],
  friends:['體育'], aquarium:['動物'], neon:['剪影'], stage:['演唱','吉他'], garden:['花草']
};
const tags = {
  ...subjectLabels, 夜景:'night lights', 日出:'sunrise dawn 晨光', 海岸:'coast beach sea',
  星空:'night sky stars stargazing', 香港:'hong kong', 城市:'city street', 旅遊:'travel',
  朋友:'friends', 音樂:'music', 鋼琴:'piano', 模型:'figures figurines models',
  扮裝:'cosplay 角色扮演', 花草:'flowers plants', 水族館:'aquarium'
};
const normalized = text => text.normalize('NFKC').toLowerCase().replace(/(\d)[./](?=\d)/g,'$1-');
const index = new WeakMap();
function searchable(p){
  if(!index.has(p)){
    const series=collections.filter(s=>p.collections?.includes(s.id));
    index.set(p,normalized([p.title,p.english,p.alt,p.date,p.category,names[p.category],
      ...(p.tags||[]).flatMap(t=>[t,tags[t]]), ...series.flatMap(s=>[s.title,s.english])
    ].join(' ')));
  }
  return index.get(p);
}

export const hasSubject=(p,subject)=>p.category===subject||p.tags?.includes(subject);

// Keep permanent IDs for favorites, frame groups and old #photo/ links.
export function titleSlug(p){
  return p.english.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
    .replace(/['’]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-')
    .replace(/^-|-$/g,'')||p.id;
}
export const photoSlug=p=>p.slug||titleSlug(p);
// Relative to the gallery root: / on the site, /preview/ in Studio.
export const photoPath=p=>'photo/'+photoSlug(p);
export function indexPhotoRoutes(photos){
  const routes=new Map();
  function add(key,p){
    if(routes.has(key))throw Error('Duplicate photo route '+key);
    routes.set(key,p);
  }
  for(const p of photos){
    add('#photo/'+p.id,p);
    add(photoPath(p),p);
    for(const alias of p.aliases||[])add('photo/'+alias,p);
  }
  return routes;
}

// Every view has a clean address relative to the gallery root.
export const sections=['highlights','collections','archive','about'];
export const collectionPath=s=>'collection/'+titleSlug(s);
const collectionSlugs=new Map(collections.map(s=>[titleSlug(s),s.id]));
export function archivePath({series='',category='',period='',q='',sort=''}={}){
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries({category,period,q,sort})){
    if(value&&!(key==='sort'&&value==='curated'))params.set(key,value);
  }
  const s=collections.find(c=>c.id===series);
  const base=series==='favorites'?'favorites':s?collectionPath(s):'archive';
  return base+(params.size?'?'+params:'');
}
function readFilters(params,series=''){
  const filters={series:series||params.get('series')||''};
  for(const key of ['category','period','q','sort'])filters[key]=params.get(key)||'';
  return filters;
}
// Returns the section to show, any archive filters, a photo route key and the current address.
// Hashes that name a view, from before clean addresses or from a section link clicked before the script loads.
export const isViewHash=hash=>/^(top|highlights|collections|archive|about|collection)$|^photos?\//.test(hash.slice(1).split('?')[0]);
export function readRoute({pathname,search,hash},root='/'){
  let path=pathname.startsWith(root)?pathname.slice(root.length):'';
  // Local servers may open the generated files directly, such as /archive.html.
  path=path.replace(/\.html$/,'');
  if(path==='index')path='';
  let params=new URLSearchParams(search);
  // Older links kept the view in the hash: #archive?series=stars, #about, #photos/<slug>, #photo/<id>.
  // A view hash also wins over the path: a section link clicked before the script loads gives /about#archive.
  const [name,query='']=hash.slice(1).split('?');
  if(isViewHash(hash)){
    if(name.startsWith('photo/'))return {section:'top',photo:'#'+name};
    path=name.startsWith('photos/')?'photo/'+name.slice(7):name==='collection'?'archive':name==='top'?'':name;
    params=new URLSearchParams(query);
  }
  const [first,second,extra]=path.split('/');
  if(first==='photo'&&/^[a-z0-9-]+$/.test(second||'')&&extra===undefined)return {section:'top',photo:path};
  let filters;
  if(first==='collection'&&collectionSlugs.has(second)&&extra===undefined)filters=readFilters(params,collectionSlugs.get(second));
  else if(path==='favorites')filters=readFilters(params,'favorites');
  else if(path==='archive')filters=readFilters(params);
  else{
    const section=sections.includes(path)?path:'top';
    return {section,path:section==='top'?'':section};
  }
  return {section:'archive',filters,path:archivePath(filters)};
}

const site='墨光 Ink & Light';
export const homeTitle=site+'｜攝影作品集';
export const sectionTitles={highlights:'精選作品 Highlights',collections:'攝影系列 Collections',archive:'典藏 Archive',about:'關於 About',favorites:'心之所藏 Favorites'};
export const collectionTitle=s=>s.title+' · '+s.english;
export function routeTitle(route){
  const series=route.filters?.series;
  const s=collections.find(c=>c.id===series);
  const name=s?collectionTitle(s):sectionTitles[series==='favorites'?'favorites':route.section];
  return name?name+'｜'+site:homeTitle;
}

// Shared links always name the public site, even from Studio or a local server.
export const siteUrl='https://inkandlight.page';
export const homeDescription='墨光攝影集，收藏星空、風景、日常、人物與相聚的片刻。';
const byline=site+' — Yang Lin';
export const photoTitle=p=>[p.title,p.english].filter(Boolean).join(' · ');
export function exposureLabel({aperture,shutter,focalLength,iso}={}){
  return [
    aperture && 'ƒ/'+aperture,
    shutter && shutter+' s',
    focalLength && focalLength+'mm',
    iso && 'ISO '+iso
  ].filter(Boolean).join(' · ');
}
const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];

// Apple recommends previews at least 900 px wide. Narrow portraits use the 2400 px file.
export function previewImage(p){
  const scale=1440/Math.max(p.width,p.height);
  const medium={file:'photos/medium/'+p.file,width:Math.round(p.width*scale),height:Math.round(p.height*scale)};
  return medium.width>=900?medium:{file:'photos/'+p.file,width:p.width,height:p.height};
}

// "December 2026", "August – December 2026" or "August 2025 – December 2026".
export function monthRange(dates){
  const sorted=[...dates].sort();
  const [first,last]=[sorted[0],sorted.at(-1)].map(d=>({year:d.slice(0,4),month:monthNames[d.slice(5,7)-1]}));
  if(first.year!==last.year)return first.month+' '+first.year+' – '+last.month+' '+last.year;
  if(first.month!==last.month)return first.month+' – '+last.month+' '+last.year;
  return last.month+' '+last.year;
}

// The head of every view. The build writes it into each page and in-page navigation applies the same.
export function viewMeta(photos,route,photo){
  if(photo){
    const title=photoTitle(photo);
    return {title:title+'｜'+site,description:photo.alt,path:photoPath(photo),preview:{title,description:byline,photo}};
  }
  const series=route.filters?.series;
  // Favorites differ for each browser, so the view stays out of search results and has no preview.
  if(series==='favorites')return {title:routeTitle(route),description:homeDescription,noindex:true};
  const opening=photos.find(p=>p.featured===1)||photos[0];
  const s=collections.find(c=>c.id===series);
  if(s){
    const members=findPhotos(photos,{series:s.id});
    const story=stories[s.id]?.zh.split('\n')[0];
    const count=members.length+(members.length===1?' photograph':' photographs');
    return {title:routeTitle(route),description:story||homeDescription,path:route.path,preview:{
      title:collectionTitle(s),photo:members.find(p=>p.id===s.cover)||members[0]||opening,
      description:[count+(members.length?' · '+monthRange(members.map(p=>p.date)):''),story,byline].filter(Boolean).join('\n')
    }};
  }
  const portrait=route.section==='about'&&photos.find(p=>p.id==='camera-in-the-dark');
  const name=sectionTitles[route.section];
  return {title:routeTitle(route),description:homeDescription,path:route.path??'',preview:{
    title:name||homeTitle,description:homeDescription,photo:portrait||opening
  }};
}
export function headTags({path,preview,noindex}){
  if(noindex)return [['meta',{name:'robots',content:'noindex'}]];
  // A static page cannot see the query string, so filtered views share the canonical address of their view.
  const url=siteUrl+'/'+path.split('?')[0],image=previewImage(preview.photo);
  const og=[['site_name',site],['type','website'],['locale','zh_TW'],['title',preview.title],['description',preview.description],['url',url],
    ['image',siteUrl+'/'+image.file],['image:type','image/webp'],['image:width',image.width],['image:height',image.height],['image:alt',preview.photo.alt]];
  return [...og.map(([key,value])=>['meta',{property:'og:'+key,content:String(value)}]),
    ['meta',{name:'twitter:card',content:'summary_large_image'}],['link',{rel:'canonical',href:url}]];
}

// Opening and closing photographs frame each story. Studio controls the order in between.
export const stories={
  stars:{
    zh:"我們走進山裡，等一顆未必會出現的流星。\n後來才發現，等待本身也值得被記住。",
    en:"We went into the mountains to wait for a meteor that might never come. What I remember most is the waiting.",
    start:["horizon-glow","meteors-3052","meteors-3021","three-in-the-open"],
    end:["meteors-3011","album-3026-two-distant-figures","album-3024-a-red-point-in-the-night"]
  },
  hongkong:{
    zh:"山與海之間，城市向上生長。\n我在霓虹、街巷與樓宇之間，尋找香港的呼吸。",
    en:"Between the hills and the sea, the city grows upwards. I follow the pulse of Hong Kong through neon signs and narrow streets.",
    start:["diverging-wakes","victoria-harbour","up-the-incline","the-turn"],
    end:["neon-wall","album-5384-a-glance-above-the-harbour","night-bend"]
  },
  anime:{
    zh:"展場的大門一開，故事裡的人就走了出來。\n到了散場時刻，面具也有了倦意。",
    en:"When the doors open, characters step off the page. By closing time even the masks look tired.",
    start:["this-way-please","album-0705-pointing-at-the-lens","taking-aim","close-quarters"],
    end:["mask-on-a-chair","treasures-on-the-seats","convention-finds"]
  },
  piano:{
    zh:"琴鍵有黑白，水墨有濃淡。\n在聲音與靜默之間，光替旋律留下了形狀。",
    en:"Black and white keys, a wash of ink. In the pauses between notes, light gives the melody a shape.",
    start:["from-the-piano-bench","piano-in-the-light"],
    end:["under-the-lid"]
  },
  coast:{
    zh:"沿著海岸走，腳步有時比潮水慢。\n回頭才發現，夕陽還留在岩壁上。",
    en:"On a walk along the coast, the tide overtakes me. I turn back and find the last of the sun on the rocks.",
    start:["on-deck","coastal-pause","facing-the-tide","out-to-sea"],
    end:["sunset-on-the-rocks","album-2519-sunset-beside-the-cliff","moon-on-the-water"]
  },
  quartet:{
    zh:"一張仰起的臉，一盞門燈，一面牆。\n最後，光落回握著相機的人身上。",
    en:"An upturned face, a lamp by the door, a wall. At last the light falls on the one holding the camera.",
    start:["a-shaft-of-light","at-the-landing","under-a-streetlamp","camera-in-the-dark"],
    end:[]
  },
  friends:{
    zh:"每次合照前，總有人還在笑，有人忙著找位置。\n我喜歡把這幾秒也留下來。",
    en:"Someone is still laughing. Someone else is looking for a place to stand. I like to keep those few seconds before a group portrait.",
    start:["in-discussion","by-the-stands","under-the-basket","on-the-court"],
    end:["behind-the-camera","beyond-the-pose","before-we-go"]
  },
  aquarium:{
    zh:"隔著一面玻璃，我們跟著魚群慢下來。\n偶爾，玻璃的另一端也有誰在看我們。",
    en:"On this side of the glass, we slow to the pace of the fish. Every so often, someone on the other side looks back.",
    start:["album-2664-diving-in-coral-sea","under-the-waves","adrift","free-floating"],
    end:["a-curious-look","through-the-glass","swimming-in-tandem"]
  },
  neon:{
    zh:"天還有一點藍，街燈已經亮了。\n走過一扇扇櫥窗，臉上的顏色也跟著換了。",
    en:"Streetlights come on while the sky is still blue. With each shop window we pass, the colours on our faces change.",
    start:["blue-hour","waiting-under-streetlights","neon-wall","hands-in-his-hair"],
    end:["night-bend","at-the-landing","under-a-streetlamp"]
  },
  stage:{
    zh:"手指撥動琴弦，歌手抬手換氣。\n快門按下去，歌還在繼續。",
    en:"Fingers brush the strings. The singer draws breath. The shutter closes and the song goes on.",
    start:["opening-number","down-the-neck","the-next-line"],
    end:["high-note","in-full-voice"]
  },
  garden:{
    zh:"順著流水找一條小徑，在柳樹下坐一會兒。\n等到起身，樹影已經移過了長椅。",
    en:"I follow the water to a path and sit under a willow. By the time I get up, the shade has crossed the bench.",
    start:["over-the-rocks","stone-lantern","willow-garden","petals-in-the-sun"],
    end:["midday-reading","in-the-shade","under-the-pine"]
  },
  table:{
    zh:"一頓飯的記憶，有時從廚房開始。\n鍋裡一簇火，桌上多了一雙等不及的筷子。",
    en:"Sometimes a meal begins in memory with a flare of fire in the kitchen and a pair of impatient chopsticks at the table.",
    start:["a-bowl-of-congee","heart-on-the-griddle","steak-dinner","roast-platter"],
    end:["flare","wok-fried-noodles","the-clay-pot-arrives"]
  },
  city:{
    zh:"抬頭看樓，低頭看路。\n走到櫥窗前，才發現自己也進了畫面。",
    en:"I look up at the buildings and down at the pavement. In a shop window I catch myself in the frame.",
    start:["album-7092-across-the-lawn","verticals","the-turn","follow-the-arrow"],
    end:["waiting-under-streetlights","night-walk","in-the-glass"]
  },
  objects:{
    zh:"書堆上的鬧鐘、窗邊的紙燈。\n一天過去，這些小東西還在原處等我。",
    en:"A clock on a stack of books, a paper lamp by the window. At the end of the day these small things are just where I left them.",
    start:["on-the-books","coffee-corner","glazed-clay"],
    end:["twin-moons","at-the-desk","pages-in-lamplight"]
  },
};

// Test the whole selection before applying the active subject, so visitors
// can switch directly between subjects without clearing the first one.
export function availableSubjects(selection,series){
  return [...Object.keys(commonSubjects),...(collectionSubjects[series]||[])].filter(subject=>
    selection.some(p=>hasSubject(p,subject)) && selection.some(p=>!hasSubject(p,subject))
  );
}

export function findPhotos(photos,{series,category,period,q='',sort}){
  const terms=normalized(q).split(/\s+/).filter(Boolean);
  const results=photos.filter(p=>
    (!series||p.collections?.includes(series)) &&
    (!category||hasSubject(p,category)) &&
    (!period||p.date.startsWith(period)) &&
    terms.every(term=>searchable(p).includes(term))
  );
  if(sort==='newest') results.sort((a,b)=>b.date.localeCompare(a.date));
  if(sort==='oldest') results.sort((a,b)=>a.date.localeCompare(b.date));
  if(stories[series]&&(!sort||sort==='curated')){
    const {start,end}=stories[series];
    const ranks=new Map([...start,null,...end].map((id,i)=>[id,i]));
    const groups=new Map(photos.filter(p=>p.stack&&ranks.has(p.id)).map(p=>[p.stack,ranks.get(p.id)]));
    const rank=p=>groups.get(p.stack)??ranks.get(p.id)??start.length;
    results.sort((a,b)=>rank(a)-rank(b));
  }
  return results;
}

// Keep individual photo IDs intact. Frame 1 leads each group unless a filter
// excludes it or the visitor explicitly sorts by date.
export function indexFrames(photos){
  const groups=new Map();
  for(const p of photos){
    if(!p.stack)continue;
    if(!groups.has(p.stack))groups.set(p.stack,[]);
    groups.get(p.stack).push(p);
  }
  for(const frames of groups.values())frames.sort((a,b)=>a.frame-b.frame);
  const framesOf=p=>groups.get(p.stack)||[p];
  function covers(matches,sort='curated'){
    const available=new Set(matches),seen=new Set(),items=[];
    for(const p of matches){
      if(!p.stack){items.push(p);continue;}
      if(seen.has(p.stack))continue;
      seen.add(p.stack);
      items.push(sort==='curated'?framesOf(p).find(x=>available.has(x)):p);
    }
    return items;
  }
  function archiveEntries(matches,{series,category,period,q,sort='curated'}={}){
    if(series==='favorites')return matches;
    const entries=covers(matches,sort);
    if(series||category||period||q?.trim()||sort!=='curated')return entries;
    // Move whole groups only in the default Archive. Keep Studio order within each list.
    const first=[],last=[];
    for(const p of entries){
      if(p.featured||p.highlight)last.push(p);
      else first.push(p);
    }
    return first.concat(last);
  }
  return {framesOf,covers,archiveEntries};
}
