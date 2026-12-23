/** Small original line symbols. All paths are fixed literals, never imported log text. */
const art = {
  shield:'M12 2 20 5v6q0 7-8 11-8-4-8-11V5Z M8 12l3 3 5-6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3.1 3.1 0 1 1 5 2.5q-2 1-2 2.5 M12 17v.25',
  clipboard:'M8 4H6Q4 4 4 6v14q0 2 2 2h12q2 0 2-2V6q0-2-2-2h-2 M8 2h8v5H8z M8 12h8 M8 16h5',
  folder:'M3 17V6q0-2 2-2h5l2 3h7q2 0 2 2v1 M3 19l2.5-8h17L20 19q-.4 1-2 1H5q-2 0-2-1Z',
  file:'M6 2h8l5 5v13q0 2-2 2H6q-2 0-2-2V4q0-2 2-2Z M14 2v6h5M8 12h7M8 16h5',
  down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',close:'M6 6l12 12M18 6 6 18',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  filter:'M3 7h5m4 0h9M3 17h10m4 0h4 M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  bookmark:'M5 4q0-2 2-2h10q2 0 2 2v17l-7-4-7 4Z',
  reset:'M4 11a8 8 0 1 1 2 7M4 5v6h6',
  panel:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM14 4v16',
  clear:'M4 7h16M9 7V3h6v4M6 7l1 14h10l1-14M10 11v6M14 11v6',
  copy:'M9 8h10q2 0 2 2v9q0 2-2 2H9q-2 0-2-2v-9q0-2 2-2ZM3 15V4q0-2 2-2h10',
  pin:'M5 12h14M12 5v14',
};
export function drawIcon(key) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
  for(const [k,v] of Object.entries({width:17,height:17,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(k,v);
  path.setAttribute('d',art[key]);svg.append(path);return svg;
}
