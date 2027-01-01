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
  function recommendations(board,result,comboMap,context={}) {
    const a=analyze(board), list=[], c=n=>a.counts[n]||0;
    const add=(id,title,reason,priority,slots=[],kind='Progression',source='progression')=>list.push({id,title,reason,priority,slots,kind,source});
    if(!a.n)return list;
    const protectedSlots=new Set(a.slots.filter(b=>b.gifted||b.locked||b.mutation||b.beequip||events.has(b.name)||mythics.has(b.name)||b.name==='Basic').map(b=>b.p));
    for(const g of [...(result.groups||[]),...(result.history||[])]) {
      (g.cells||[]).forEach(p=>protectedSlots.add(p));
      (g.swaps||[]).flat().forEach(p=>protectedSlots.add(p));
    }
    // Preserve ingredients for the highest-ranked feasible combo, even before it is planned.
    const priorityCombos=preferred[a.type];
    const groupNames=(result.groups||[]).map(g=>comboMap[g.id]?.name);
    let plannedNames=(result.history||[]).map(g=>comboMap[g.id]?.name);
    let candidate=null;
    if(!(result.history||[]).length){
      for(const name of priorityCombos){
        if(groupNames.includes(name)||plannedNames.includes(name))continue;
        candidate=(result.ready||[]).find(g=>comboMap[g.id]?.name===name);
        if(candidate){candidate.cells.forEach(p=>protectedSlots.add(p));candidate.swaps.flat().forEach(p=>protectedSlots.add(p));break;}
      }
    }
    if(!a.reliable)add('levels','Verify missing bee levels','Stage and upgrade order are less reliable until more levels are known.',0,a.slots.filter(b=>!Number.isInteger(b.level)).map(b=>b.p),'Check first');
    if(a.type==='Mixed'||context.ssa!=='yes'){
      if(context.ssa!=='yes')add('ssa','Check Supreme Star Amulet progress',a.type==='Mixed'?'Keep a flexible hive for multi-color quests until SSA and most Spirit Bear quests are complete. Blue is typically the cheaper first specialization.':'Do not commit more resources to a specialized build until you have an appropriate SSA passive and have finished most Spirit Bear quests.',1,[],'Milestone','meta');
    }
    if(a.n<50)add('slots','Work toward more hive slots','You have '+a.n+' bees. Additional slots allow useful support bees and combo ingredients to coexist. Buy slots as affordable; do not sacrifice essential gear or quest progress.',a.n<35?2:5);
    if(a.reliable&&a.levels.length&&a.median>=5){
      const low=a.slots.filter(b=>Number.isInteger(b.level)&&b.level<=a.median-2);
      if(low.length)add('lagging','Catch up underleveled bees',low.length+' bees are at least two levels below your median. Consider leveling the lasting support, core and combo bees first; skip temporary fillers you intend to replace.',4,low.map(b=>b.p),'Bottleneck');
      else if(a.type==='Mixed'&&a.median<12)add('level-next','Level your hive gradually','Keep bee levels reasonably even for combat and gathering while progressing quests. Avoid expensive leveling of temporary bees.',6,[],'Progression');
      else if(a.type==='Blue'&&context.ssa==='yes'&&a.bcore>=a.n*.35&&a.median<20)add('level-blue','Plan the next hive level','Once your mythic core and gifted support are established, invest in levels. Compare your gains with improving your Pop Star SSA and filling capacity needs first.',6,[],'Progression');
    }
    if(candidate){
      const name=comboMap[candidate.id].name;
      add('combo-'+candidate.id,'Consider '+name,'The existing combo checker found a layout using your current bees. Open it to inspect the effect and swaps; do not disrupt other groups. These suggestions reflect the new combo update and are still evolving.',3,[...new Set([...candidate.cells,...candidate.swaps.flat()])],'Combo opportunity','combos');
    }
    if(groupNames.length)add('keep-combos','Preserve active combos','Your hive has '+groupNames.length+' recognized complete combo'+(groupNames.length===1?'':'s')+'. Their bees are excluded from replacement recommendations. Check outlines in game because screenshot inference may miss a combo.',2,[...new Set((result.groups||[]).flatMap(g=>g.cells))],'Keep','mechanics');
    if(a.type==='Mixed'){
      if(c('Tabby')===0)add('tabby','Prioritize Tabby Bee','Tabby is a strong long-term event bee; start building Tabby Love if available. Use tickets or an empty slot rather than replacing a protected bee.',5,[],'Progression','meta');
      if(c('Music')<2&&a.n>=20)add('music','Improve Melody coverage','You have '+c('Music')+' Music Bees. Mixed hives commonly use several for Melody and other utility. Add one if you have room or choose an unprotected filler.',5,[],'Bottleneck','meta');
      if(c('Carpenter')<2&&a.n>=25)add('carpenter','Improve mark coverage','Carpenter Bees provide useful marks in mixed hives. Consider another if marks are sparse; exact counts depend on your other sources.',6,[],'Bottleneck','meta');
    }
    if(a.type==='Blue'){
      if(context.ssa==='yes'&&a.bcore<a.n*.35)add('blue-core','Build the blue mythic core','You have '+c('Buoyant')+' Buoyant and '+c('Tadpole')+' Tadpole Bees. After obtaining Pop Star, grow this core as honey permits; Bubble and Frosty can be temporary or combo support.',5,[],'Bottleneck','meta');
      if(c('Music')<2)add('blue-music','Check Melody uptime','You have '+c('Music')+' Music Bees. Blue builds often use multiple Music Bees; combo versions may use more. Check beequips before adding any.',5,[],'Bottleneck','meta');
      if(context.ssa==='yes')add('blue-conversion','Check balloon conversion before changing Diamonds','Diamond counts depend on balloon blessing, fill rate, beequips and alt support. Do not remove Diamond Bees purely because they are legendary.',8,[],'Tune later','meta');
    }
    if(a.type==='Red'||a.type==='White'){
      add('specialist','Verify specialist gear and support',a.type==='Red'?'Red relies heavily on active play, an appropriate SSA, strong Precise/Spicy/Vector synergy and endgame gear. Do not copy a fixed ratio without checking drives and boosting resources.':'White is resource-intensive and typically uses Vector, Precise and Baby support plus suitable gear, SSA and boosting resources. Avoid switching solely based on level.',4,[],'Check first','meta');
    }
    // Only offer specific swaps for clearly redundant, ordinary copies, and never for
    // reserved/gifted/mutated/event/mythic/basic bees or active/planned/selected combos.
    if(a.n>=25&&(a.type==='Mixed'||a.type==='Blue'&&context.ssa==='yes')){
      const targets=a.type==='Mixed'?['Music','Carpenter']:['Music'];
      let simulated={...a.counts};
      for(const target of targets){
        if((simulated[target]||0)>=2)continue;
        const candidates=a.slots.filter(b=>!protectedSlots.has(b.p)&&['Demon','Lion','Brave','Rascal','Rad','Bomber','Demo'].includes(b.name)&&(simulated[b.name]||0)>=3)
          .sort((x,y)=>(x.level??99)-(y.level??99)||x.p-y.p);
        const b=candidates[0];
        if(!b)continue;
        protectedSlots.add(b.p);simulated[b.name]--;simulated[target]=(simulated[target]||0)+1;
        add('swap-'+b.p,'Consider replacing '+address(b.p)+' ('+b.name+') with '+target,
          'This is an ordinary duplicate of '+b.name+' outside recognized/reserved combos. '+target+' may improve '+(target==='Music'?'Melody uptime':'mark coverage')+'. Keep the bee if it serves your quests, equipment or an unrecognized combo; reroll only if affordable.',7,[b.p],'Optional replacement','meta');
      }
    }
    if(a.slots.some(b=>b.gifted))add('gifted','Keep unique gifted bonuses','Do not reroll gifted bees just because a generic build omits them. Check the unique hive bonus, combo requirements and any star-amulet progress first.',9,[],'Keep','meta');
    return list.sort((x,y)=>x.priority-y.priority);
  }
  return {analyze,recommendations,sources,colorOf,address};
})();
if(typeof module!=='undefined')module.exports=HiveAdvisor;
