/* Hive Advisor rules. Conservative, explainable community-guide heuristics, not a simulator.
   Reviewed 2027-01-01; update this module as the December 2026 combo meta settles. */
const HiveAdvisor = (() => {
  const sources = {
    meta:'https://bssmeta.org/guides/hive-meta',
    progression:'https://bssmeta.org/guides/progression',
    combos:'https://timesaver.gg/blog/bee-swarm-simulator-hive-combos',
    mechanics:'https://beeswarmsimulatorwiki.com/wiki/hive-combos/'
  };
  const blue = new Set(['Bumble','Cool','Bubble','Bucko','Frosty','Diamond','Ninja','Buoyant','Tadpole','Cobalt']);
  const red = new Set(['Rad','Rascal','Fire','Rage','Riley','Demon','Shy','Precise','Spicy','Crimson']);
  const events = new Set(['Bear','Cobalt','Crimson','Digital','Festive','Gummy','Photon','Puppy','Tabby','Vicious','Windy']);
  const mythics = new Set(['Buoyant','Tadpole','Precise','Spicy','Vector','Fuzzy']);
  const preferred = {
    Mixed:['Bloat Buddies','Normies','Blue Team Go!','Red Team Go!','Fusion Bomb','Microboosters'],
    Blue:['Emboldening Song','Furry Friends','True Blue','Hyper Pop','Bloat Buddies','Blue Team Go!','Big Snowman'],
    Red:['Red Faction','Flames of Fury','Mythic Trio','Getting Revenge','Red Team Go!'],
    White:['Trampoline','Fleeting Marks','Fighter Jet','Mythic Trio','Furry Friends']
  };
  const colorOf = (n) => blue.has(n)?'Blue':red.has(n)?'Red':'Colorless';
  const address = p => 'ABCDE'[Math.floor(p/10)]+(p%10+1);
  function analyze(board) {
    const slots=board.flatMap((b,p)=>b&&!b.uncertain&&b.name?[{...b,p}]:[]);
    const n=slots.length, counts={};
    for(const b of slots)counts[b.name]=(counts[b.name]||0)+1;
    const c=(name)=>counts[name]||0;
    const colors={Blue:0,Red:0,Colorless:0};
    slots.forEach(b=>colors[colorOf(b.name)]++);
    const bcore=c('Buoyant')+c('Tadpole'), rcore=c('Precise')+c('Spicy'), wcore=c('Vector');
    let type='Mixed';
    if(n>=10){
      if(wcore>=Math.max(5,n*.23)&&wcore>c('Spicy')*1.7&&wcore>bcore*1.3)type='White';
      else if(bcore>=Math.max(3,n*.16)&&bcore>=rcore*1.5&&bcore>wcore || colors.Blue>=n*.55&&colors.Blue>=colors.Red*2.1)type='Blue';
      else if(rcore>=Math.max(4,n*.19)&&rcore>=bcore*1.6 || colors.Red>=n*.55&&colors.Red>=colors.Blue*2.1)type='Red';
    }
    const levels=slots.map(b=>b.level).filter(v=>Number.isInteger(v)&&v>=1&&v<=25).sort((a,b)=>a-b);
    const mean=levels.length?levels.reduce((a,b)=>a+b,0)/levels.length:null;
    const median=levels.length?(levels[Math.floor((levels.length-1)/2)]+levels[Math.floor(levels.length/2)])/2:null;
    const reliable=n>0&&levels.length>=Math.ceil(n*.7);
    let stage='Stage uncertain';
    if(reliable){
      if(type==='Mixed')stage=median<8||n<25?'Early mixed':median<12||n<40?'Mid-game mixed':'Late mixed / pre-specialization';
      else if(n<40||median<12||type==='Blue'&&bcore<Math.max(5,n*.25)||type==='Red'&&rcore<Math.max(6,n*.3)||type==='White'&&wcore<n*.3)stage='Early '+type.toLowerCase();
      else if(median<16||n<48)stage='Developing '+type.toLowerCase();
      else if(median<20)stage='Advanced '+type.toLowerCase();
      else stage='Endgame-level '+type.toLowerCase();
    }
    return {slots,n,counts,colors,type,stage,mean,median,reliable,levels,bcore,rcore,wcore};
  }
  function rateCombo(a,combo,effect,context={}) {
    if(!effect)return {rating:'Keep for now',reason:'No effect is recorded in the catalog; review in game before changing it.',score:2};
    const name=combo?.name||'', t=effect.toLowerCase(), type=a.type;
    const specialist=type!=='Mixed'&&context.ssa==='yes';
    const color=type.toLowerCase(), other=['blue','red','white'].filter(c=>c!==color);
    const clauses=t.split(' · '), positive=clauses.filter(s=>!/^[-−]|^0\.\d+×|no longer/.test(s));
    const matching=positive.some(s=>s.includes(color+' pollen')||s.includes(color+' field capacity')||s.includes(color+' boost')||s.includes(color+' bomb')||(type==='Blue'&&/bubble|balloon|tidal|frog|diamond drain/.test(s))||(type==='Red'&&/flame|inferno|super.?crit|rage/.test(s))||(type==='White'&&/triangulate|mark|goo/.test(s)));
    const general=positive.some(s=>/\+\d+% (?:capacity|pollen|unique instant conversion|convert rate|honey from tokens|honey at hive)|1\.[1-9]\d*× (?:capacity|convert rate|pollen)|melody|baby love|color boost stack|field boost stack/.test(s));
    const trade=clauses.some(s=>/^-\d|^0\.\d+×|no longer|consumes|instead of/.test(s));
    const utility=positive.some(s=>/bomb|inspire|focus|attack|nectar|critical|honey gift|boost|collector speed|shooting star|convert|pollen|capacity/.test(s));
    const favored=preferred[type].includes(name);
    const scarce=(combo?.slots||[]).length>=5;
    const early=a.n<30||a.reliable&&a.median<9;
    const mature=specialist&&a.n>=40&&a.reliable&&a.median>=14;
    let score=2, reason='';
    if(/no longer collects tokens/.test(t)){
      score=0;reason='Token Link stops collecting tokens. This removes a major source of ability collection; break the arrangement rather than destroying its bees.';
    }else if(clauses.includes("0.75× pollen")){
      score=0;reason='The 25% global pollen reduction outweighs the niche Basic Bee Inspire effect for normal progression. Rearrange the combo, keeping valuable gifted bees.';
    }else if(specialist&&type==='Blue'&&/-30% blue pollen/.test(t)){
      score=0;reason='This cuts the primary pollen color of your confirmed blue build by 30%. Rearrange it without rerolling the ingredients.';
    }else if(/0\.5× ability token lifespan/.test(t)){
      score=1;reason='Halving every ability token lifetime makes buffs harder to collect. Unless active testing proves otherwise, prefer an arrangement with normal token uptime.';
    }else if(/during beesmas only/.test(t)){
      score=2;reason='Seasonal Snowflake farming benefit, not a permanent honey upgrade. Keep while useful for Beesmas; otherwise free the layout for a stronger combo.';
    }else if(trade){
      score=type!=='Mixed'&&favored&&specialist?4:2;
      reason='The benefit comes with a real trade-off in the effect shown. '+(favored&&specialist?'It suits this specialist build if you maintain the affected buffs.':'Keep for now only if the extra power outweighs lost uptime or token collection; compare in your usual field.');
    }else if(favored&&(type==='Mixed'||specialist)){
      score=5;reason='A strong match for your '+type.toLowerCase()+' hive: the effect supports its common farming mechanics. Preserve the arrangement and its ingredients.';
    }else if(type!=='Mixed'&&matching){
      score=specialist?4:3;reason='The effect supports '+color+' farming or its core abilities. '+(specialist?'Worth keeping unless you need the layout for a stronger combo.':'Useful now, but reassess once your SSA and permanent hive color are settled.');
    }else if(general){
      score=scarce?3:4;reason='Broadly useful farming or buff support regardless of color. '+(scarce?'Compare its ingredient cost with a smaller combo providing similar value.':'Keep if it does not block stronger combos.');
    }else if(specialist&&other.some(c=>positive.some(s=>new RegExp('\\b'+c+' (pollen|field capacity|boost|bomb)').test(s)))&&!matching){
      score=1;reason='Most of the listed benefit targets a different pollen color rather than your confirmed '+color+' build. Consider freeing these positions for a matching combo; keep valuable bees.';
    }else if(/lob|fetch/.test(t)){
      score=2;reason='Lob and Fetch effects depend on catching airborne tokens and play style. Keep for active play if you collect them reliably; compare other effects for unattended farming.';
    }else if(utility){
      score=type==='Mixed'?4:3;reason='Some useful gathering, combat or quest utility, but not a core combo for this composition. Compare with stronger effects before investing in ingredients.';
    }else {
      score=3;reason='Situational effect; its value depends on your gear, abilities or current quests. Do not spend resources solely to maintain this combo.';
    }
    if(score>=3&&/rare bee pollen|epic bee pollen|legendary bee pollen|basic bee pollen/.test(t)){
      const rarity=/rare bee pollen/.test(t)?['Rad','Rascal','Cool','Bumble','Brave','Hasty','Looker','Stubborn','Bomber']: /epic bee pollen/.test(t)?['Bubble','Bucko','Frosty','Fire','Riley','Rage','Demo','Exhausted','Honey','Commander','Shocked']: /legendary bee pollen/.test(t)?['Baby','Carpenter','Demon','Diamond','Lion','Music','Ninja','Shy']:['Basic'];
      const share=rarity.reduce((s,n)=>s+(a.counts[n]||0),0)/a.n;
      if(share<.2){score=2;reason='The pollen bonus applies to a rarity that makes up only '+Math.round(share*100)+'% of your hive, so its impact is limited. Keep until a better layout is available.';}
    }
    // Gear, activity and quest needs are not visible in the screenshot.
    if(score>=3&&!favored&&/tidal wave|gummyball|petal shuriken|duped ability|dark flame/.test(t)){
      score=Math.min(score,3);reason+=' This effect requires the relevant collector or ability; verify you can trigger it before prioritizing the combo.';
    }
    if(score>=3&&!favored&&/\+5% mythic bee pollen/.test(t)&&a.bcore+a.rcore+a.wcore+(a.counts.Fuzzy||0)<a.n*.3){
      score=2;reason='Only a small share of this hive is mythic, so the mythic-only pollen bonus is not a major upgrade yet.';
    }
    if(score>=3&&!favored&&mature&&/attack|damage|loot luck|stinger/.test(t)&&!general&&!matching&&!/pollen|capacity|convert|crit power/.test(t)){
      score=2;reason='Mainly combat or loot utility. Useful when targeting mobs or materials, but not a primary honey-farming combo for a mature specialist hive.';
    }
    if(score===3&&early&&!trade&&/bee attack|rare bee attack|damage to sprouts|loot luck/.test(t)){
      score=4;reason='Combat and material drops are useful for early quests and upgrades. Keep while progressing, then reassess for dedicated honey farming.';
    }
    return {rating:['Change immediately','Bad','Keep for now','Alright','Good','Great'][score],reason,score};
  }
  function comboRatings(board,result,comboMap,context={},bonusMap={}) {
    const a=analyze(board);
    return (result.groups||[]).map((g,i)=>{
      const combo=comboMap[g.id],effect=bonusMap[g.id]||'';
      return {id:'rate-'+g.id+'-'+i,name:combo?.name||g.id,effect,slots:g.cells||[],...rateCombo(a,combo,effect,context)};
    }).sort((x,y)=>x.score-y.score);
  }
  function comboOpportunities(board,result,comboMap,context={},bonusMap={},solveBoard) {
    if(typeof solveBoard!=='function')return [];
    const a=analyze(board), active=result.groups||[];
    const planned=new Set((result.history||[]).flatMap(g=>[...(g.cells||[]),...(g.swaps||[]).flat()]));
    const activeIds=new Set(active.map(g=>g.id));
    const ratings=new Map(active.map(g=>[g.id,rateCombo(a,comboMap[g.id],bonusMap[g.id],context)]));
    const options=[];
    const inspect=(released)=>{
      const found=solveBoard(released?[released.id]:[]);
      for(const plan of found.ready||[]){
        if(activeIds.has(plan.id)||!comboMap[plan.id])continue;
        const rating=rateCombo(a,comboMap[plan.id],bonusMap[plan.id],context);
        const oldRating=released?ratings.get(released.id):null;
        if(rating.score<4||oldRating&&rating.score<=oldRating.score)continue;
        const swaps=(plan.swaps||[]).map(pair=>pair.slice());
        const affected=[...new Set([...(plan.cells||[]),...swaps.flat()])];
        if(affected.some(p=>planned.has(p)||active.some(g=>g!==released&&g.cells.includes(p))))continue;
        // Track the original bee at each destination through the actual swap sequence.
        const origins=board.map((_,p)=>p);
        for(const [x,y] of swaps) [origins[x],origins[y]]=[origins[y],origins[x]];
        const ingredients=(plan.cells||[]).map(p=>({p:origins[p],dest:p,name:board[origins[p]]?.name}));
        if(ingredients.some(b=>!b.name))continue;
        const reused=released?ingredients.filter(b=>released.cells.includes(b.p)):[];
        // Releasing a combo just to use its empty positions is not a bee upgrade.
        if(released&&!reused.length)continue;
        if(released&&!released.cells.some(p=>board[origins[p]]?.name!==board[p]?.name)){
          // If the new layout shares an ingredient that stays in place, the solver's
          // swaps may leave the old pattern intact. Explicitly break a spare old cell.
          const target=new Set(plan.cells||[]);
          const spare=released.cells.find(p=>!target.has(p)&&!planned.has(p));
          const dest=spare===undefined?undefined:board.findIndex((b,p)=>b&&!b.uncertain&&!b.locked&&!target.has(p)&&!planned.has(p)&&!active.some(g=>g.cells.includes(p))&&board[origins[p]]?.name!==board[origins[spare]]?.name);
          if(spare===undefined||dest===undefined||dest<0)continue;
          swaps.push([spare,dest]); affected.push(spare,dest);
          [origins[spare],origins[dest]]=[origins[dest],origins[spare]];
        }
        options.push({id:plan.id,name:comboMap[plan.id].name,effect:bonusMap[plan.id],...rating,affected:[...new Set(affected)],ingredients,swaps,release:released?{id:released.id,name:comboMap[released.id]?.name||released.id,rating:oldRating.rating,effect:bonusMap[released.id],reused}:null});
      }
    };
    inspect(null);
    for(const g of active)if(ratings.get(g.id).score<=3)inspect(g);
    const best=new Map();
    for(const o of options.sort((x,y)=>y.score-x.score||Number(!!x.release)-Number(!!y.release)||x.swaps.length-y.swaps.length))if(!best.has(o.id))best.set(o.id,o);
    const all=[...best.values()];
    return [...all.filter(o=>!o.release).slice(0,4),...all.filter(o=>o.release).slice(0,4)];
  }
  function urgency(priority){
    return priority<=2?{key:'priority',label:'Priority'}:priority<=4?{key:'asap',label:'Do ASAP / when available'}:priority<=6?{key:'soon',label:'Do soon'}:{key:'side',label:'Do on the side'};
  }
  function targetsFor(a,context) {
    const early=a.n<30||a.median!==null&&a.median<9, specialist=context.ssa==='yes'&&a.type!=='Mixed';
    if(!specialist)return {
      Music:[early?2:3,4,'Melody and Focus uptime'],Carpenter:[a.n<20?1:early?2:3,4,'pollen and honey marks'],
      Baby:[early?1:2,3,'Baby Love pollen and loot luck'],Commander:[1,2,'Focus and Buzz Bomb support'],
      Bucko:[1,2,'blue boost and quest coverage'],Riley:[1,2,'red boost and quest coverage'],
      Shy:[1,early?3:2,'red boost and red bombs'],Frosty:[1,3,'blue boost and blue bombs'],
      Diamond:[1,early?3:2,'blue support and conversion'],Bubble:[0,3,'blue bomb and bubble support'],
      Rage:[1,2,'combat Rage tokens']
    };
    const scale=n=>Math.max(1,Math.round(n*a.n/50));
    if(a.type==='Blue'){
      const transition=a.bcore<a.n*.35;
      return {Music:[2,4,'Melody and Focus uptime'],Buoyant:[scale(15),scale(18),'balloon capacity and conversion'],Tadpole:[scale(7),scale(10),'frogs and bubbles for Pop Star'],
        Bubble:[transition?2:1,transition?Math.max(4,scale(10)):2,'bubble generation'],Frosty:[1,transition?Math.max(4,scale(8)):2,'blue boost / temporary Pop Star support'],
        Bucko:[1,2,'blue boost and gifted capacity'],Ninja:[1,2,'blue bombs and Haste'],Diamond:[1,13,'conversion (tune to balloon blessing)'],Baby:[0,2,'Baby Love if gifted Tadpoles do not supply it'],Carpenter:[0,2,'mark support']};
    }
    if(a.type==='Red')return {Precise:[scale(10),scale(13),'Super-Crit and precise marks'],Spicy:[scale(10),scale(13),'flames and Inferno'],Vector:[scale(8),scale(12),'Triangulate and marks'],Carpenter:[1,3,'mark uptime'],Music:[1,3,'Melody and Focus'],Riley:[1,2,'red boost'],Baby:[1,3,'Baby Love'],Tadpole:[0,2,'gifted Baby Love support']};
    return {Vector:[scale(17),scale(20),'Triangulate and mark synergy'],Precise:[scale(6),scale(9),'precise marks and Super-Crit'],Baby:[scale(3),scale(5),'Baby Love uptime'],Carpenter:[1,3,'marks'],Music:[1,3,'Melody and Focus']};
  }
  function recommendations(board,result,comboMap,context={},bonusMap={},options=[]) {
    const a=analyze(board), list=[], c=n=>a.counts[n]||0;
    const add=(id,title,reason,priority,slots=[],kind='Progression',source='progression',extra={})=>list.push({id,title,reason,priority,slots,kind,source,...extra});
    if(!a.n)return list;
    const protectedSlots=new Set(a.slots.filter(b=>b.gifted||b.giftedUncertain||b.locked||b.mutation||b.beequip||events.has(b.name)||mythics.has(b.name)||b.name==='Basic').map(b=>b.p));
    for(const g of [...(result.groups||[]),...(result.history||[])]) {
      (g.cells||[]).forEach(p=>protectedSlots.add(p));
      (g.swaps||[]).flat().forEach(p=>protectedSlots.add(p));
    }
    // Combo advice is separate from the accept/skip queue. Reserve all displayed
    // opportunities' source and destination slots so bee rerolls cannot conflict.
    for(const option of options) for(const p of option.affected) protectedSlots.add(p);
    if(!a.reliable)add('levels','Verify missing bee levels','Confirm unknown levels in the level review before relying on stage or feeding recommendations.',0,a.slots.filter(b=>(!Number.isInteger(b.level)||b.levelUncertain)).map(b=>b.p),'Check first');
    if(context.ssa!=='yes')add('ssa','Check Supreme Star Amulet progress',a.type==='Mixed'?'Keep multi-color quest coverage until SSA and most Spirit Bear quests are complete. Work toward 40 discovered gifted types for SSA. Blue is typically the cheaper first specialization.':'Do not invest heavily in a permanent color until you have an appropriate SSA passive and have completed most Spirit Bear quests.',1,[],'Milestone','meta');
    const goals=targetsFor(a,context), specialist=a.type!=='Mixed'&&context.ssa==='yes';
    const needs=Object.entries(goals).filter(([n,[min]])=>c(n)<min).map(([n,[min,max,why]])=>({n,min,max,why,missing:min-c(n)}));
    const ordinary=needs.filter(x=>!mythics.has(x.n)&&!events.has(x.n));
    const mythicNeeds=needs.filter(x=>mythics.has(x.n));
    const knownNames=Object.keys(a.counts);
    const simulated={...a.counts};
    const safeReplacements=a.n>=20&&(a.type==='Mixed'||specialist);
    const replacements={};
    if(safeReplacements){
      // Never recommend spending jelly on active or planned combo ingredients, unique
      // bee types, rare investments or valuable traits. Assign each deficit once.
      for(const target of ordinary){
        for(let i=0;i<target.missing;i++){
          const candidates=a.slots.filter(b=>{
            const max=goals[b.name]?.[1]??(specialist?1:a.n<30?3:2);
            return !protectedSlots.has(b.p)&&b.name!==target.n&&(simulated[b.name]||0)>max;
          }).sort((x,y)=>{
            const excess=b=>(simulated[b.name]||0)-(goals[b.name]?.[1]??(specialist?1:a.n<30?3:2));
            return excess(y)-excess(x)||(x.level??99)-(y.level??99)||x.p-y.p;
          });
          const b=candidates[0];if(!b)break;
          protectedSlots.add(b.p);simulated[b.name]--;simulated[target.n]=(simulated[target.n]||0)+1;
          (replacements[b.name]??=[]).push({p:b.p,to:target.n,why:target.why});
        }
      }
    }
    for(const [name,changes] of Object.entries(replacements)){
      const max=goals[name]?.[1]??(specialist?1:a.n<30?3:2);
      add('swap-'+name,'Reduce '+name+' Bees ('+c(name)+' → '+simulated[name]+')',
        'Replace only these unprotected surplus bees. Keep the remaining copies for coverage, gifted bonuses and combos.',4,changes.map(x=>x.p),'Optional replacement','meta',{changes,bee:name,before:c(name),after:simulated[name],min:goals[name]?.[0]??null,max});
    }
    if(needs.length){
      const remaining=needs; // Display deficits after the actual accepted swaps, not hypothetical ones.
      if(remaining.length)add('bee-needs','Fill missing core and support bees',
        'Use new slots or safe surplus duplicates for the remaining gaps. Targets are flexible, especially if gifted bonuses or beequips supply the same ability.'+(mythicNeeds.length?' Only chase mythics when affordable.':''),5,[],'Bottleneck','meta',{needs:remaining});
    }
    const remainingSurplus=knownNames.filter(n=>!events.has(n)&&!mythics.has(n)&&n!=='Basic'&&(c(n)||0)>(goals[n]?.[1]??(specialist?1:a.n<30?3:2)));
    if(safeReplacements&&remainingSurplus.length){
      const surplus=remainingSurplus.map(n=>({n,count:simulated[n],max:goals[n]?.[1]??(specialist?1:a.n<30?3:2)}));
      add('surplus','Review remaining duplicate bees','Keep these for now. No further safe, needed ordinary replacements were identified. Recheck after any combo changes.',7,[],'Tune later','meta',{surplus});
    }
    if(!c('Tabby'))add('tabby','Get Tabby Bee and build Tabby Love','Save 500 tickets for Tabby if you have not already unlocked it. Use a new slot or a safe ordinary duplicate and collect Tabby Love early for long-term gains.',3,[],'Milestone','meta');
    if(a.n<50)add('slots','Buy your next hive slot ('+(a.n+1)+')','Balance the purchase against your next major gear upgrade. Choose one bee that is still needed.',6,[],'Progression','progression',{nextSlot:a.n+1,needs});
    if(a.reliable&&a.median>=5){
      const lasting=a.slots.filter(b=>!Object.values(replacements).flat().some(x=>x.p===b.p)&&(events.has(b.name)||mythics.has(b.name)||protectedSlots.has(b.p)||goals[b.name]?.[0]>0));
      const low=lasting.filter(b=>Number.isInteger(b.level)&&b.level<=a.median-2);
      if(low.length)add('lagging','Bring lasting bees to level '+Math.floor(a.median),'Feed these permanent bees before temporary filler. Save honey for composition and gear first.',6,low.map(b=>b.p),'Bottleneck','progression',{levelGoal:Math.floor(a.median)});
      else if(!needs.length&&a.median<20&&lasting.length){
        const goal=Math.floor(a.median)+1;
        add('level-next','Next level target: '+goal,'Once core composition and your current gear milestone are complete, bring permanent bees to level '+goal+'. Start with the lowest-level lasting bees; prioritize Vicious if you are missing hits against a higher-level enemy.',8,lasting.filter(b=>Number.isInteger(b.level)&&b.level<goal).map(b=>b.p),'Progression','progression',{levelGoal:goal});
      }
    }
    if(a.type==='Blue'&&specialist)add('blue-conversion','Tune Diamond Bees to balloon conversion','You have '+c('Diamond')+' Diamond Bees. Keep them if they help clear balloons; if conversion is quick but field filling is slow, prioritize Buoyant/Tadpole deficits instead. Never remove a needed Diamond combo ingredient.',8,[],'Tune later','meta');
    if((a.type==='Red'||a.type==='White')&&!specialist)add('specialist','Confirm specialist setup','Before committing to '+a.type.toLowerCase()+', verify your SSA passive, endgame collector, boosting resources and quest completion. Until then, retain flexible support and gifted diversity.',2,[],'Check first','meta');
    return list.sort((x,y)=>x.priority-y.priority);
  }
  return {analyze,recommendations,comboRatings,comboOpportunities,urgency,rateCombo,targetsFor,sources,colorOf,address};
})();
if(typeof module!=='undefined')module.exports=HiveAdvisor;

