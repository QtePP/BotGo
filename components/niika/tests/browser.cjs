// Optional acceptance harness. Provide playwright-core and an approved Chromium path in NI_BROWSER.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {resolve, join}=require('node:path');
const {pathToFileURL}=require('node:url');

const html=resolve(__dirname,'../dist/Niika.html');
const target=pathToFileURL(html).href;
const digest=createHash('sha256').update(fs.readFileSync(html)).digest('hex');
const progress=[];
const sw=process.env.NI_SHOTS;
if(sw)fs.mkdirSync(sw,{recursive:true});
function mark(s){progress.push(s);console.log('PASS',s)}
async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.NI_BROWSER||undefined,channel:process.env.NI_CHANNEL||undefined});
  try{
    const context=await browser.newContext({viewport:{width:1330,height:840},offline:true,serviceWorkers:'block',acceptDownloads:false});
    const errors=[];
    await context.route('**/*',route=>{
      if(route.request().url()===target)return route.continue();
      errors.push('Unexpected resource');return route.abort();
    });
    const p=await context.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,115))});
    const field=id=>p.locator('#'+id);
    const level=id=>p.locator('[data-level="'+id+'"]');
    const adv=id=>p.locator('input[name="'+id+'"]');
    const checkCount=async n=>p.waitForFunction(number=>document.getElementById('matches').textContent.split(' / ')[0].replace(/\D/g,'')===String(number),n);
    const shot=async name=>{if(sw)await p.screenshot({path:join(sw,name+'.png')})};
    const file=async (name,data)=>field('file').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(data)});
    await p.goto(target,{waitUntil:'load'});
    await checkCount(455);
    await shot('workbench');
    const run=await p.evaluate(()=>window.niikaSelfTest());
    assert.equal(run.ok,true,run.error);
    mark('embedded smoke and synthetic first view');
    await level('E').click();await checkCount(6);
    await level('W').click();await checkCount(26);
    await level('W').click();await checkCount(6);
    await field('query').fill('img_0482');await checkCount(1);
    assert.equal(await p.locator('.log-row mark').innerText(),'IMG_0482');
    await field('case').click();await checkCount(0);
    await field('recover').click();await checkCount(455);
    mark('severity intersection, search highlight, exact match and empty recovery');
    await field('advanced').click();await adv('exclude').fill(' E ');
    await p.locator('#conditions [type=submit]').click();
    assert.equal((await field('matches').innerText()).split(' / ')[0],'449','literal exclusion lost whitespace');
    await field('reset').click();
    mark('space-delimited literal exclusion');
    await field('advanced').click();
    await adv('pid').fill('8204');await adv('tag').fill('Network');
    await adv('exclude').fill('成功');await adv('start').fill('25:11:12');
    await p.locator('#conditions [type=submit]').click();
    assert.equal(await field('field-error').isVisible(),true);
    await checkCount(455);
    await adv('start').fill('09:41:09');await adv('end').fill('09:41:25');
    await p.locator('#conditions [type=submit]').click();
    const snippet=await p.locator('#rows .log-row').allTextContents();
    assert.ok(snippet.length>0);
    for(const s of snippet){assert.ok(s.includes('Network')&&!s.includes('成功')&&s.includes('8204'))}
    assert.equal(await p.locator('#filters button').count(),5);
    await shot('filtered');
    await field('reset').click();
    mark('advanced fields and invalid time retention');

    const plot=await field('plot').boundingBox();
    const x=i=>plot.x+(i+.5)*plot.width/60;
    const y=plot.y+plot.height*.4;
    await p.mouse.move(x(1),y);await p.mouse.down();await p.mouse.move(x(0),y);await p.mouse.up();
    await checkCount(14);
    await field('reset').click();await p.locator('#plot button').first().click();await checkCount(11);
    await field('reset').click();
    mark('backwards drag and click select the displayed time buckets');

    await p.locator('#rows .log-row').nth(2).click();
    await p.keyboard.press('ArrowDown');
    assert.match(await field('detail-body').innerText(),/第 4 行/);
    await p.keyboard.press('b');await field('bookmarks').click();await checkCount(1);
    await p.locator('#detail-body .star').click();await checkCount(0);await field('recover').click();
    await p.locator('#rows .log-row').nth(6).click();
    await p.locator('.quick button').first().click();
    await checkCount(58);
    assert.ok((await p.locator('#rows .tag').allTextContents()).every(s=>s==='ImageCodec'));
    assert.match(await field('filters').innerText(),/ImageCodec/);
    assert.equal(await p.locator('.context-row').count(),5);
    await field('reset').click();
    mark('keyboard, session marks, one-click tag and original neighbors');

    await field('source').click();await p.locator('[data-sample=night]').click();
    await checkCount(11); await level('?').click();await checkCount(1);
    assert.match(await field('detail-body').innerText(),/syncBatch/);
    await field('reset').click();
    await field('advanced').click();await adv('start').fill('23:59:59');await adv('end').fill('00:00:01');
    await p.locator('#conditions [type=submit]').click();await checkCount(4);
    mark('midnight, duplicate lines and unmatched input');
    await field('paste').click();await field('pasted').fill('特殊字符 <b>原样显示</b>\n12:00:10.011 8 9 I A0001/Input: 原样 []()');
    await field('load-paste').click();await checkCount(2);
    assert.match(await field('rows').innerText(),/<b>原样显示<\/b>/);
    await field('query').fill('[]()');await checkCount(1);
    await field('clear-query').click();
    mark('pasted UTF-8 text, literal search and safe text rendering');

    await file('用 例.log','\uFEFF08-12 10:11:12.333 12 13 I A0123/Alpha: 测试\r\n08-12 10:11:12.345 12 14 D A0123/Beta: 2\r\n');
    await p.getByText('用 例.log',{exact:true}).waitFor();await checkCount(2);
    await file('坏格式.txt',[255,254,0,10]);
    await p.locator('#notice.bad').waitFor();
    assert.match(await field('notice').innerText(),/UTF-8/);
    assert.equal(await field('source-name').innerText(),'用 例.log');
    await file('其他.csv','other');
    await p.waitForFunction(()=>document.getElementById('notice').textContent.includes('请选择'));
    await checkCount(2);
    await file('large.log',Buffer.alloc(16*1024*1024+1,65));
    await p.waitForFunction(()=>document.getElementById('notice').textContent.includes('超过 16'));
    await checkCount(2);
    mark('local file input, BOM, rejected type, byte limit, broken encoding and original retained');
    const t=Date.now();
    await file('large.log','01-01 11:59:59.250 1 2 I A01234/Cache: hit\n'.repeat(99999)+'01-01 12:00:00.030 1 3 W A01234/Cache: final-item');
    await checkCount(100000);
    const loadMs=Date.now()-t;
    assert.ok(await p.locator('.log-row').count()<70);
    await field('table-body').evaluate(el=>{el.scrollTop=el.scrollHeight});
    await p.locator('.log-row[data-index="99999"]').waitFor();
    await p.locator('.log-row[data-index="99999"]').click();
    assert.ok((await field('detail-body').innerText()).includes('final-item'));
    await field('query').fill('final-item');await checkCount(1);
    mark('100000 synthetic lines, bounded visible DOM and last-line navigation');
    await field('source').click();await field('empty-file').click();await checkCount(0);
    assert.equal(await p.locator('#rows .log-row').count(),0);
    await field('source').click();await p.locator('[data-sample=album]').click();await checkCount(455);
    await field('help').click();assert.equal(await field('help-dialog').isVisible(),true);
    await p.keyboard.press('Escape');await field('help-dialog').waitFor({state:'hidden'});
    mark('clear current data, switch source and help');
    for(const [width,height] of [[1440,900],[1160,728],[1000,640],[720,480],[390,844],[320,700]]){
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(requestAnimationFrame));
      const state=await p.evaluate(()=>({
        width:document.body.clientWidth,scroll:document.body.scrollWidth,
        table:document.getElementById('table-body').clientHeight,
        outside:[...document.querySelectorAll('button:not([hidden])')].filter(n=>{
          const x=n.getBoundingClientRect();return x.width>0&&((x.right>innerWidth+1)||x.left< -1);
        }).map(b=>b.id||b.className)
      }));
      assert.ok(state.scroll<=width&&state.table>=96,JSON.stringify(state));assert.deepEqual(state.outside,[]);
    }
    await p.locator('.log-row').first().click();assert.equal(await field('inspector').isVisible(),true);
    await field('close-detail').click();assert.equal(await field('inspector').isVisible(),false);
    await field('advanced').click();await adv('exclude').fill('must-clear');
    await field('source').click();await field('empty-file').click();
    assert.equal(await field('detail-body').textContent(),'');
    assert.equal(await adv('exclude').inputValue(),'');
    await field('source').click();await p.locator('[data-sample=album]').click();
    const narrow=await p.evaluate(()=>window.niikaSelfTest());assert.equal(narrow.ok,true,narrow.error);
    mark('desktop to narrow widths, drawer and shortcuts');
    assert.deepEqual(errors,[]);
    mark('no application errors, external requests or service workers');
    const report={type:'chromium-offline',pageSHA256:digest,passed:true,checks:progress,engine:browser.version(),node:process.versions.node,largeSource:{lines:100000,loadMs}};
    if(process.env.NI_REPORT)fs.writeFileSync(process.env.NI_REPORT,JSON.stringify(report,null,2)+'\n');
    console.log('Total',progress.length,'large sample',loadMs,'ms');
    await context.close();
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1});
