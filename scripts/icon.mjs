/** Render the BotGo B at eight native Windows icon sizes, without a font dependency. */
import { readFileSync, writeFileSync } from 'node:fs';
const sizes=[16,24,32,48,64,96,128,256];
const header=Buffer.alloc(6+16*sizes.length),data=[header];
header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4);
let offset=header.length;
function paint(x,y){
  const dx=Math.max(9-x,0,x-23),dy=Math.max(9-y,0,y-23);
  if(dx*dx+dy*dy>81)return null;
  const bowl=(left,right,mid,r)=>x>=left && Math.hypot(Math.max(0,x-right),y-mid)<=r;
  const upper=bowl(8,17.25,11.2,5.7), lower=bowl(8,18,20.15,6.35);
  if((upper||lower)&&!bowl(12.25,17,11.3,2.10)&&!bowl(12.25,17.75,20.25,2.55)){
    return x>12.25&&y>=21.75 ? [118,221,204] : [255,255,255];
  }
  return [24,80,128];
}
sizes.forEach((s,i)=>{
  const stride=Math.ceil(s/32)*4, mask=40+s*s*4, b=Buffer.alloc(mask+stride*s);
  b.writeUInt32LE(40);b.writeUInt32LE(s,4);b.writeUInt32LE(2*s,8);b.writeUInt16LE(1,12);b.writeUInt16LE(32,14);b.writeUInt32LE(b.length-40,20);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const c=[0,0,0];let n=0;
    for(let j=0;j<4;j++)for(let k=0;k<4;k++){
      const p=paint(32*(x+(k+.5)/4)/s,32*(y+(j+.5)/4)/s);
      if(p){n++;for(let h=0;h<3;h++)c[h]+=p[h]}
    }
    const at=40+((s-1-y)*s+x)*4;
    if(n){for(let h=0;h<3;h++)b[at+h]=Math.round(c[2-h]/n);b[at+3]=Math.round(n*255/16)}
    else b[mask+(s-1-y)*stride+Math.floor(x/8)]|=128>>(x%8);
  }
  const f=6+i*16;
  header[f]=header[f+1]=s&255;
  header.writeUInt16LE(1,f+4);header.writeUInt16LE(32,f+6);header.writeUInt32LE(b.length,f+8);header.writeUInt32LE(offset,f+12);
  data.push(b);offset+=b.length;
});
const file=new URL('../shell/PaymentGo.ico',import.meta.url), icon=Buffer.concat(data);
if(process.argv.length===2) writeFileSync(file,icon);
else if(process.argv.length===3&&process.argv[2]==='--check'){
  if(!icon.equals(readFileSync(file))) throw Error('BotGo icon differs from its source');
}else throw Error('Usage: node scripts/icon.mjs [--check]');
