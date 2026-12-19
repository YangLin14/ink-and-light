import {titleSlug} from '../public/curation.js';

// Reserve published names before assigning URLs to new or renamed photos.
export function updatePhotoRoutes(photos,previous){
  const owners=new Map();
  for(const p of previous.values()){
    owners.set(p.slug||titleSlug(p),p.id);
    for(const alias of p.aliases||[])owners.set(alias,p.id);
  }
  for(const p of photos){
    const old=previous.get(p.id);
    const base=titleSlug(p);
    if(old&&titleSlug(old)===base)continue;
    let slug=base;
    for(let i=2;owners.has(slug)&&owners.get(slug)!==p.id;i++)slug=base+'-'+i;
    owners.set(slug,p.id);
    if(slug===base)delete p.slug;
    else p.slug=slug;
    if(old){
      const aliases=new Set(old.aliases);
      aliases.add(old.slug||titleSlug(old));
      aliases.delete(slug);
      if(aliases.size)p.aliases=[...aliases];
      else delete p.aliases;
    }
  }
}
