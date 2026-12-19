// The first six covers appear on the homepage. References use permanent photo IDs.
export const collections = [
  ['stars', '星夜之約', 'Under the Stars', 'meteors-3052', '50% 78%'],
  ['hongkong', '港城漫遊', 'Hong Kong Diaries', 'victoria-harbour'],
  ['anime', '次元之間', 'Beyond Reality', 'taking-aim', '50% 32%'],
  ['piano', '琴與墨', 'Piano & Ink', 'from-the-piano-bench', '50% 48%'],
  ['coast', '海岸線', 'Along the Coast', 'sunset-on-the-rocks'],
  ['friends', '我們的日子', 'Days Together', 'shared-laughter'],
  ['aquarium', '水下世界', 'Underwater Worlds', 'under-the-waves'],
  ['neon', '霓虹之後', 'After Neon', 'blue-hour'],
  ['stage', '光與聲', 'Light & Sound', 'down-the-neck'],
  ['garden', '庭園漫步', 'Garden Walks', 'willow-garden'],
  ['table', '餐桌記憶', 'Around the Table', 'sashimi'],
  ['city', '城市散步', 'City Walks', 'striped-facade'],
  ['objects', '小物日記', 'Everyday Objects', 'on-the-books']
].map(([id,title,english,cover,position])=>({id,title,english,cover,position}));

export const names = {風景:'Landscape', 人物:'Portraits', 日常:'Everyday', 星空:'Night Sky', 舞台:'Stage', 動漫展:'Anime Con', 靜物:'Still Life'};
const tags = {
  ...names, 夜景:'night lights', 剪影:'silhouette', 夕陽:'sunset', 海岸:'coast beach sea',
  星空:'night sky stars stargazing', 香港:'hong kong', 城市:'city street', 旅遊:'travel',
  美食:'food', 朋友:'friends', 音樂:'music', 鋼琴:'piano', 吉他:'guitar', 模型:'figures figurines models',
  扮裝:'cosplay 角色扮演', 花草:'flowers plants', 建築:'architecture', 體育:'sports', 水族館:'aquarium'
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

export function findPhotos(photos,{series,category,period,q='',sort},likes=()=>0){
  const terms=normalized(q).split(/\s+/).filter(Boolean);
  const results=photos.filter(p=>
    (!series||p.collections?.includes(series)) &&
    (!category||p.category===category||p.tags?.includes(category)) &&
    (!period||p.date.startsWith(period)) &&
    terms.every(term=>searchable(p).includes(term))
  );
  if(sort==='likes') results.sort((a,b)=>likes(b)-likes(a));
  if(sort==='newest') results.sort((a,b)=>b.date.localeCompare(a.date));
  if(sort==='oldest') results.sort((a,b)=>a.date.localeCompare(b.date));
  return results;
}

// Keep individual photo IDs intact. Frame 1 leads each group unless a filter
// excludes it or the visitor explicitly sorts by likes or date.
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
  return {framesOf,covers};
}
