import {photoPath} from '../public/curation.js';

// Link previews always point at the custom domain, wherever the build runs.
export const site='https://inkandlight.page';
const siteName='墨光 Ink & Light';
const byline=siteName+' — Yang Lin';
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const photoTitle=p=>[p.title,p.english].filter(Boolean).join(' · ');

// Apple recommends previews at least 900 px wide. Narrow portraits use the 2400 px file.
export function previewImage(p){
  const scale=1440/Math.max(p.width,p.height);
  const medium={file:'photos/medium/'+p.file,width:Math.round(p.width*scale),height:Math.round(p.height*scale)};
  return medium.width>=900?medium:{file:'photos/'+p.file,width:p.width,height:p.height};
}

function replaceOnce(html,pattern,replacement){
  const matches=html.match(new RegExp(pattern,'g'));
  if(matches?.length!==1)throw Error('Expected one match in index.html for '+pattern);
  return html.replace(pattern,()=>replacement);
}

function shareTags({title,description,url,photo,alt}){
  const image=previewImage(photo);
  const tags=[
    ['og:site_name',siteName],['og:type','website'],['og:locale','zh_TW'],
    ['og:title',title],['og:description',description],['og:url',url],
    ['og:image',site+'/'+image.file],['og:image:type','image/webp'],
    ['og:image:width',image.width],['og:image:height',image.height],['og:image:alt',alt],
    ['twitter:card','summary_large_image']
  ];
  return tags.map(([key,value])=>'<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(value)+'">').join('\n')
    +'\n<link rel="canonical" href="'+escape(url)+'">\n';
}

export function homePage(template,photos){
  const cover=photos.find(p=>p.featured===1);
  const description=template.match(/<meta name="description" content="([^"]*)">/)?.[1];
  if(!cover||!description)throw Error('The home page needs a first slide and a description.');
  return replaceOnce(template,'</head>',shareTags({
    title:siteName+'｜攝影作品集',description:description.replaceAll('&amp;','&'),
    url:site+'/',photo:cover,alt:cover.alt
  })+'</head>');
}

// Each photo page is the gallery itself, with its own preview tags. The script opens the viewer.
export function photoPage(template,p){
  const url=site+'/'+photoPath(p);
  let html=replaceOnce(template,'<meta charset="utf-8">','<meta charset="utf-8"><base href="/">');
  html=replaceOnce(html,/<title>[^<]*<\/title>/,'<title>'+escape(photoTitle(p))+'｜墨光 Ink &amp; Light</title>');
  html=replaceOnce(html,/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(p.alt)+'">');
  // Fetch the shared frame's preview first instead of the opening slide.
  html=replaceOnce(html,/<link rel="preload" as="image"[^>]*>/,'<link rel="preload" as="image" href="photos/thumb/'+escape(p.file)+'" fetchpriority="high">');
  return replaceOnce(html,'</head>',shareTags({title:photoTitle(p),description:byline,url,photo:p,alt:p.alt})+'</head>');
}

export function redirects(photos){
  return photos.flatMap(p=>(p.aliases||[]).map(alias=>'/photo/'+alias+' /'+photoPath(p)+' 301\n')).join('');
}
