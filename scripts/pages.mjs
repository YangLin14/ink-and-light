import {collectionPath,collections,headTags,homeDescription,photoPath,readRoute,sections,siteUrl,viewMeta} from '../public/curation.js';
export {monthRange,previewImage} from '../public/curation.js';

export const site=siteUrl;
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const render=([tag,attrs])=>'<'+tag+Object.entries(attrs).map(([key,value])=>' '+key+'="'+escape(value)+'"').join('')+'>';

function replaceOnce(html,pattern,replacement){
  const matches=html.match(new RegExp(pattern,'g'));
  if(matches?.length!==1)throw Error('Expected one match in index.html for '+pattern);
  return html.replace(pattern,()=>replacement);
}

// Every page is the gallery itself with the head of its view. The script reads the address and shows that view.
function page(template,path,meta,preload){
  // A base relative to the page's depth keeps assets under the gallery root, even in a subfolder.
  let html=replaceOnce(template,'<base href="./">','<base href="'+(path.includes('/')?'../':'./')+'">');
  // Section links resolve against the base, so point them at this page to stay on it before the script loads.
  if(path)html=html.replaceAll('href="#','href="'+path+'#');
  html=replaceOnce(html,/<title>[^<]*<\/title>/,'<title>'+escape(meta.title)+'</title>');
  html=replaceOnce(html,/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(meta.description)+'">');
  // Fetch the shared frame's preview first instead of the opening slide.
  if(preload)html=replaceOnce(html,/<link rel="preload" as="image"[^>]*>/,'<link rel="preload" as="image" href="photos/thumb/'+escape(preload.file)+'" fetchpriority="high">');
  return replaceOnce(html,'</head>',headTags(meta).map(render).join('\n')+'\n</head>');
}

function checkTemplate(template){
  if(!template.includes('<meta name="description" content="'+homeDescription+'">'))throw Error('Keep the index.html description in step with homeDescription in curation.js.');
}
const view=(template,photos,path)=>page(template,path,viewMeta(photos,readRoute({pathname:'/'+path,search:'',hash:''})));
export const homePage=(template,photos)=>(checkTemplate(template),view(template,photos,''));
export const photoPage=(template,p)=>page(template,photoPath(p),viewMeta([],{},p),p);

// Every address the build writes, relative to the site root, without .html.
export function sitePages(template,photos){
  if(!photos.some(p=>p.featured===1))throw Error('The home page needs a first slide.');
  const pages=new Map([['index',homePage(template,photos)]]);
  for(const section of [...sections,'favorites'])pages.set(section,view(template,photos,section));
  for(const s of collections){
    if(photos.some(p=>p.collections?.includes(s.id)))pages.set(collectionPath(s),view(template,photos,collectionPath(s)));
  }
  for(const p of photos)pages.set(photoPath(p),photoPage(template,p));
  for(const path of pages.keys())if(!/^[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(path))throw Error('Invalid page address '+path);
  return pages;
}

export function redirects(photos){
  return photos.flatMap(p=>(p.aliases||[]).map(alias=>'/photo/'+alias+' /'+photoPath(p)+' 301\n')).join('');
}
