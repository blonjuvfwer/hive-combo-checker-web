const assert=require('node:assert/strict');
const fs=require('node:fs');
const A=require('../public/progression.js');
const combos=Object.fromEntries(require('../public/combos.json').map(c=>[c.id,c]));
const bonus=require('../public/bonuses.json');
(async()=>{
 const {instance:{exports:w}}=await WebAssembly.instantiate(fs.readFileSync('public/core.wasm'));
 const solve=state=>{const data=Buffer.from(JSON.stringify(state));const ptr=w.input(data.length);new Uint8Array(w.memory.buffer,ptr,data.length).set(data);const p=w.run(0,0);return JSON.parse(Buffer.from(new Uint8Array(w.memory.buffer,p,w.length())).toString())};
 const board=Array.from({length:50},(_,p)=>p%10<6?{name:'Music',level:8,gifted:false,locked:false,mutation:''}:null);
 // Out Of Reach, with the Shocked Bee required by Bloat Buddies.
 for(const [x,y,name,gifted] of combos.HC495.slots)board[(x-1)*10+y-1]={name,gifted,level:8,locked:true,mutation:''};
 board[22].name='Bumble';board[45].name='Bubble';
 // Distinguishable ordinary surplus bees and missing support.
 for(const p of [3,4,5,13,14,15,24,25])board[p].name='Demon';
 const request=release=>solve({board,release,plan:[]});
 const result=request([]);
 const options=A.comboOpportunities(board,result,combos,{},bonus,request);
 console.log('Active:',result.groups.map(g=>combos[g.id].name));
 console.log('Options:',options.map(o=>[o.name,o.release?.name,o.release?.reused.map(b=>b.name)]));
 assert.ok(result.groups.some(g=>g.id==='HC495'));
 const upgrade=options.find(o=>o.id==='HC418'&&o.release?.id==='HC495');
 assert.ok(upgrade,'should identify Bloat Buddies by releasing Out Of Reach');
 assert.ok(upgrade.release.reused.some(b=>b.name==='Shocked'));
 assert.ok(!result.ready.some(g=>g.id==='HC418'));
 const before=JSON.stringify(board);
 assert.ok(options.every(o=>o.ingredients.every(b=>board[b.p].name===b.name)));
 const recs=A.recommendations(board,result,combos,{},bonus,options);
 assert.ok(!recs.some(r=>r.kind==='Active combo'||r.kind==='Combo opportunity'));
 const reserved=new Set(options.flatMap(o=>o.affected));
 assert.ok(recs.flatMap(r=>r.changes||[]).every(x=>!reserved.has(x.p)));
 assert.equal(JSON.stringify(board),before);
 // Verify every proposed sequence can be applied to the original board while keeping all other groups intact.
 for(const o of options){
   const copy=board.slice(); for(const [x,y] of o.swaps)[copy[x],copy[y]]=[copy[y],copy[x]];
   for(const b of o.ingredients)assert.equal(copy[b.dest],board[b.p]);
   if(o.release){const g=result.groups.find(g=>g.id===o.release.id);assert.ok(g.cells.some(p=>copy[p].name!==board[p].name));}
   for(const g of result.groups.filter(g=>g.id!==o.release?.id))for(const p of g.cells)assert.equal(copy[p],board[p]);
 }
 console.log('Real WASM combo upgrade tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1});


