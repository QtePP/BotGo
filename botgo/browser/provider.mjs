import {chromium} from 'playwright-core'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {problem} from '../store.mjs'
const fixture=readFileSync(new URL('./form.html',import.meta.url),'utf8')
const documentURL='http://botgo.test/proof'
export const viewport=Object.freeze({width:800,height:530})
const keys=new Set(['Backspace','Delete','Enter','ArrowLeft','ArrowRight','Home','End'])
function executable(){
  const locations=process.platform==='darwin'
   ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
   : process.platform==='win32'
    ? [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)
       .flatMap(p=>[join(p,'Microsoft','Edge','Application','msedge.exe'),join(p,'Google','Chrome','Application','chrome.exe')])
    : ['/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome']
  // In CI the package may supply a signed, isolated Playwright headless-shell.
  if(process.env.PLAYWRIGHT_BROWSERS_PATH)return undefined
  return locations.find(existsSync)
}
export function browserPool({root}){
  let instance,closed=false
  const pages=new Set()
  async function getBrowser(){
    if(closed)throw problem('浏览器已停止')
    if(!instance){
      const env={HOME:root,USERPROFILE:root,LANG:'zh_CN.UTF-8',TMPDIR:tmpdir(),PATH:process.env.PATH}
      for(const k of ['TEMP','TMP','SystemRoot','WINDIR','PLAYWRIGHT_BROWSERS_PATH'])if(process.env[k])env[k]=process.env[k]
      instance=chromium.launch({executablePath:executable(),headless:true,chromiumSandbox:true,timeout:18000,env,
        args:['--disable-background-networking','--disable-sync','--disable-component-update','--disable-default-apps','--no-first-run','--no-default-browser-check']})
        .then(b=>{b.once('disconnected',()=>{instance=null});return b})
        .catch(()=>{instance=null;throw problem('隔离浏览器无法启动，请检查本机是否有可用的 Chrome 或 Edge',503)})
    }
    return instance
  }
  return {
    async create({onLost}){
      const browser=await getBrowser()
      if(closed)throw problem('浏览器已停止')
      const context=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',
        acceptDownloads:false,serviceWorkers:'block',permissions:[],ignoreHTTPSErrors:false})
      const page=await context.newPage()
      page.setDefaultTimeout(4000)
      let active=true,halted=false,loaded=false,marker
      const lost=()=>{
        if(halted||!active)return
        halted=true
        onLost()
      }
      await context.route('**/*',route=>{
        if(!loaded&&route.request().url()===documentURL&&route.request().isNavigationRequest()){
          loaded=true
          return route.fulfill({status:200,contentType:'text/html;charset=utf-8',body:fixture})
        }
        return route.abort()
      })
      page.on('close',lost);page.on('crash',lost)
      page.on('framenavigated',frame=>{if(marker&&frame===page.mainFrame())lost()})
      page.on('popup',p=>{lost();void p.close().catch(()=>{})})
      const close=async()=>{if(!active)return;active=false;pages.delete(close);await context.close().catch(()=>{})}
      pages.add(close)
      try{
        await page.goto(documentURL,{waitUntil:'domcontentloaded'})
        marker=await page.evaluate(()=>window.botgoFixture.marker)
        if(!/^[0-9a-f]{24}$/.test(marker))throw Error()
      }catch{await close();throw problem('无法核对合成页面标记',503)}
      const note=page.locator('#note')
      async function verify(){
        const same=active&&!halted&&!page.isClosed()&&page.url()===documentURL&&await page.evaluate(id=>{
          return window.botgoFixture?.marker===id&&!document.querySelector('input,iframe,[data-sensitive],[autocomplete="current-password"]')&&
            document.querySelectorAll('textarea').length===1&&document.getElementById('note')?.tagName==='TEXTAREA'
        },marker).catch(()=>false)
        if(!same){lost();throw problem('原页面已改变，已停止预览与控制')}
      }
      return {pageId:marker,close,
        async draft(){
          await verify()
          const text='合成草稿 · '+marker.slice(0,6).toUpperCase()
          await note.fill(text)
          return text
        },
        async read(){
          await verify()
          return note.inputValue()
        },
        async submit(value){
          await verify()
          return page.evaluate(({marker,value})=>{
            const f=window.botgoFixture
            if(f.marker!==marker||!f.confirm(value)||f.submissions!==1)return null
            return {pageId:f.marker,submissions:f.submissions}
          },{marker,value})
        },
        async capture(){
          await verify()
          const image=await page.screenshot({type:'jpeg',quality:82,animations:'disabled',timeout:3500})
          await verify()
          return image
        },
        async act(command){
          await verify()
          const {type,text,key,x,y}=command||{}
          if(type==='click'&&[x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)){
            await page.mouse.click(Math.min(viewport.width-1,Math.round(x*viewport.width)),Math.min(viewport.height-1,Math.round(y*viewport.height)))
          }else if((type==='fill'||type==='insert')&&typeof text==='string'&&text.length<=120&&!/[\p{Cc}\p{Cf}]/u.test(text)){
            if(type==='fill')await note.fill(text)
            else await page.keyboard.insertText(text)
          }else if(type==='key'&&keys.has(key))await page.keyboard.press(key)
          else if(type==='selectAll')await note.selectText()
          else throw problem('只允许操作合成文本框',400)
          await verify()
        },
      }
    },
    async close(){
      closed=true
      await Promise.allSettled([...pages].map(close=>close()))
      if(instance)await instance.then(b=>b.close()).catch(()=>{})
    }
  }
}
