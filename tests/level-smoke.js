const fs=require('fs'),vm=require('vm'),cp=require('child_process');
const path=require('path');
const photo=process.argv[2];
const out=cp.execFileSync('python',['-c','from PIL import Image;import sys,struct; i=Image.open(sys.argv[1]).convert("RGBA");sys.stdout.buffer.write(struct.pack("<II",*i.size)+i.tobytes())',photo],{maxBuffer:50*1024*1024});
const w=out.readUInt32LE(0),h=out.readUInt32LE(4),data=new Uint8ClampedArray(out.subarray(8));
(async()=>{
 const {instance}=await WebAssembly.instantiate(fs.readFileSync('public/core.wasm'));
 const a=instance.exports;
 const p=a.input(data.length);new Uint8Array(a.memory.buffer,p,data.length).set(data);
 const q=a.run(w,h);let g=JSON.parse(new TextDecoder().decode(new Uint8Array(a.memory.buffer,q,a.length())));
 console.log('grid pitch',g?.pitch,'slots',g?.cells.length);
 const ctx=vm.createContext({atob});vm.runInContext(fs.readFileSync('public/level-templates.js','utf8')+'\n'+fs.readFileSync('public/levels.js','utf8')+'\nthis.read=LevelReader.read;',ctx);
 console.log(g?.cells.map(([pos,x,y])=>[pos,ctx.read({width:w,height:h,data},g.pitch,x,y)]));
})().catch(e=>{console.error(e);process.exitCode=1});
