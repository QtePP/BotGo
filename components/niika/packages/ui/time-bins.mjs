/** Millisecond bins on a 24-hour clock. Source rows and order remain untouched. */
export const DAY = 86400000;

export function clock(ms, full = true) {
  const t = (ms % DAY + DAY) % DAY;
  const pad = (n, w = 2) => String(n).padStart(w,'0');
  return [Math.floor(t/3600000), Math.floor(t/60000)%60, Math.floor(t/1000)%60].map(v => pad(v)).join(':') +
    (full ? '.' + pad(t%1000,3) : '');
}

function timestamp(t) {
  return Number(t.slice(0,2))*3600000 + Number(t.slice(3,5))*60000 +
    Number(t.slice(6,8))*1000 + (Number(t.slice(9,12).padEnd(3,'0')) || 0);
}

/** Locate the longest empty clock gap and unwrap midnight there for short recordings. */
export function makeScale(records) {
  const times=records.filter(r=>r.parsed).map(r=>timestamp(r.time)).sort((a,b)=>a-b);
  if(!times.length) return null;
  let origin=times[0], gap=origin+DAY-times.at(-1);
  for(let i=1;i<times.length;i++){
    const distance=times[i]-times[i-1];
    if(distance>gap){origin=times[i];gap=distance}
  }
  const span=DAY-gap+1;
  if(span>DAY/2){origin=0}
  const end=origin===0?times.at(-1):origin+span-1;
  const units=[1,2,5,10,20,50,100,200,250,500,1000,2000,5000,10000,15000,30000,60000,120000,300000,600000,900000,1200000,1800000,3600000];
  const step=units.find(x=>Math.floor(end/x)-Math.floor(origin/x)<72);
  const first=Math.floor(origin/step)*step;
  const count=Math.floor((end-first)/step)+1;
  const bins=Array.from({length:count},(_,i)=>({
    from:first+i*step, to:first+(i+1)*step-1, size:0
  }));
  function indexOf(row){
    if(!row?.parsed)return -1;
    const x=timestamp(row.time);
    return Math.floor(((x<first?x+DAY:x)-first)/step);
  }
  const byLine=new Map();
  for(const r of records) {
    const idx=indexOf(r);
    if(idx>=0) { bins[idx].size++; byLine.set(r.line,idx); }
  }
  return { first, step, bins, byLine, peak:Math.max(...bins.map(b=>b.size)) };
}

export function countBins(scale, matches) {
  return matches.reduce((summary,row)=>{
    const i=scale.byLine.get(row.line);
    if(i!==undefined) {
      const bin=summary[i];
      if(row.level==='E'||row.level==='F') bin.error++;
      else if(row.level==='W') bin.warn++;
      else bin.normal++;
    }
    return summary;
  },scale.bins.map(b=>({...b,normal:0,warn:0,error:0})));
}
