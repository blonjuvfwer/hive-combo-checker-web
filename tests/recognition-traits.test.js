const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const gifted=require('../public/gifted.js');
const ctx=vm.createContext({atob});
vm.runInContext(fs.readFileSync('public/level-templates.js','utf8')+'\n'+fs.readFileSync('public/levels.js','utf8')+'\nthis.ocr=LevelReader;this.templates=LEVEL_TEMPLATES;',ctx);
function sample(p,draw){
 const w=Math.ceil(p*1.8),h=w,c=Math.floor(w/2),data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const rgb=draw((x-c)/p,(y-c)/p);data.set([...rgb,255],4*(y*w+x));}
 return {frame:{width:w,height:h,data},c};
}
function rim(p,isGifted,combo,epic=false){
 return sample(p,(x,y)=>{
  const r=Math.max(Math.abs(y)/.5,(Math.abs(x)+.69*Math.abs(y))/.69);
  const angle=Math.atan2(y,x);
  if(combo&&angle<1.5&&angle>-2.0&&r>.74&&r<.94)return r<.79||r>.89?[72,55,25]:[215,202,119];
  if(isGifted&&r>.66&&r<.86)return [255,255,12];
  if(r<.73)return epic?[255,222,12]:[75,231,241];
  if(r<1.0)return [204,142,9];
  return [179,135,30];
 });
}
for(const p of [45,80,145]){
 for(const epic of [false,true])for(const combo of [false,true])for(const g of [false,true]){
  const {frame,c}=rim(p,g,combo,epic);
  const result=gifted.inspect(frame,p,c,c,epic,combo);
  assert.equal(result.gifted,g,`gifted ${p} ${epic} ${combo} ${g}`);
 }
}
for(const p of [45,80,145]){
 const {frame,c}=sample(p,(x,y)=>{
   const r=Math.max(Math.abs(y)/.5,(Math.abs(x)+.69*Math.abs(y))/.69);
   return r<.73?[255,255,4]:[210,150,8];
 });
 assert.equal(gifted.inspect(frame,p,c,c,true,false).gifted,false,"bright epic face isn't a gifted border");
}
function digits(n,p,fill){
 const [_,ratio,b64]=ctx.templates.find(t=>t[0]===n);
 const mask=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 const hh=.25, ww=hh*ratio;
 function ink(x,y){const i=Math.floor((x+.43+ww/2)/ww*28),j=Math.floor((y+hh/2)/hh*24);return i>=0&&i<28&&j>=0&&j<24&&mask[j*28+i]>=2;}
 return sample(p,(x,y)=>{
  if(ink(x,y))return fill;
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(ink(x+i/p,y+j/p))return [30,28,24];
  return [75,216,237];
 });
}
for(const [n,fill] of [[7,[245,245,245]],[9,[180,149,88]],[8,[242,238,235]],[10,[250,250,250]],[12,[250,250,250]],[5,[230,55,40]]]){
 const {frame,c}=digits(n,110,fill);
 const result=ctx.ocr.inspect(frame,110,c,c);
 assert.equal(result.level,n,JSON.stringify({n,fill,result}));
}
let correct=0,unknown=0;
for(const p of [45,65,100])for(let n=1;n<=25;n++){
 const {frame,c}=digits(n,p,[245,245,245]);
 const r=ctx.ocr.inspect(frame,p,c,c);
 if(r.level===n)correct++;
 else if(r.level===null)unknown++;
 else assert.fail(JSON.stringify({p,n,result:r}));
}
assert.ok(correct>=60,`Only ${correct}/75 synthetic levels recognized (${unknown} unknown)`);
console.log(`Multi-scale level test: ${correct}/75 correct; ${unknown} left for review.`);
const {frame,c}=sample(100,()=>[75,216,237]);
assert.equal(ctx.ocr.inspect(frame,100,c,c).level,null);
console.log('Synthetic gifted rim and level tests passed.');
