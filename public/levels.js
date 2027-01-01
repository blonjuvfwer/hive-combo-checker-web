// Local, best-effort level OCR. Only strong matches are returned; review is authoritative.
const LevelReader = (() => {
  let templates;
  const W = 28, H = 24;
  function normalize(mask, w, h, box) {
    const out = [];
    for (let j=0;j<H;j++) for(let i=0;i<W;i++) {
      let hits=0;
      for (const a of [.25,.75]) for (const b of [.25,.75]) {
        const x=Math.min(w-1,Math.floor(box.x+(i+a)*box.w/W));
        const y=Math.min(h-1,Math.floor(box.y+(j+b)*box.h/H));
        hits+=mask[y*w+x]||0;
      }
      out.push(hits/4);
    }
    return out;
  }
  function bounds(mask,w,h) {
    let x=w,y=h,x1=-1,y1=-1;
    for(let j=0;j<h;j++) for(let i=0;i<w;i++) if(mask[j*w+i]){
      x=Math.min(x,i);y=Math.min(y,j);x1=Math.max(x1,i);y1=Math.max(y1,j);
    }
    return x1<0?null:{x,y,w:x1-x+1,h:y1-y+1};
  }
  function build() {
    return LEVEL_TEMPLATES.map(([n,ratio,data])=>({n,ratio,mask:Float32Array.from(atob(data),c=>c.charCodeAt(0)/4)}));
  }
  const unknown = (candidate=null,score=0,margin=0) => ({level:null,candidate,score,margin,uncertain:true});
  function inspect(frame,p,cx,cy) {
    if(p<26)return unknown();
    templates ||= build();
    const x0=Math.max(0,Math.floor(cx-p*.69)), y0=Math.max(0,Math.floor(cy-p*.24));
    const w=Math.min(frame.width-x0,Math.ceil(p*.58)),h=Math.min(frame.height-y0,Math.ceil(p*.48));
    if(w<9||h<10)return unknown();
    const pixel=(x,y)=>{const i=4*((y0+y)*frame.width+x0+x);return [frame.data[i],frame.data[i+1],frame.data[i+2]]};
    const masks=[
      ([r,g,b])=>Math.min(r,g,b)>180,
      ([r,g,b])=>r>150&&r>g*1.35&&r>b*1.2,
      ([r,g,b])=>r>165&&g>155&&b<125,
      ([r,g,b])=>g>150&&g>r*1.18&&g>b*1.13,
      // Mutations and shadows can give the digits a bronze, green, red or gray fill.
      // A dark contiguous outline must still surround the candidate.
      ([r,g,b])=>r>110&&g>85&&b>35&&r>g*1.06&&r<g*1.37&&b>r*.36&&b<r*.66,
      ([r,g,b])=>Math.min(r,g,b)>125&&Math.max(r,g,b)-Math.min(r,g,b)<32,
      ([r,g,b])=>r>95&&r>g*1.5&&r>b*1.35&&b>20,
      ([r,g,b])=>g>100&&g>r*1.12&&g>b*1.18&&r>40
    ];
    const candidates=new Map(), pairs=new Map();
    for (const [maskIndex,rule] of masks.entries()) {
      const mask=new Uint8Array(w*h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[y*w+x]=+rule(pixel(x,y));
      const seen=new Uint8Array(mask.length),parts=[];
      for(let i=0;i<mask.length;i++){
        if(!mask[i]||seen[i])continue;
        let q=[i],box={x:i%w,y:Math.floor(i/w),x1:i%w,y1:Math.floor(i/w)},dark=0,edge=0;
        seen[i]=1;
        for(let k=0;k<q.length;k++){
          let j=q[k],x=j%w,y=Math.floor(j/w);
          box.x=Math.min(box.x,x);box.x1=Math.max(box.x1,x);box.y=Math.min(box.y,y);box.y1=Math.max(box.y1,y);
          for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
            if(!dx&&!dy)continue;
            let xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
            let t=yy*w+xx;
            if(mask[t]){if(!seen[t]){seen[t]=1;q.push(t);}}
            else {edge++;const rgb=pixel(xx,yy),inside=pixel(x,y);if(Math.max(...rgb)<125 || (Math.max(...rgb)<230 && Math.max(...rgb)<Math.max(...inside)*.87))dark++;}
          }
        }
        box.w=box.x1-box.x+1;box.h=box.y1-box.y+1;
        if(box.h>=p*.115&&box.h<=p*.39&&box.w>=p*.022&&box.w<=p*.43&&q.length>=Math.max(4,p*.055)&&dark/Math.max(1,edge)>(maskIndex<4?.15:.18)&&box.y>0&&box.y1<h-1)parts.push({...box,q});
      }
      parts.sort((a,b)=>a.x-b.x);
      for(let i=0;i<parts.length;i++)for(let len=1;len<=2;len++){
        if(i+len>parts.length)continue;
        const use=parts.slice(i,i+len);
        if(len===2&&(Math.abs(use[0].y-use[1].y)>p*.065||Math.abs(use[0].h-use[1].h)>p*.085||use[1].x-use[0].x1>p*.135||use[1].x<=use[0].x1))continue;
        const clean=new Uint8Array(w*h);for(const a of use)for(const j of a.q)clean[j]=1;
        const box=bounds(clean,w,h), mid=(box.x+box.w/2+x0-cx)/p;
        if(mid<-.59||mid>-.24||Math.abs(box.y+box.h/2+y0-cy)>p*.105)continue;
        const observed=normalize(clean,w,h,box);
        for(const t of templates){
          if(String(t.n).length!==len && len===2)continue;
          let dot=0,a=0,b=0;for(let k=0;k<observed.length;k++){dot+=observed[k]*t.mask[k];a+=observed[k]**2;b+=t.mask[k]**2;}
          const score=2*dot/(a+b+1e-6)-.10*Math.abs(Math.log((box.w/box.h)/t.ratio))-.16*Math.abs(mid+.43) - (maskIndex>=4?.025:0) - .08*Math.abs(box.h/p-.26);
          const pool=len===2?pairs:candidates;
          pool.set(t.n,Math.max(pool.get(t.n)||0,score));
        }
      }
    }
    const orderedPairs=[...pairs].sort((a,b)=>b[1]-a[1]);
    const singles=[...candidates].sort((a,b)=>b[1]-a[1]);
    const ranked=orderedPairs[0]?.[1]>=.72?orderedPairs:singles;
    if(!ranked.length)return unknown();
    const [candidate,score]=ranked[0],margin=score-(ranked[1]?.[1]||0);
    const threshold=p<40?.80:.745, minMargin=p<40?.065:.043;
    if(score<threshold||margin<minMargin)return unknown(score>=.64?candidate:null,score,margin);
    return {level:candidate,candidate,score,margin,uncertain:false};
  }
  return {inspect,read:(...args)=>inspect(...args).level};
})();
