/** Generate 32-bit DIB icon sizes from the same geometric P mark as the title bar. */
import { writeFileSync } from 'node:fs';
const sizes=[16,24,32,48,64,96,128,256];
const header=Buffer.alloc(6+16*sizes.length),data=[header];
header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4);
let offset=header.length;
function paint(x,y){
  const dx=Math.max(9-x,0,x-23),dy=Math.max(9-y,0,y-23);
  if(dx*dx+dy*dy>81)return null;
  const right=Math.hypot(x-18,y-12.5);
  if((x>=8&&x<12.5&&y>=6&&y<26)||(x>=12.5&&x<18&&((y>=6&&y<10.5)||(y>=14.5&&y<19)))||(x>=18&&right<=6.5&&right>=2))return [255,255,255];
  if(x>=15&&x<22&&y>=21&&y<25&&x+y>=38)return [118,221,204];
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
writeFileSync(new URL('../shell/PaymentGo.ico',import.meta.url),Buffer.concat(data));
