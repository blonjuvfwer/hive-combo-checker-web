// Gifted trim is neon yellow, while ordinary gold and combo outlines are usually
// warmer or desaturated. Examine six independent rim sides; a combo may obscure
// some sides, but it cannot turn a missing observation into a negative result.
const GiftedReader = (() => {
  const vertices=[[.69,0],[.345,.5],[-.345,.5],[-.69,0],[-.345,-.5],[.345,-.5]];
  const neon=([r,g,b])=>r>=193&&g>=198&&g>=r*.94&&b<=Math.min(103,g*.36)&&g-b>=110;
  const strong=([r,g,b])=>r>=227&&g>=230&&g>=r*.95&&b<80;
  function inspect(frame,p,cx,cy,epic=false,locked=false){
    const at=(x,y)=>{
      const ix=Math.max(0,Math.min(frame.width-1,Math.round(cx+x*p)));
      const iy=Math.max(0,Math.min(frame.height-1,Math.round(cy+y*p)));
      const i=4*(iy*frame.width+ix);return [frame.data[i],frame.data[i+1],frame.data[i+2]];
    };
    const sides=[];
    for(let side=0;side<6;side++){
      const [x,y]=vertices[side],[u,v]=vertices[(side+1)%6];
      let inner=0, outer=0, soft=0, blocked=0;
      for(let j=2;j<=10;j++){
        const a=x+(u-x)*j/12,b=y+(v-y)*j/12;
        const colors=Array.from({length:29},(_,k)=>at(a*(.36+.025*k),b*(.36+.025*k)));
        const base=colors.slice(0,6).filter(neon).length>=3;
        let longest=0,run=0,peak=0,outerCount=0,strongCount=0,obscured=false;
        for(let k=0;k<colors.length;k++){
          const r=.36+.025*k;
          if(r>=.50&&r<=.865&&neon(colors[k])){
            run++;longest=Math.max(longest,run);
            if(strong(colors[k]))peak++;
          }else run=0;
          if(r>=.775&&r<=.965&&neon(colors[k])){outerCount++;if(strong(colors[k]))strongCount++;}
          // The outline has a bright colored center bordered by two darker strokes.
          if(r>=.64&&r<=.91&&k>1&&k+2<colors.length){
            const light=Math.max(...colors[k]),lo=Math.max(...colors[k-2]),hi=Math.max(...colors[k+2]);
            if(light>=155&&light-lo>50&&light-hi>50&&!strong(colors[k]))obscured=true;
          }
        }
        if(!base&&longest>=2&&peak>=1)inner++;
        if(outerCount>=3&&strongCount>=2)outer++;
        if(!base&&longest>=2||outerCount>=2)soft++;
        if(obscured)blocked++;
      }
      sides.push({inner,outer,soft,blocked});
    }
    const near=sides.filter(s=>s.inner>=4).length;
    const strongOuter=sides.filter(s=>s.outer>=4).length;
    const partial=sides.filter(s=>s.inner>=2||s.outer>=3).length;
    const strongInner=sides.filter(s=>s.inner>=6).length;
    const innerTotal=sides.reduce((n,s)=>n+s.inner,0);
    const outerTotal=sides.reduce((n,s)=>n+s.outer,0);
    const blocked=sides.filter(s=>s.blocked>=4).length;
    // Epic faces themselves are yellow. Require the outer glow on several sides,
    // rather than counting the ordinary bright face as a gifted border.
    const gifted=epic
      ? strongOuter>=3 || (strongOuter>=2&&outerTotal>=15) || (!locked&&near>=2&&innerTotal>=12)
      : near>=2 || (strongInner>=1&&partial>=2&&innerTotal>=9) ||
        (strongOuter>=2&&near>=1) ||
        (locked&&strongInner>=1&&innerTotal>=8);
    // A single convincing visible side is useful as a suggested gifted state,
    // but it still needs checking when the overlay hides the other sides.
    const obscuredGifted=!epic&&locked&&!gifted&&near>=1&&innerTotal>=6&&sides.some(s=>s.inner>=5);
    const uncertain=!gifted && (
      near>=1 || (epic ? strongOuter>=1&&outerTotal>=5 : partial>=2) ||
      (locked && (blocked>=4 || partial>=1)) || p<35
    );
    return {gifted:gifted||obscuredGifted,uncertain,near,strongOuter,strongInner,innerTotal,outerTotal,partial,blocked,sides};
  }
  return {inspect};
})();
if(typeof module!=="undefined")module.exports=GiftedReader;
