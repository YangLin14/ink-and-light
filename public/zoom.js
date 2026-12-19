// Keep coordinates relative to the center of the fitted photograph.
export function photoZoom(image,controls,{onZoom,onSwipe,onDoubleTap}){
  const viewport=image.parentElement;
  const minus=controls.querySelector('#zoom-out'),plus=controls.querySelector('#zoom-in');
  const fit=controls.querySelector('#zoom-fit');
  const pointers=new Map();
  const max=4;
  let scale=1,x=0,y=0,start=null,lastTap=null;

  function paint(){
    if(scale>1){
      const dx=Math.max(0,(image.offsetWidth*scale-viewport.clientWidth)/2);
      const dy=Math.max(0,(image.offsetHeight*scale-viewport.clientHeight)/2);
      x=Math.max(-dx,Math.min(dx,x));
      y=Math.max(-dy,Math.min(dy,y));
    }else x=y=0;
    image.style.transform=scale===1?'':`translate(${x}px,${y}px) scale(${scale})`;
    image.classList.toggle('zoomed',scale>1);
    const label=Math.round(scale*100)+'%';
    if(fit.textContent!==label)fit.textContent=label;
    if((scale===1&&document.activeElement===minus)||(scale===max&&document.activeElement===plus)){
      fit.focus({preventScroll:true});
    }
    minus.disabled=scale===1;
    plus.disabled=scale===max;
  }
  function reset(){
    pointers.clear();
    start=lastTap=null;
    scale=1;
    paint();
  }
  function zoomTo(value,point,previous=point){
    const next=Math.min(max,Math.max(1,value));
    if(scale===1&&next>1)onZoom();
    const ratio=next/scale;
    // Preserve the detail under the cursor or the moving pinch midpoint.
    if(point){
      const rect=viewport.getBoundingClientRect();
      const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
      x=point.x-cx-(previous.x-cx-x)*ratio;
      y=point.y-cy-(previous.y-cy-y)*ratio;
    }else{x*=ratio;y*=ratio;}
    lastTap=null;
    scale=next;
    paint();
  }
  plus.onclick=()=>zoomTo(scale+.5);
  minus.onclick=()=>zoomTo(scale-.5);
  fit.onclick=reset;
  function keydown(e){
    if(e.ctrlKey||e.metaKey||e.altKey)return false;
    if(e.key==='+'||e.key==='=')plus.click();
    else if(e.key==='-')minus.click();
    else if(e.key==='0'||(e.key==='Escape'&&scale>1))reset();
    else return false;
    e.preventDefault();
    return true;
  }
  new ResizeObserver(()=>{if(scale>1)paint();}).observe(viewport);
  image.addEventListener('wheel',e=>{
    if(!e.deltaY)return;
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1;
    const delta=Math.max(-150,Math.min(150,e.deltaY*unit));
    zoomTo(scale*Math.exp(-delta*(e.ctrlKey ? .012 : .003)),{x:e.clientX,y:e.clientY});
  },{passive:false});

  function pinch(){
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))};
  }
  image.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    image.setPointerCapture(e.pointerId);
    const point={x:e.clientX,y:e.clientY};
    pointers.set(e.pointerId,point);
    if(pointers.size===1)start=point;
    else start=lastTap=null;
  };
  image.onpointermove=e=>{
    const prev=pointers.get(e.pointerId);
    if(!prev)return;
    const before=pointers.size===2?pinch():null;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(before){
      const after=pinch();
      zoomTo(scale*after.distance/before.distance,after,before);
    }else if(scale>1){
      x+=e.clientX-prev.x;
      y+=e.clientY-prev.y;
      paint();
    }
  };
  image.onpointercancel=image.onlostpointercapture=e=>{
    if(pointers.delete(e.pointerId))start=lastTap=null;
  };
  image.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||!start)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    start=null;
    if(scale===1&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3){
      lastTap=null;
      onSwipe(dx<0?1:-1);
      return;
    }
    if(Math.hypot(dx,dy)>12){lastTap=null;return;}
    const now=performance.now();
    if(lastTap&&now-lastTap.t<340&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<35){
      onDoubleTap();
      lastTap=null;
    }else lastTap={t:now,x:e.clientX,y:e.clientY};
  };
  reset();
  return {reset,keydown};
}
