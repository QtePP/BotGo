(() => {
  // paymentgo/ui/hilog-entry.mjs
  window.__ModuleLoader__.load({
    id: "@paymentgo/hilog",
    factory(require2) {
      const React = require2("react"), h = React.createElement;
      function Icon({ size, active }) {
        return h(
          "svg",
          { width: size, height: size, viewBox: "0 0 24 24", stroke: "currentColor", fill: "none", strokeWidth: active ? 2.3 : 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
          h("path", { d: "M3 5h18v15H3z M7 10l3 2-3 2 M13 15h4" })
        );
      }
      function Logs() {
        return h(
          "div",
          { "data-pg-hilog": "", style: { width: "100%", height: "100%", display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 } },
          h("iframe", { name: window.__pgHiLogTest === true ? "pg-hilog-check" : "pg-hilog", title: "Niika 只读 HiLog 工作台", sandbox: "allow-scripts allow-modals allow-forms", referrerPolicy: "no-referrer", srcDoc: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="niika-version" content="0.1.0">
<meta name="hilog-version" content="0.1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-kyY2piKCsjCLpkE8Ai1Ovb77AuYdw7sd89oM4YJTbMk='; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; connect-src 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Niika · HiLog 工作台</title>
<style>*{box-sizing:border-box}
:root{color-scheme:light;--fg:#17293c;--slate:#506478;--sub:#627286;--line:#dce3e7;--faint:#eaf0f2;--bg:#f5f8f9;--accent:#0b6d6f;--soft:#e5f4f2;--warn:#a45c08;--error:#bd453d;--mono:"Cascadia Mono","SFMono-Regular",Consolas,"Liberation Mono",monospace;--shadow:0 12px 30px #24384c19,0 2px 7px #24384c0a;--row:38px}
html,body{margin:0;width:100%;height:100%;background:var(--bg);color:var(--fg);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif}
body{display:flex;flex-direction:column;overflow:hidden;font-variant-numeric:tabular-nums}
[hidden]{display:none!important}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;background:none;border:1px solid transparent;white-space:nowrap;border-radius:7px;line-height:1;min-height:32px;padding:0 10px;font-weight:500;transition:background-color .14s,color .14s}
button:hover{background:#edf2f4}
button:focus-visible,input:focus-visible,textarea:focus-visible,[tabindex]:focus-visible{outline:2px solid #177e98;outline-offset:-2px}
button:disabled{opacity:.42;cursor:default}
button:disabled:hover{background:none}
i[data-icon]{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
svg{display:block}
input,textarea{min-width:0;background:#fff;border-radius:7px;border:1px solid var(--line);padding:8px 10px}
input::placeholder,textarea::placeholder{color:#718092}
h1,h2,h3,p{margin:0}h1{font-size:15px;letter-spacing:.01em;font-weight:570}h2{font-size:14px;font-weight:650}
kbd{font:11px var(--mono);padding:3px 6px;border:1px solid var(--line);color:var(--sub);background:#fafbfc;border-radius:4px;white-space:nowrap}
.stretch{flex:1}
.mast,.brand,.privacy,.toolbar,.source-wrap,.search,.overview-head,#levels,.panel-head,footer,.keyline,.dialog-head,.dialog-actions,.form-actions,#filters,.arrow-nav,.context-title,.caption,.hero,.quick,.detail-title{display:flex;align-items:center}
.mast{height:62px;flex-shrink:0;padding:0 22px;gap:10px;background:#fff;border-bottom:1px solid var(--line)}
.brand{font-size:22px;font-weight:720;letter-spacing:-1px;gap:9px}
.mastline{height:18px;width:1px;background:var(--line);margin:0 7px}
.privacy{gap:6px;color:var(--sub);font-size:12px}
.privacy svg{color:var(--accent)}
.primary,.secondary{height:36px;padding:0 14px;font-size:13px;font-weight:560}
.primary{background:var(--accent);color:white;border-color:var(--accent);box-shadow:0 1px 2px #0b52551a}
.primary:hover{background:#05565a}
.secondary{background:#fff;border-color:#d1dce1;box-shadow:0 1px 2px #233e4805}
.secondary:hover{border-color:#98b2b6;background:#fbfdfd}
.iconbtn,.tiny{min-width:30px;min-height:30px;padding:0;justify-content:center;color:var(--slate)}
.iconbtn{width:32px;height:32px;margin-right:4px}
.subtle{color:var(--slate);font-size:12px;min-height:28px;padding:0 7px;gap:5px}
.subtle:hover{color:var(--accent)}
.subtle svg,.tiny svg{width:15px;height:15px}
.secondary[aria-pressed=true],.secondary[aria-expanded=true],.tiny[aria-pressed=true]{background:var(--soft);color:var(--accent);border-color:#9ccbc5}
#bookmarks[aria-pressed=true] svg,.star.on svg{fill:currentColor}
#filter-count:not([hidden]),#bookmark-count{font-size:12px;min-width:13px;color:var(--sub)}
main{flex:1;display:flex;min-height:0;flex-direction:column;padding:16px 19px 0;gap:12px}
.toolbar{gap:10px;flex-shrink:0}
.source-wrap{position:relative;min-width:0;max-width:34%}
#source{padding:0 9px;height:37px;min-width:0;gap:8px}
#source>i{color:var(--slate)}
#source-name{overflow:hidden;text-overflow:ellipsis;font-weight:650}
#source-badge{font-weight:520;font-size:11px;color:var(--accent);background:#dfefef;padding:4px 6px;border-radius:4px}
.menu{position:absolute;top:calc(100% + 7px);left:0;min-width:min(290px,85vw);background:white;box-shadow:var(--shadow);border:1px solid var(--line);border-radius:11px;padding:6px;z-index:6}
.menu button{display:flex;justify-content:flex-start;width:100%;height:39px;font-size:13px}
.menu span{margin-left:auto;color:var(--sub);font-size:11px}
.menu small{display:block;color:var(--sub);padding:6px 10px;text-align:left}
.menu hr{border:0;border-top:1px solid var(--faint)}
.search{height:38px;background:#fff;padding:0 10px 0 12px;border-radius:8px;border:1px solid #d3dde2;gap:7px;flex:1;min-width:110px;color:var(--sub)}
.search:focus-within{border-color:#348d96;box-shadow:0 0 0 3px #26878213}
.search input{padding:4px 2px;border:none;height:34px;flex:1;font-size:13px;color:var(--fg);outline:0}
.aa{font-family:var(--mono);font-weight:550;font-size:13px;min-height:25px}
#conditions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 14px;padding:13px 16px;background:white;border:1px solid var(--line);border-radius:11px;max-height:34vh;overflow:auto;flex-shrink:0}
#conditions label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--slate)}
#conditions input{font-size:13px;color:var(--fg)}
.form-actions{align-self:end;justify-content:flex-end;gap:5px}
#field-error,.error{color:var(--error);grid-column:1/-1;font-size:13px}
#filters{gap:6px;flex-wrap:wrap;max-height:80px;overflow:auto;flex-shrink:0}
#filters button{background:#e4f1f1;color:#155f65;border-color:#badbda;font-size:12px;min-height:27px;max-width:100%;padding-right:6px}
#filters span{overflow:hidden;text-overflow:ellipsis;max-width:310px;white-space:pre}
#filters svg{width:13px;height:13px;flex-shrink:0}
#overview,.split{border:1px solid var(--line);border-radius:11px;background:#fff;box-shadow:0 1px 2px #26374b03}
#overview{padding:11px 17px 9px;flex-shrink:0}
.overview-head{gap:10px}
#resolution,.count,#time-empty{font-size:12px;color:var(--sub)}
#levels{margin-left:auto;gap:4px;flex-wrap:wrap}
#levels button{font-size:12px;padding:0 8px;gap:5px;color:var(--slate);min-height:29px;border-radius:6px}
#levels button[aria-pressed=true]{background:var(--soft);border-color:#b2dbd6;font-weight:650;color:#09605e}
#levels button[data-level]:not([data-level=all])[aria-pressed=true]{color:var(--tone);background:var(--pale);border-color:currentColor}
#levels b{font:600 12px var(--mono)}
#levels small{font-size:12px}
#levels .swatch{width:7px;height:7px;border-radius:2px;background:var(--point)}
#timechart{position:relative;margin:8px 3px 0}
#plot{height:clamp(50px,8vh,94px);display:flex;gap:0;align-items:stretch;background:repeating-linear-gradient(to right,#e5ecef 0 1px,transparent 1px 10%),repeating-linear-gradient(to bottom,#edf1f3 0 1px,transparent 1px 50%);border-bottom:1px solid var(--line);user-select:none;touch-action:none;cursor:crosshair}
#plot button{position:relative;min-height:0;border:0;flex:1;min-width:0;padding:0;border-radius:0;display:block;cursor:crosshair}
#plot button:hover,#plot button.in-range{background:#c6e8e978}
#plot button.hot::before{content:"";position:absolute;width:1px;height:calc(100% + 2px);background:#235963;left:50%;top:-3px;opacity:.85;z-index:2}
#plot button.hot::after{content:"";position:absolute;border-top:5px solid #235963;border-left:4px solid transparent;border-right:4px solid transparent;left:calc(50% - 4px);top:-4px;z-index:2}
#plot .total,#plot .fill{position:absolute;bottom:0;left:12%;width:76%;max-width:50px;border-radius:2px 2px 0 0;overflow:hidden}
#plot .total{background:#e2e9eb}
#plot .fill{display:flex;flex-direction:column-reverse}
#plot .fill i{display:block;flex-shrink:0}
.normal{background:#56aaa6}.warning{background:#e8ae50}.problem{background:#d85a50}
#axis{display:flex;justify-content:space-between;align-items:center;font:11px/1.2 var(--mono);color:var(--sub);padding:7px 0 1px}
#plot-tip{position:absolute;bottom:calc(100% - 2px);z-index:5;background:#152e40;color:white;box-shadow:var(--shadow);border-radius:6px;padding:7px 10px;font-size:12px;pointer-events:none;max-width:100%}
#time-empty{padding:15px 0 8px}
.split{min-height:0;display:flex;flex:1;overflow:hidden}
#log-area{min-width:0;flex:1;display:flex;flex-direction:column}
.panel-head{height:46px;flex-shrink:0;padding:0 13px 0 18px;gap:8px;border-bottom:1px solid var(--faint)}
.count{color:var(--accent);font-weight:550}
.cols{display:grid;grid-template-columns:36px 118px 52px 68px minmax(96px,15%) minmax(0,1fr);align-items:center;text-align:left}
#table-head{height:33px;flex-shrink:0;font-size:12px;background:#f6f8fa;color:var(--slate);box-shadow:0 1px var(--line);font-weight:600}
#table-body{position:relative;flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;overflow-anchor:none}
#rows,#spacer{position:absolute;left:0;right:0;top:0}
#spacer{pointer-events:none}
.log-row{height:var(--row);font-size:13px;position:relative;cursor:default;box-shadow:0 1px 0 #edf1f3;outline:0}
.log-row:hover{background:#f5f8fa}
.log-row.active{background:#e6f4f2;box-shadow:inset 3px 0 0 #11827d,0 1px #cae2e2}
.log-row .cell,.log-row time,.log-row .tag,.log-row .message{display:block;overflow:hidden;text-overflow:ellipsis;white-space:pre;padding-right:10px;min-width:0}
.log-row time,.cell,.tag,.context-row time,.snip{font-family:var(--mono);font-size:12px}
.log-row time,.cell{color:var(--slate)}
.tag{color:#225c78;font-weight:600}
.message{font-family:"Cascadia Mono",Consolas,"SFMono-Regular","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif;font-size:12.5px}
.lev-D{--tone:#4b67a0;--pale:#eff2fa;--point:#718ab8}
.lev-I{--tone:#147561;--pale:#e7f6f0;--point:#319982}
.lev-W{--tone:#925208;--pale:#fff3dd;--point:#d89423}
.lev-E{--tone:#b33835;--pale:#ffedeb;--point:#d7574b}
.lev-F{--tone:#8c376f;--pale:#f8e8f2;--point:#ad5289}
.lev-U{--tone:#536575;--pale:#e9eff3;--point:#83939e}
.flag{font:650 12px/1 var(--mono);background:var(--pale);color:var(--tone);border-radius:5px;min-width:22px;height:21px;text-align:center;display:inline-flex;align-items:center;justify-content:center;justify-self:start;padding:0 6px}
.lev-E .message,.lev-F .message{color:var(--tone)}
.star{border:0;background:transparent;color:#8193a1;padding:0;min-width:26px;min-height:28px;justify-self:center;opacity:.52}
.star svg{width:14px;height:14px}
.star:hover,.star.on,.active .star,.log-row:hover .star{opacity:1}
.star.on{color:#b6730b}
mark{color:#50340b;background:#ffdf91;border-radius:2px}
#inspector{display:flex;flex-direction:column;width:clamp(315px,30%,450px);border-left:1px solid var(--line);background:#fdfefe;flex-shrink:0}
#inspector .panel-head{gap:3px}
#close-detail{border-radius:0;border-left:1px solid var(--line);margin-left:3px}
#detail-body{padding:17px 19px 22px;overflow:auto;min-width:0;flex:1;scrollbar-width:thin}
.hero{font-size:12px;gap:7px;color:var(--sub)}
.hero .flag{font-weight:600;font-size:12px;line-height:1.2;gap:4px;height:23px;font-family:inherit}
.hero .star{min-width:27px}
.detail-title{gap:7px;margin:6px 0;font-size:19px;font-weight:650;overflow-wrap:anywhere;letter-spacing:-.2px}
.detail-message{font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere;color:#334659;line-height:1.65;unicode-bidi:plaintext}
.quick{flex-wrap:wrap;gap:6px;margin:13px 0 18px}
.quick button{border-color:var(--line);border-radius:6px;font-size:11px;gap:5px;min-height:26px;padding:0 7px;color:var(--slate);background:white}
.quick b{font:550 12px var(--mono);color:var(--fg);overflow:hidden;text-overflow:ellipsis}.quick button{max-width:100%}
.quick button:hover{background:#ebf6f5;border-color:#9ac7c4}
.caption,.context-title{gap:6px;font-size:12px;font-weight:600;color:var(--slate);justify-content:space-between}
.caption .tiny{min-height:23px;min-width:23px}
.raw{margin:6px 0 18px;background:#f1f5f7;color:#35485a;padding:11px;border-radius:7px;font:12px/1.55 "Cascadia Mono",Consolas,"SFMono-Regular","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif;overflow-wrap:anywhere;white-space:pre-wrap;unicode-bidi:plaintext}
.context-title span{font-size:11px;color:var(--sub);font-weight:400}
.context-rows{margin-top:7px}
.context-row{display:flex;gap:7px;align-items:center;min-width:0;padding:7px 5px;border-radius:5px;border-left:2px solid transparent;font-size:12px}
.context-row.active{background:#e7f4f2;border-color:var(--accent)}
.context-row .snip{color:var(--sub);min-width:25px;text-align:right;font-size:11px}
.context-row .flag{min-width:16px;height:17px;font-size:10px;padding:0 3px}
.context-row .smsg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.empty{display:grid;place-content:center;justify-items:center;gap:12px;height:100%;min-height:96px;text-align:center;padding:12px;color:var(--sub)}
.empty strong{font-weight:500;color:var(--fg)}
.empty svg{height:26px;width:26px}
footer{gap:16px;height:36px;padding:0 21px;color:var(--sub);font-size:12px;flex-shrink:0}
footer span{white-space:nowrap}
footer .subtle{font-size:11px;min-height:24px;padding:2px 0}
#unparsed{color:var(--warn)}
dialog{border:1px solid var(--line);border-radius:16px;color:var(--fg);width:min(512px,95vw);box-shadow:0 20px 65px #1930472b;padding:20px 24px;max-height:92vh;overflow:auto}
dialog::backdrop{background:#15293f52}
.dialog-head{justify-content:space-between;margin-bottom:15px}
.dialog-head h2{font-size:18px}
dialog p{font-size:13px;line-height:1.7;margin:12px 0;color:var(--slate)}
dialog p b{color:var(--fg)}
.dialog-actions{justify-content:flex-end;gap:6px;margin-top:15px}
.keyline{gap:4px;flex-wrap:wrap;font-size:12px}
textarea{width:100%;min-height:165px;resize:vertical;font-size:13px;line-height:1.5}
#notice{position:fixed;left:50%;bottom:40px;transform:translateX(-50%);padding:10px 15px;font-size:13px;color:#fff;background:#173449;border-radius:8px;box-shadow:var(--shadow);max-width:88%;z-index:9}
#notice.bad{background:#963932}
@media(max-width:1150px){
 .cols{grid-template-columns:32px 112px 46px 60px minmax(96px,15%) minmax(0,1fr)}
 #inspector{width:310px}
 .mast{height:54px;padding:0 15px}
 main{padding:12px 12px 0;gap:10px}
 #resolution{display:none}
 .source-wrap{max-width:30%}
 #levels{gap:2px}
 #levels button{padding:0 6px}
 #detail-body{padding:14px}
}
@media(max-width:990px){
 #inspector{position:fixed;top:0;bottom:0;right:0;width:min(400px,100vw);background:#fff;box-shadow:-12px 0 40px #172b4229;z-index:7}
 #conditions{grid-template-columns:repeat(3,minmax(0,1fr))}
 .search kbd,.shortcuts{display:none}
 .mast{gap:6px}
 .privacy{display:none}
 #levels b{display:none}
}
@media(max-width:765px){
 .mast{padding:0 12px;gap:4px}
 .brand{font-size:18px}
 .mastline{margin:0 5px}
 .mast h1{font-size:13px}
 #overview{padding:8px 10px}
 .toolbar{flex-wrap:wrap;gap:6px}
 .source-wrap{flex:1;max-width:none}
 #source{padding-left:2px}
 .search{flex:1 0 100%;order:4}
 .cols{grid-template-columns:28px 104px 40px 92px minmax(0,1fr)}
 .pid-col{display:none!important}
 #levels{justify-content:flex-start;margin-left:0}
 #levels button{gap:4px;min-height:27px;padding:0 4px}
 #levels small{font-size:11px}
 .overview-head h2{display:none}
 #collapse{margin-left:auto}
 #plot{height:49px}
 main{padding:8px 8px 0;gap:8px}
 footer{padding:0 9px;font-size:11px;height:30px;gap:8px}
 .secondary,.primary{padding:0 9px}
 #conditions{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:540px){
 #paste span,.mast h1,.mastline,#about,#levels .swatch,.shortcuts{display:none}
 .brand{gap:5px}
 .brand svg{width:25px;height:25px}
 .search input{font-size:14px}
 .cols{grid-template-columns:28px 91px 32px minmax(0,1fr);grid-template-rows:auto auto}
 #table-head{display:none}
 .log-row time{font-size:10.5px}
 .log-row .message{grid-column:2/5;font-size:12px}
 .log-row .star{grid-row:1/3}
 .log-row .flag{height:18px;min-width:18px;font-size:10px}
 :root{--row:56px}
 #levels{gap:1px}
 #levels button{padding:0 4px;font-size:11.5px}
 #levels b{display:inline}
 #levels .leveltext{display:none}
 #levels button[data-level=all] .leveltext{display:inline}
 .panel-head{padding:0 7px 0 12px;height:39px;gap:5px}
 #conditions{padding:10px;grid-template-columns:1fr 1fr;gap:6px}
 .form-actions{grid-column:1/-1}
 #axis{font-size:10px}
 #source-badge{display:none}
 #source{font-size:13px}
 #source-status{overflow:hidden;text-overflow:ellipsis}
}
@media(max-height:660px){#plot{height:40px}#timechart{margin-top:4px}#overview{padding-block:6px}.mast{height:49px}main{gap:7px;padding-top:7px}#conditions:not([hidden])~#overview #timechart{display:none}}
@media(max-height:510px){#timechart{display:none}.mast{height:46px} #conditions{max-height:23vh}#collapse{display:none}}
@media(prefers-reduced-motion:reduce){button{transition:none}}
</style>
</head>
<body>
<header class="mast">
  <div class="brand"><svg width="29" height="29" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="#106f70" rx="9"/><path d="M7 24V8h4l10 10V8h4v16h-4L11 14v10z" fill="#f5fffb"/><path d="M21 8h4v6l-4 4zM7 18l4-4v10H7z" fill="#83dfd2"/></svg>Niika</div>
  <span class="mastline"></span><h1>HiLog 工作台</h1>
  <span class="stretch"></span>
  <span class="privacy"><i data-icon="shield"></i>本地只读</span>
  <button id="help" class="iconbtn" aria-label="查看使用说明" title="使用说明与快捷键"><i data-icon="help"></i></button>
  <button id="paste" class="secondary"><i data-icon="clipboard"></i><span>粘贴文本</span></button>
  <button id="open" class="primary" aria-keyshortcuts="Control+O" title="打开日志 (Ctrl+O)"><i data-icon="folder"></i>打开日志</button>
  <input id="file" type="file" accept=".txt,.log,text/plain" hidden>
</header>
<main>
  <section class="toolbar" aria-label="数据源与搜索">
    <div class="source-wrap">
      <button id="source" aria-expanded="false" aria-controls="sources">
        <i data-icon="file"></i><span id="source-name"></span><span id="source-badge">样例</span><i data-icon="down"></i>
      </button>
      <div id="sources" class="menu" hidden>
        <small>内置合成日志</small>
        <button data-sample="album">相册冷启动.log<span>解码与重试</span></button>
        <button data-sample="night">跨日同步.log<span>跨午夜与重复行</span></button>
        <hr><button id="empty-file"><i data-icon="clear"></i>清空当前视图</button>
      </div>
    </div>
    <div class="search">
      <i data-icon="search"></i><input type="text" id="query" aria-label="搜索原始日志" placeholder="搜索日志内容、标签或进程号" autocomplete="off" spellcheck="false" maxlength="2000" aria-keyshortcuts="Control+F">
      <button id="clear-query" class="tiny" aria-label="清空搜索" hidden><i data-icon="close"></i></button>
      <button id="case" class="tiny aa" aria-label="区分大小写" aria-pressed="false" title="区分大小写">Aa</button>
      <kbd>Ctrl F</kbd>
    </div>
    <button id="advanced" class="secondary" aria-expanded="false" aria-controls="conditions"><i data-icon="filter"></i>筛选<span id="filter-count" hidden></span></button>
    <button id="bookmarks" class="secondary" aria-pressed="false" title="只看本次打开后的标记"><i data-icon="bookmark"></i>标记<span id="bookmark-count">0</span></button>
  </section>
  <form id="conditions" hidden>
    <label>标签 Tag<input list="known-tags" name="tag" placeholder="精确匹配" autocomplete="off"></label>
    <label>进程 PID<input name="pid" list="known-pids" inputmode="numeric" placeholder="全部进程" autocomplete="off"></label>
    <label>线程 TID<input name="tid" list="known-tids" inputmode="numeric" placeholder="全部线程" autocomplete="off"></label>
    <label>域 Domain<input name="domain" list="known-domains" placeholder="全部域" autocomplete="off"></label>
    <label>排除内容<input name="exclude" placeholder="不含以下文本" autocomplete="off" maxlength="2000"></label>
    <label>起始时刻<input name="start" placeholder="HH:mm:ss.SSS" autocomplete="off" maxlength="12"></label>
    <label>结束时刻<input name="end" placeholder="支持跨午夜" autocomplete="off" maxlength="12"></label>
    <div class="form-actions"><button type="button" id="clear-fields" class="subtle">重置条件</button><button type="submit" class="primary">应用筛选</button></div>
    <div id="field-error" role="alert" hidden></div>
    <datalist id="known-tags"></datalist><datalist id="known-pids"></datalist><datalist id="known-tids"></datalist><datalist id="known-domains"></datalist>
  </form>
  <div id="filters" hidden></div>
  <section id="overview" aria-label="日志概览">
    <div class="overview-head">
      <h2>日志分布</h2><span id="resolution"></span>
      <div id="levels" role="group" aria-label="按级别筛选，支持多选"></div>
      <button class="tiny" id="collapse" title="收起分布图" aria-label="收起分布图" aria-expanded="true"><i data-icon="up"></i></button>
    </div>
    <div id="timechart">
      <div id="plot" aria-label="按时间选择日志，可点击或拖选"></div><div id="axis"></div>
      <div id="plot-tip" role="tooltip" hidden></div>
    </div>
    <div id="time-empty" hidden>没有可用时间戳，原文仍可搜索。</div>
  </section>
  <section class="split" aria-label="匹配的日志和详情" id="split">
    <section id="log-area">
      <div class="panel-head">
        <h2>日志列表</h2><span class="count" id="matches" aria-live="polite"></span>
        <span class="stretch"></span><button class="subtle" id="reset" disabled><i data-icon="reset"></i>重置筛选</button>
        <button class="tiny" id="show-detail" aria-label="打开日志详情" title="打开详情" hidden><i data-icon="panel"></i></button>
      </div>
      <div id="table-head" class="cols" aria-hidden="true">
        <span></span><span>时间</span><span>级别</span><span class="pid-col">PID</span><span>标签</span><span>内容</span>
      </div>
      <div id="table-body" tabindex="0" role="region" aria-label="日志记录，方向键上下切换，B 标记">
        <div id="spacer"></div><div id="rows"></div>
        <div class="empty" id="no-match" hidden><i data-icon="search"></i><strong id="empty-title"></strong><button id="recover" class="secondary"></button></div>
      </div>
    </section>
    <aside id="inspector" aria-label="选中日志">
      <div class="panel-head"><h2>日志详情</h2><span class="stretch"></span>
        <button id="back" class="tiny" aria-label="上一条日志" title="上一条 (↑)"><i data-icon="up"></i></button>
        <button id="next" class="tiny" aria-label="下一条日志" title="下一条 (↓)"><i data-icon="down"></i></button>
        <button id="close-detail" class="tiny" aria-label="关闭详情" title="关闭详情"><i data-icon="close"></i></button>
      </div>
      <div id="detail-body"></div>
    </aside>
  </section>
</main>
<footer><span id="source-status"></span><span id="unparsed"></span><span class="stretch"></span>
 <span class="shortcuts">↑ ↓ 选择　 B 标记　 Esc 关闭面板</span><button class="subtle" id="about">Niika <span id="ver"></span></button>
</footer>
<dialog id="paste-dialog">
  <div class="dialog-head"><h2>粘贴日志文本</h2><button class="tiny" data-dismiss aria-label="关闭"><i data-icon="close"></i></button></div>
  <p>文本只在本次窗口中处理。只粘贴已获授权、去除敏感信息的日志。</p>
  <textarea id="pasted" spellcheck="false" placeholder="粘贴 HiLog 文本，每行一条"></textarea>
  <div class="error" role="alert" id="paste-error" hidden></div>
  <div class="dialog-actions"><button class="secondary" data-dismiss>取消</button><button id="load-paste" class="primary">分析文本</button></div>
</dialog>
<dialog id="help-dialog">
  <div class="dialog-head"><h2>使用 HiLog 工作台</h2><button class="tiny" data-dismiss aria-label="关闭"><i data-icon="close"></i></button></div>
  <p><b>打开数据</b>　选择合法取得的 UTF-8 .log 或 .txt，也可以粘贴文本。单次最多 16 MiB、12 万行。换源会清空本次标记。</p>
  <p><b>缩小范围</b>　点击级别可多选。点击或拖选分布图可限定时刻。柱高表示日志数，灰底为原始分布。同一时刻跨日合并。无时刻的行在时间筛选时会排除。</p>
  <p><b>核对证据</b>　列表保持文件顺序，点选标签、进程或域可追加条件。详情中的相邻行来自未筛选原文。未识别行和重复行均保留。</p>
  <p><b>本地只读</b>　页面不发送日志，不连接设备。原文未脱敏。仅在显式操作后将内容复制到系统剪贴板。</p>
  <div class="keyline"><kbd>Ctrl O</kbd> 打开　 <kbd>Ctrl F</kbd> 搜索　 <kbd>↑ ↓</kbd> 切换　 <kbd>B</kbd> 标记</div>
  <p id="info-version"></p>
  <div class="dialog-actions"><button class="primary" data-dismiss>知道了</button></div>
</dialog>
<div id="notice" role="status" hidden></div>
<script>(()=>{
'use strict';
const m2=(()=>{
/** Version for the minimal, in-process, trusted read-only provider interface. */
const SDK_VERSION = '1.0.0';

function isProviderId(id) {
  return typeof id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(id) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id);
}

function isComponentVersion(version) {
  return typeof version === 'string' && /^(0|[1-9]\\d{0,8})(\\.(0|[1-9]\\d{0,8})){2}$/.test(version);
}

/**
 * Choose one explicit provider. An invalid, missing or ambiguous choice never falls back.
 * @param {Array<object>} providers Reviewed implementations imported by the host.
 * @param {string} id Provider ID from the local profile.
 * @returns {{current: Function, dispose: Function, metadata: object}} One isolated handle.
 */
function openReader(providers, id) {
  if (!Array.isArray(providers) || !isProviderId(id)) {
    throw new TypeError('日志提供方标识无效');
  }
  const selected = providers.filter(p => p?.id === id);
  if (selected.length !== 1) throw new Error('日志提供方未注册或重复注册');
  const p = selected[0];
  if (p.service !== 'logs.read' || p.sdk !== SDK_VERSION || typeof p.open !== 'function' ||
      !isComponentVersion(p.version)) {
    throw new Error('日志提供方版本或接口不兼容');
  }
  let handle = p.open();
  if (typeof handle?.parse !== 'function' || typeof handle?.select !== 'function' ||
      (handle.dispose !== undefined && typeof handle.dispose !== 'function')) {
    if (typeof handle?.dispose === 'function') handle.dispose();
    throw new Error('日志提供方缺少有效的读取接口');
  }
  return Object.freeze({
    metadata: Object.freeze({ id, version: p.version, sdk: SDK_VERSION, service: p.service }),
    current() {
      if (!handle) throw new Error('日志工作台已关闭');
      return handle;
    },
    dispose() {
      const active = handle;
      handle = null;
      active?.dispose?.();
    }
  });
}

return {SDK_VERSION,isProviderId,isComponentVersion,openReader};
})();
const m4=(()=>{
/** Read-only HiLog text parser and filters shared by browsers and Node.js. */

const LEVELS = ['D', 'I', 'W', 'E', 'F'];
const HEADER = /^\\s*(?:(?:(\\d{4})-)?(\\d\\d)-(\\d\\d)[ \\t]+)?(\\d\\d:\\d\\d:\\d\\d(?:\\.\\d{1,9})?)[ \\t]+(\\d+)(?:[ \\t]+|-)(\\d+)(?:\\/\\S+)?[ \\t]+/;
const CLOCK = /^(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d{1,3})?$/;
const DOMAIN = /^([A-Za-z0-9][\\da-fA-F]{4,7})\\//;
const PACKAGE = /^(?:[\\w-]+\\.)+[\\w-]+\\//;
const COLUMNS = /^(\\S+)[ \\t]+[^\\s/]+[ \\t]+([DIWEF])(?:[ \\t]+|$)/;
const DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function validDate(year, month, day) {
  if (!month) return true;
  const leap = !year || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  const limit = month === '02' && leap ? 29 : DAYS[Number(month)];
  return day >= 1 && day <= limit;
}

function fields(body) {
  const flag = /^([DIWEF])[ \\t]+/.exec(body);
  const cliLabel = flag && body.slice(flag[0].length);
  const cliDomain = flag && DOMAIN.exec(cliLabel);
  if (cliDomain) {
    const label = cliLabel;
    const domain = cliDomain;
    const start = domain[0].length;
    // A tag may include a namespace such as Render::Queue.
    let end = label.indexOf(':', start);
    while (end !== -1 && label[end + 1] === ':') end = label.indexOf(':', end + 2);
    if (end === -1) return;
    const tag = label.slice(start, end).trim().replace(PACKAGE, '');
    if (!tag) return;
    const message = label.slice(end + 1).replace(/^[ \\t]/, '');
    return { level: flag[1], domain: domain[1], tag, message };
  }

  const columns = COLUMNS.exec(body);
  if (!columns) return;
  const [prefix, label, level] = columns;
  const domain = DOMAIN.exec(label);
  if (!domain && label.includes('/')) return;
  const tag = domain ? label.slice(domain[0].length).replace(PACKAGE, '') : label;
  if (!tag) return;
  return { level, domain: domain?.[1] ?? '', tag, message: body.slice(prefix.length) };
}

function parseLine(raw, line) {
  const text = raw.replace(/\\x1b\\[[\\d;]*m/g, '');
  const header = HEADER.exec(text);
  if (header) {
    const [prefix, year, month, day, time, pid, tid] = header;
    if (CLOCK.test(time.slice(0, 8)) && validDate(year, month, day)) {
      const data = fields(text.slice(prefix.length));
      if (data) return { line, raw, time, pid, tid, ...data, parsed: true };
    }
  }
  return { line, raw, time: '', level: '?', pid: '', tid: '', domain: '', tag: '', message: raw, parsed: false };
}

/**
 * Parse physical lines, keeping duplicates, source line numbers and unmatched text.
 * @param {string} text Plain text with CRLF, LF or CR separators.
 * @returns {Array<{line: number, raw: string, time: string, level: string, pid: string, tid: string, domain: string, tag: string, message: string, parsed: boolean}>} Records in source order.
 */
function parseLog(text) {
  if (typeof text !== 'string') throw new TypeError('日志内容必须是字符串');
  const records = [];
  const lines = text.split(/\\r\\n?|\\n/);
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index];
    if (raw.length > 0) records.push(parseLine(raw, index + 1));
  }
  return records;
}

function millisecond(time) {
  return time.length === 8 ? time + '.000' : time.slice(0, 12).padEnd(12, '0');
}

function bound(name, value) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string' || !CLOCK.test(value)) {
    throw new RangeError(name + ' 时间无效，请使用 HH:mm:ss 或 HH:mm:ss.SSS，小时范围为 00 到 23');
  }
  return name === 'end' && value.length === 8 ? value + '.999' : millisecond(value);
}

/**
 * Select existing objects in source order. Empty criteria impose no restriction.
 * @param {ReturnType<typeof parseLog>} records Output from parseLog.
 * @param {{text?: string, caseSensitive?: boolean, levels?: string[], tag?: string, pid?: string, tid?: string, domain?: string, start?: string, end?: string, exclude?: string}} [query] Combined criteria. Time bounds include both endpoints and may cross midnight.
 * @returns {ReturnType<typeof parseLog>} A new array containing the matching records.
 * @throws {RangeError} A nonempty time bound is outside the accepted clock format.
 */
function filterLogs(records, query = {}) {
  const { text = '', exclude = '', caseSensitive = false, levels = [], tag, pid, tid, domain } = query;
  const start = bound('start', query.start);
  const end = bound('end', query.end);
  const selected = new Set(levels);
  const checkLevel = selected.size > 0 && !LEVELS.every(level => selected.has(level));
  const normalize = value => caseSensitive ? value : value.toLowerCase();
  const include = normalize(text);
  const omit = normalize(exclude);

  return records.filter(record => {
    if (checkLevel && !selected.has(record.level)) return false;
    if (tag && record.tag !== tag) return false;
    if (pid && record.pid !== pid) return false;
    if (tid && record.tid !== tid) return false;
    if (domain && record.domain !== domain) return false;
    if (start || end) {
      if (!record.time) return false;
      const time = millisecond(record.time);
      if (start && end && start > end) {
        if (time < start && time > end) return false;
      } else if ((start && time < start) || (end && time > end)) {
        return false;
      }
    }
    if (!include && !omit) return true;
    const raw = normalize(record.raw);
    return (!include || raw.includes(include)) && (!omit || !raw.includes(omit));
  });
}

return {parseLog,filterLogs};
})();
const m3=(()=>{
const {parseLog, filterLogs} = m4;

/** A text-only provider. The host owns all I/O, lifetime and UI. */
const hilog = Object.freeze({
  id: 'hilog',
  sdk: '1.0.0',
  version: '0.1.0',
  service: 'logs.read',
  open() {
    return Object.freeze({ parse: parseLog, select: filterLogs });
  }
});

return {hilog};
})();
const m1=(()=>{
const {openReader} = m2;
const {hilog} = m3;

/** Limits are per document. Reject oversized input before creating any visible partial result. */
const LIMITS = Object.freeze({ bytes: 16 * 1024 * 1024, lines: 120000, lineLength: 65536 });

/** Validate local text before any provider runs. */
function checkInput(text) {
  if (typeof text !== 'string') throw new TypeError('请选择 UTF-8 纯文本');
  if (text.length > LIMITS.bytes || new TextEncoder().encode(text).length > LIMITS.bytes) {
    throw new RangeError('文件超过 16 MiB，请先拆分再打开');
  }
  if (text.includes('\\u0000')) throw new Error('内容含二进制字符，请选择 UTF-8 文本');
  let lines = 0, start = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i - start > LIMITS.lineLength) throw new RangeError('单行超过 65,536 个字符，请检查换行');
    if (i === text.length && i === start) break;
    if (i !== text.length && text[i] !== '\\n' && text[i] !== '\\r') continue;
    if (++lines > LIMITS.lines) throw new RangeError('文件超过 120,000 行，请先拆分再打开');
    if (text[i] === '\\r' && text[i + 1] === '\\n') i++;
    start = i + 1;
  }
}

const QUERY_KEYS = new Set(['text', 'exclude', 'caseSensitive', 'levels', 'tag', 'pid', 'tid', 'domain', 'start', 'end']);

/** Reject misspelled conditions so a typo cannot silently broaden a filter. */
function checkQuery(query) {
  if (query === null || typeof query !== 'object' || Array.isArray(query) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(query))) throw new TypeError('筛选条件必须为普通对象');
  for (const [key, v] of Object.entries(query)) {
    if (!QUERY_KEYS.has(key)) throw new TypeError('未知筛选条件');
    if (key === 'levels') {
      if (!Array.isArray(v) || !v.every(l => ['D','I','W','E','F','?'].includes(l))) {
        throw new TypeError('日志级别无效');
      }
    } else if (key === 'caseSensitive') {
      if (typeof v !== 'boolean') throw new TypeError('大小写开关必须是布尔值');
    } else if (typeof v !== 'string') throw new TypeError('筛选值应为字符串');
  }
}

/**
 * Build one read-only workspace. Parsed documents have no reference to file paths or credentials.
 * @param {{provider?: string, providers?: Array<object>}} options Select the local reader.
 */
function createWorkbench({ provider = 'hilog', providers = [hilog] } = {}) {
  const reader = openReader(providers, provider);
  function load(text) {
    const service = reader.current();
    checkInput(text);
    const rows = service.parse(text);
    if (!Array.isArray(rows)) throw new TypeError('读取结果应为日志列表');
    const records = Object.freeze(rows.map(row => Object.freeze(row)));
    return Object.freeze({
      records,
      total: records.length,
      unparsed: records.filter(r => !r.parsed).length,
      filter(query = {}) {
        const active = reader.current();
        checkQuery(query);
        const result = active.select(records, query);
        if (!Array.isArray(result)) throw new TypeError('筛选结果应为日志列表');
        return { total: records.length, matched: result.length, records: result };
      }
    });
  }
  return Object.freeze({
    metadata: reader.metadata,
    load,
    query(text, query = {}) { return load(text).filter(query); },
    dispose: reader.dispose
  });
}

return {LIMITS,checkInput,checkQuery,createWorkbench};
})();
const m5=(()=>{
/** Reproducible, fictional sessions. No device access or app data. */
const pad = n => String(n).padStart(2, '0');
const base = ((9 * 60 + 41) * 60 + 8) * 1000;
function chain(ms, level, tag, message, thread = '6970') {
  const t = base + ms;
  const h = pad(Math.floor(t / 3600000) % 24);
  const m = pad(Math.floor(t / 60000) % 60);
  const s = pad(Math.floor(t / 1000) % 60);
  const sub = String(t % 1000).padStart(3, '0');
  const pid = thread === '8205' ? '8204' : '6924';
  const domain = { Window: 'C01340', ImageCodec: 'A01201', Album: 'A01000', Network: 'A01318', Cache: 'A01012', TaskPool: 'C01F02', Renderer: 'C01240' }[tag];
  return '06-18 ' + h + ':' + m + ':' + s + '.' + sub + '  ' + pid + '  ' + thread + ' ' + level + ' ' + domain + '/' + tag + ': ' + message;
}

function sampleText(name = 'album') {
  if (name === 'night') return [
    '07-12 23:59:57.010  4102  4103 I A01234/Queue: 开始同步 · 已排队 3 个任务',
    '07-12 23:59:57.020  4102  4108 D A01234/Queue: 工作线程已就绪',
    '07-12 23:59:57.045  4102  4103 I A01235/Archive: 打开增量归档 session=93',
    '07-12 23:59:59.875  4102  4103 W A01234/Queue: 任务超时，计划重试',
    '07-13 00:00:00.125 4102-4103/org.example.demo I 0ABCD/Queue: 已恢复同步',
    '07-13 00:00:01.375 4102-4103 A01234/Queue org.example.demo E 写入批次失败，保留原有版本',
    '07-13 00:00:01.375 4102-4103 A01234/Queue org.example.demo E 写入批次失败，保留原有版本',
    '    at syncBatch()',
    '07-13 00:00:02.338 4102-4103 A01234/Queue org.example.demo W 重试次数已达上限',
    '07-13 00:00:03.390 4102-4103 A01234/Queue org.example.demo F 队列已停止',
    '07-13 00:00:04.070 4201-4209 A01234/Recovery org.example.demo I 已载入上次有效的检查点'
  ].join('\\n');
  if (name !== 'album') throw new RangeError('没有这个样例');
  const lines = [
    chain(28,'I','Album','启动相册，装载本地图库','6924'),
    chain(82,'D','Window','创建主窗口 · 1440 × 900','6924'),
    chain(110,'I','Renderer','首帧已提交，耗时 28 ms','6998'),
    chain(250,'I','Cache','缩略图索引已加载，共 126 项'),
    chain(384,'W','Cache','缓存校验失败，尝试重新解码 · IMG_0482'),
    chain(463,'D','ImageCodec','读取缩略图数据 · 18.6 KB','7015'),
    chain(594,'E','ImageCodec','解码失败，图像数据不完整 · IMG_0482','7015'),
    chain(632,'W','Album','已切换为占位图 · IMG_0482','6924'),
    chain(795,'I','TaskPool','后台队列已接收重试任务','7015'),
    chain(880,'D','Network','发起缩略图请求 · attempt=1','8205'),
    chain(990,'I','Renderer','列表绘制完成 · 12 个可见项','6998'),
    chain(1150,'I','Network','获取缩略图成功 · 24.1 KB','8205'),
    chain(1222,'I','ImageCodec','解码完成 · IMG_0482','7015'),
    chain(1460,'I','Cache','更新本地缓存，耗时 6 ms')
  ];
  const pool = [
    ['D','Renderer','合成下一帧','6998'], ['I','Cache','命中预览图缓存','6970'],
    ['I','ImageCodec','缩略图解码完成','7015'], ['D','TaskPool','释放后台任务','7015'],
    ['I','Album','已更新可见区域','6924'], ['D','Window','预取下一页','6924'],
    ['I','Network','增量数据同步完成','8205'], ['I','Renderer','列表滚动已停止','6998']
  ];
  for(let sec=2; sec<60; sec++) {
    const count = 1 + Math.floor(4 * (1+Math.sin(sec*0.49 + 1.38))) + (sec*7%5) + ([13,14,15,35,36,37,51].includes(sec) ? 10 : 0);
    for(let i=0; i<count; i++) {
      let [level,tag,msg,tid] = pool[(sec+i*3)%pool.length];
      if((i===0 || i===7) && [9,12,14,15,16,30,35,36,37,45,51].includes(sec)) {
        [level,tag,msg,tid] = ['W','Network','连接缓慢，准备重试','8205'];
      } else if(i===2 && [14,15,35,36,51].includes(sec)) {
        [level,tag,msg,tid] = ['E','Network','缩略图请求超时 · timeout=1200ms','8205'];
      } else if(sec===37 && i===1) {
        [level,tag,msg,tid] = ['F','ImageCodec','解码线程异常退出，启动恢复流程','7015'];
      }
      lines.push(chain(sec*1000 + Math.floor((i+0.3)*973/count),level,tag,msg+' · #'+(sec*30+i),tid));
    }
  }
  lines.push(chain(59998,'I','Album','后台任务已经结束','6924'));
  return lines.join('\\n');
}

return {sampleText};
})();
const m6=(()=>{
/** Millisecond bins on a 24-hour clock. Source rows and order remain untouched. */
const DAY = 86400000;

function clock(ms, full = true) {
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
function makeScale(records) {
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

function countBins(scale, matches) {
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

return {DAY,clock,makeScale,countBins};
})();
const m7=(()=>{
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
function drawIcon(key) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
  for(const [k,v] of Object.entries({width:17,height:17,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(k,v);
  path.setAttribute('d',art[key]);svg.append(path);return svg;
}

return {drawIcon};
})();
const m8=(()=>{
/** The graph uses source time for buckets, but never reorders records in the table. */
function setupPlot({ $,elem,button,clock,countBins,onRange }){
  const plot=$('plot'),axis=$('axis'),tip=$('plot-tip');
  let bins=[],scale=null,drag=null,expanded=true;
  function resize(){
    axis.replaceChildren();
    if(!scale||!expanded)return;
    const labels=Math.min(bins.length,Math.max(2,Math.floor(plot.clientWidth/(scale.step<1000?126:112))));
    for(let i=0;i<labels;i++){
      const j=labels<2?0:Math.round(i*(bins.length-1)/(labels-1));
      axis.append(elem('span','',clock(bins[j].from,scale.step<1000)));
    }
  }
  function point(row){
    plot.querySelector('.hot')?.classList.remove('hot');
    if(row&&scale)plot.children[scale.byLine.get(row.line)]?.classList.add('hot');
  }
  function range(a,b){
    const lo=Math.min(a,b), hi=Math.max(a,b);
    if(bins[lo]&&bins[hi])onRange(clock(bins[lo].from),clock(bins[hi].to));
  }
  function hint(i){
    const b=bins[i];if(!b)return;
    tip.hidden=false;
    tip.textContent=clock(b.from,scale.step<1000)+'　'+(b.normal+b.warn+b.error)+' / '+b.size+' 条　警告 '+b.warn+'　错误或致命 '+b.error;
    const p=plot.children[i];
    tip.style.left=Math.min(Math.max(0,plot.clientWidth-tip.offsetWidth),
      Math.max(0,p.offsetLeft+p.offsetWidth/2-tip.offsetWidth/2))+'px';
  }
  function render(input,rows,selected){
    scale=input;drag=null;tip.hidden=true;plot.replaceChildren();axis.replaceChildren();
    $('timechart').hidden=!expanded||!scale;
    $('time-empty').hidden=!expanded||!!scale;
    $('resolution').textContent=scale
      ? (scale.step>=1000?scale.step/1000+' 秒':scale.step+' 毫秒')+' / 格 · 点击或拖选时段'
      : '';
    if(!scale)return;
    bins=countBins(scale,rows);
    for(const [i,b] of bins.entries()){
      const n=b.normal+b.warn+b.error;
      const a=button(clock(b.from,true)+' 至 '+clock(b.to,true)+'，'+n+' 条匹配，共 '+b.size+' 条','');
      a.removeAttribute('title');a.tabIndex=i? -1:0;a.dataset.idx=i;
      const total=elem('span','total'),filled=elem('span','fill');
      total.style.height=b.size/scale.peak*100+'%';filled.style.height=n/scale.peak*100+'%';
      for(const k of ['normal','warn','error']){
        const segment=elem('i',k==='normal'?'normal':k==='warn'?'warning':'problem');
        segment.style.height=(n?b[k]/n*100:0)+'%';
        filled.append(segment);
      }
      a.append(total,filled);
      a.onfocus=()=>hint(i);a.onblur=()=>tip.hidden=true;
      a.onclick=e=>{if(!e.detail)range(i,i)};
      plot.append(a);
    }
    resize();point(selected);
  }
  const pos=e=>Math.max(0,Math.min(bins.length-1,Math.floor((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*bins.length)));
  function motion(e){
    const i=pos(e);hint(i);
    if(drag===null)return;
    Array.from(plot.children).forEach((n,j)=>n.classList.toggle('in-range',j>=Math.min(drag,i)&&j<=Math.max(drag,i)));
  }
  plot.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    drag=pos(e);plot.setPointerCapture(e.pointerId);motion(e);
  };
  plot.onpointermove=motion;
  plot.onpointerup=e=>{
    if(!e.isPrimary||drag===null)return;
    const origin=drag;drag=null;tip.hidden=true;
    if(plot.hasPointerCapture(e.pointerId))plot.releasePointerCapture(e.pointerId);
    range(origin,pos(e));
  };
  plot.onpointercancel=()=>{
    drag=null;tip.hidden=true;Array.from(plot.children).forEach(n=>n.classList.remove('in-range'));
  };
  plot.onpointerleave=()=>{if(drag===null)tip.hidden=true};
  plot.onkeydown=e=>{
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();
      const item=plot.children[Number(e.target.dataset.idx)+(e.key==='ArrowRight'?1:-1)];
      if(item){e.target.tabIndex=-1;item.tabIndex=0;item.focus()}
    }
  };
  $('collapse').onclick=()=>{
    expanded=!expanded;
    $('collapse').setAttribute('aria-expanded',String(expanded));
    $('collapse').title=expanded?'收起分布图':'展开分布图';
    $('collapse').setAttribute('aria-label',$('collapse').title);
    $('collapse').style.transform=expanded?'':'rotate(180deg)';
    $('timechart').hidden=!expanded||!scale;
    $('time-empty').hidden=!expanded||!!scale;
    resize();
  };
  return {render,resize,point};
}

return {setupPlot};
})();
const m9=(()=>{
/** Synchronous checks run only in an explicitly requested, synthetic UI session. */
function installTests({$,workbench,sampleText,load,sample,filter,getState}){
  window.niikaSelfTest=()=>{
    const checks=[];
    function check(name,value) {
      if(!value)throw new Error('未通过 '+name);
      checks.push(name);
    }
    if($('source-name').textContent!=='相册冷启动.log')return {ok:false,error:'仅支持初始演练视图'};
    try {
      const first=getState();
      check('initial parse',first.source.total===455&&first.source.unparsed===0&&first.matches.length===455);
      if($('inspector').hidden)$('show-detail').click();
      check('selected original line',first.selected?.line===7&&$('detail-body').textContent.includes('IMG_0482'));
      check('visible rows',!!$('rows').querySelector('.log-row.active'));
      check('distribution',$('plot').children.length===60);
      $('levels').querySelector('[data-level="E"]').click();
      check('filter error',getState().matches.length===6&&getState().matches.every(r=>r.level==='E'));
      $('query').value='img_0482';filter();
      check('filter intersection',getState().matches.length===1&&getState().matches[0].line===7);
      $('case').click();check('exact zero',getState().matches.length===0&&!$('no-match').hidden);
      $('reset').click();
      check('reset',$('query').value===''&&getState().matches.length===455);
      $('advanced').click();
      $('conditions').elements.exclude.value=' E ';
      $('conditions').requestSubmit();
      check('literal space',getState().matches.length===449);
      $('reset').click();
      $('rows').querySelector('[data-save="1"]').click();
      $('bookmarks').click();check('bookmark',getState().matches.length===1&&getState().selected.line===1);
      sample('night');
      check('new source',getState().saved.size===0&&getState().matches.length===11);
      $('advanced').click();
      const form=$('conditions');
      form.elements.start.value='23:59:59';form.elements.end.value='00:00:01';
      form.requestSubmit();
      check('midnight',getState().matches.length===4);
      check('preserve duplicate',getState().matches[2].raw===getState().matches[3].raw);
      $('reset').click();$('levels').querySelector('[data-level="?"]').click();
      check('unparsed retained',getState().matches[0]?.raw==='    at syncBatch()');
      const raw='<b data-decoy>plain text</b>';
      load(raw,'text','paste');
      check('literal input',!document.querySelector('[data-decoy]')&&$('rows').textContent.includes(raw));
      const known=workbench.query(sampleText('night'),{levels:['W','E'],tag:'Queue',start:'23:59:59',end:'00:00:01'});
      check('shared interface',known.matched===3);
      check('single-letter tag',workbench.query('11:22:33 10-11 I org.demo E crashed',{levels:['E']}).matched===1);
      return {ok:true,checks,provider:workbench.metadata,initialRecords:first.source.total};
    }catch(e){return {ok:false,error:String(e),checks}}
    finally{sample('album');$('notice').hidden=true}
  };
}

return {installTests};
})();
const m0=(()=>{
const {createWorkbench, LIMITS} = m1;
const {sampleText} = m5;
const {makeScale, countBins, clock} = m6;
const {drawIcon} = m7;
const {setupPlot} = m8;
const {installTests} = m9;

const $=id=>document.getElementById(id);
const elem=(tag,cls='',value='')=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=value;
  return node;
};
function button(label,cls,graphic){
  const n=elem('button',cls); n.type='button';
  n.title=label; n.setAttribute('aria-label',label);
  if(graphic)n.append(drawIcon(graphic));
  return n;
}
const levels={D:'调试',I:'信息',W:'警告',E:'错误',F:'致命','?':'未识别'};
const fields={tag:'标签',pid:'PID',tid:'TID',domain:'域',exclude:'排除',start:'起始',end:'结束'};
const classFor=level=>'lev-'+(level==='?'?'U':level);
const flag=value=>elem('span','flag '+classFor(value),value);
const padCount=n=>n.toLocaleString('zh-CN');
const workbench=createWorkbench();
const mobile=window.matchMedia('(max-width:990px)');
const body=$('table-body'), rows=$('rows'),form=$('conditions');
const levelIds=['all',...Object.keys(levels)];
const srcNames={album:'相册冷启动.log',night:'跨日同步.log',paste:'粘贴文本',empty:'选择日志'};
const pressed=(node,value)=>node.setAttribute('aria-pressed',String(value));
let toastTimer,searchTimer,seq=0,selected=null,h=38;
let source,scale,indexOfLine,matches=[],saved=new Set(),condition={},filterLevels=[],onlySaved=false,exact=false;
let visibleDetail=!mobile.matches;

document.querySelectorAll('[data-icon]').forEach(n=>n.append(drawIcon(n.dataset.icon)));
const appVersion=document.querySelector('meta[name="niika-version"]').content;
const providerVersion=document.querySelector('meta[name="hilog-version"]').content;
if(workbench.metadata.version!==providerVersion){
  $('notice').textContent='组件版本与构建记录不一致，请恢复上一构建。';
  $('notice').classList.add('bad');$('notice').hidden=false;
  throw new Error('版本不一致');
}
$('ver').textContent='v'+appVersion;
$('info-version').textContent='Niika '+appVersion+'　HiLog '+providerVersion+'　SDK '+workbench.metadata.sdk;

function announce(text,bad=false){
  clearTimeout(toastTimer);
  $('notice').textContent=text; $('notice').classList.toggle('bad',bad);
  $('notice').hidden=false;
  toastTimer=setTimeout(()=>{$('notice').hidden=true},bad?6500:2500);
}
function setAdvanced(show){
  form.hidden=!show;
  $('advanced').setAttribute('aria-expanded',String(show));
  $('field-error').hidden=true;
  if(show)for(const field in fields) form.elements[field].value=condition[field]||'';
}
function setMenu(show){
  $('sources').hidden=!show;
  $('source').setAttribute('aria-expanded',String(show));
}
function changeDetails(show){
  visibleDetail=show;
  $('inspector').hidden=!show;
  $('show-detail').hidden=show;
  if(show)renderDetail();else $('detail-body').replaceChildren();
}
function highlight(node,text){
  // Never parse user input as HTML. Only the visible prefix is highlighted.
  const preview=text.length>720 ? text.slice(0,720)+'…' : text;
  const term=$('query').value;
  if(!term){node.textContent=preview; return}
  const at=exact?preview.indexOf(term):preview.toLowerCase().indexOf(term.toLowerCase());
  if(at===-1){node.textContent=preview;return}
  node.append(preview.slice(0,at),elem('mark','',preview.slice(at,at+term.length)),preview.slice(at+term.length));
}

function markButton(row){
  const active=saved.has(row.line);
  const btn=button((active?'取消标记':'标记')+'第 '+row.line+' 行','star'+(active?' on':''),'bookmark');
  btn.dataset.save=String(row.line);
  pressed(btn,active);return btn;
}
function toggleMark(line){
  if(saved.has(line)) saved.delete(line); else saved.add(line);
  if(onlySaved){filter();return}
  $('bookmark-count').textContent=String(saved.size);
  renderRows();renderDetail();
}
function renderRows(){
  const top=Math.max(0,Math.floor(body.scrollTop/h)-5);
  const end=Math.min(matches.length,top+Math.ceil(body.clientHeight/h)+12);
  const list=document.createDocumentFragment();
  for(let i=top;i<end;i++){
    const r=matches[i],n=elem('div','cols log-row '+classFor(r.level)+(r===selected?' active':''));
    n.dataset.index=String(i);
    n.setAttribute('role','row');
    n.setAttribute('aria-selected',String(r===selected));
    n.setAttribute('aria-rowindex',String(i+1));
    const tag=elem('span','tag'),message=elem('span','message');
    highlight(tag,r.tag||'—');highlight(message,r.message);
    const star=markButton(r);star.tabIndex=-1;
    n.append(star,elem('time','',r.time.slice(0,12)||'—'),flag(r.level),elem('span','cell pid-col',r.pid||'—'),tag,message);
    for (const cell of [...n.children].slice(1))cell.setAttribute('role','gridcell');
    list.append(n);
  }
  rows.style.transform='translateY('+top*h+'px)';
  rows.setAttribute('aria-rowcount',String(matches.length));
  rows.replaceChildren(list);
}
function scrollToSelection(){
  const i=matches.indexOf(selected);
  if(i<0)return;
  const top=i*h;
  if(top<body.scrollTop)body.scrollTop=top;
  else if(top+h>body.scrollTop+body.clientHeight)body.scrollTop=Math.max(0,top+h-body.clientHeight);
}
function select(i,open=true){
  if(i<0||i>=matches.length)return;
  selected=matches[i];
  if(open&&!visibleDetail)changeDetails(true);
  scrollToSelection();renderRows();renderDetail();chart.point(selected);
}
function move(delta){
  const i=matches.indexOf(selected);
  if(i>=0)select(i+delta,false);
}
function quickFilter(key,value){
  condition={...condition,[key]:value};
  setAdvanced(false);
  if(mobile.matches)changeDetails(false);
  filter();
}
function renderDetail(){
  const d=$('detail-body');
  const r=selected,i=matches.indexOf(r);
  $('back').disabled=i<=0;$('next').disabled=i<0||i+1>=matches.length;
  if(!visibleDetail)return;
  d.replaceChildren();d.scrollTop=0;
  if(!r){d.append(elem('div','empty','暂无选中行'));return}
  const hero=elem('div','hero');
  const chip=flag(r.level);chip.textContent=r.level+' · '+levels[r.level];
  hero.append(chip,elem('span','snip',r.time||'无时间戳'),elem('span','', '第 '+r.line+' 行'),elem('span','stretch'),markButton(r));
  const quick=elem('div','quick');
  for(const k of ['tag','pid','tid','domain']){
    if(!r[k])continue;
    const b=button('仅看'+fields[k]+' '+r[k],'');
    b.append(fields[k],elem('b','',r[k]));
    b.onclick=()=>quickFilter(k,r[k]);
    quick.append(b);
  }
  const headline=elem('h3','detail-title',r.tag||'未识别的日志行');
  const message=elem('div','detail-message',r.message||'（空消息）');
  const cap=elem('div','caption','原始日志');
  const copy=button('复制当前行原文','tiny','copy');
  const raw=elem('pre','raw',r.raw);
  copy.onclick=async()=>{
    try { await navigator.clipboard.writeText(r.raw);announce('已复制这条日志的原文'); }
    catch(error) {
      if(selected!==r)return;
      const range=document.createRange();range.selectNodeContents(raw);
      const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
      announce('已选中原文，请按 Ctrl+C 复制');
    }
  };
  cap.append(copy);
  const neighbors=elem('div','context-rows');
  const pos=indexOfLine.get(r.line);
  for(const x of source.records.slice(Math.max(0,pos-2),pos+3)){
    const item=elem('div','context-row'+(r===x?' active':''));
    const text=elem('span','smsg',x.message.slice(0,512));text.title=x.raw.slice(0,1000);
    item.append(elem('span','snip',x.line),flag(x.level),text);neighbors.append(item);
  }
  const ct=elem('div','context-title','相邻日志');ct.append(elem('span','','原文件顺序'));
  d.append(hero,headline,message,quick,cap,raw,ct,neighbors);
}
const chart=setupPlot({$,elem,button,clock,countBins,onRange:(start,end)=>{
  condition={...condition,start,end};setAdvanced(false);filter();
}});

function renderLevels(){
  const stats=new Map();
  for(const r of source.records)stats.set(r.level,(stats.get(r.level)||0)+1);
  const group=$('levels');group.replaceChildren();
  for(const l of levelIds){
    if(l==='?'&&!stats.get('?'))continue;
    const all=l==='all',label=all?'全部':levels[l],total=all?source.total:stats.get(l)||0;
    const b=button(label+' · '+total+' 条'+(all?'':'，可多选'),all?'':classFor(l));
    b.dataset.level=l;
    if(!all)b.append(elem('span','swatch'),elem('b','',l));
    b.append(elem('span','leveltext',label),elem('small','',padCount(total)));
    group.append(b);
  }
}
function updateChips(){
  $('levels').querySelectorAll('button').forEach(b=>{
    pressed(b,filterLevels.length?filterLevels.includes(b.dataset.level):b.dataset.level==='all');
  });
  pressed($('case'),exact);
  pressed($('bookmarks'),onlySaved);
  $('bookmark-count').textContent=String(saved.size);
  const count=Object.keys(condition).length;
  const f=$('filters');f.replaceChildren();
  for(const [k,value] of Object.entries(condition)){
    const x=button('移除'+fields[k]+'筛选','');
    x.append(elem('span','',fields[k]+' '+value),drawIcon('close'));
    x.onclick=()=>{delete condition[k];setAdvanced(false);filter()};
    f.append(x);
  }
  f.hidden=count===0;
  $('filter-count').hidden=!count;$('filter-count').textContent=count;
  $('clear-query').hidden=!$('query').value;
  $('reset').disabled=!count&&!onlySaved&&!filterLevels.length&&!exact&&!$('query').value;
}
function filter(scroll=true){
  clearTimeout(searchTimer);
  let list=source.filter({...condition,levels:filterLevels,text:$('query').value,caseSensitive:exact}).records;
  if(onlySaved)list=list.filter(r=>saved.has(r.line));
  matches=list;
  if(!matches.includes(selected))selected=matches[0]||null;
  updateChips();
  if(scroll)body.scrollTop=0;
  if(scroll&&matches.indexOf(selected)>Math.max(1,Math.floor(body.clientHeight/h)-1))selected=matches[0];
  $('matches').textContent=padCount(matches.length)+' / '+padCount(source.total)+' 条';
  $('spacer').style.height=h*matches.length+'px';
  $('no-match').hidden=matches.length>0;
  $('empty-title').textContent=!source.total?'还没有日志':onlySaved&&!saved.size?'还没有标记。点击行首的书签或按 B。':'没有符合条件的日志';
  $('recover').textContent=source.total?'重置筛选':'打开日志';
  renderRows();renderDetail();chart.render(scale,matches,selected);
}
function reset(){
  condition={};filterLevels=[];exact=false;onlySaved=false;$('query').value='';
  form.reset();
  setAdvanced(false);filter();
}

function load(text,name,kind,initial){
  const doc=workbench.load(text);
  if(kind!=='empty'&&!doc.total)throw new Error('没有可显示的日志，请检查文件内容');
  const newScale=makeScale(doc.records);
  source=doc;scale=newScale;saved=new Set();
  $('detail-body').replaceChildren();
  $('notice').hidden=true;
  indexOfLine=new Map(doc.records.map((r,j)=>[r.line,j]));
  selected=doc.records.find(r=>r.line===initial)||doc.records[0]||null;
  visibleDetail=!mobile.matches;$('inspector').hidden=!visibleDetail;$('show-detail').hidden=visibleDetail;
  $('source-name').textContent=name;$('source').title=name+' · 切换数据源';
  $('source-badge').textContent=kind==='file'?'本地':kind==='paste'?'剪贴文本':'样例';
  $('source-badge').hidden=kind==='empty';
  $('source-status').textContent=source.total?'共 '+padCount(doc.total)+' 行　已解析 '+padCount(doc.total-doc.unparsed)+' 行':'未打开日志';
  $('unparsed').hidden=!doc.unparsed;$('unparsed').textContent='未识别 '+padCount(doc.unparsed)+' 行';
  for(const [k,ident] of [['tag','known-tags'],['pid','known-pids'],['tid','known-tids'],['domain','known-domains']]){
    const options=new Set();
    for(const r of doc.records){if(r[k]&&r[k].length<=96)options.add(r[k]); if(options.size>=400)break}
    $(ident).replaceChildren(...[...options].sort().map(v=>{const o=elem('option');o.value=v;return o}));
  }
  setMenu(false);renderLevels();reset();
  if(initial&&doc.records.some(r=>r.line===initial))select(doc.records.findIndex(r=>r.line===initial),false);
  if(doc.total&&doc.total===doc.unparsed)announce('未识别 HiLog 字段，已保留全部原文，可按文本查找。');
}
function sample(name){seq++;load(sampleText(name),srcNames[name],name,name==='album'?7:6)}
function clearData(){seq++;load('',srcNames.empty,'empty')}
async function openInput(file){
  if(!file)return;
  const ticket=++seq;
  try{
    if(!/\\.(txt|log)$/i.test(file.name))throw new Error('请选择 .txt 或 .log 纯文本');
    if(file.size>LIMITS.bytes)throw new Error('文件超过 16 MiB，请先拆分再打开');
    const data=await file.arrayBuffer();
    if(ticket!==seq)return;
    let input;
    try { input=new TextDecoder('utf-8',{fatal:true}).decode(data); }
    catch (error) { throw new Error('无法读取 UTF-8 文本，请先转换文件编码'); }
    load(input,file.name,'file');
  }catch(error){if(ticket===seq)announce(error.message||'无法打开文件，原视图已保留',true)}
}
function toggleMenu(){setMenu($('sources').hidden)}
$('source').onclick=toggleMenu;
$('sources').querySelectorAll('[data-sample]').forEach(b=>b.onclick=()=>sample(b.dataset.sample));
$('empty-file').onclick=clearData;
document.addEventListener('click',e=>{
  if(!e.target.closest('.source-wrap'))setMenu(false);
  if(visibleDetail&&mobile.matches&&!e.target.closest('#inspector,#show-detail,.log-row,dialog')&&e.target.isConnected)changeDetails(false);
});
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';openInput(f)};
$('paste').onclick=()=>{$('paste-error').hidden=true;$('paste-dialog').showModal();$('pasted').focus()};
$('paste-dialog').onclose=()=>{$('pasted').value=''};
$('load-paste').onclick=()=>{
  try{seq++;load($('pasted').value,srcNames.paste,'paste');$('paste-dialog').close()}
  catch(e){$('paste-error').hidden=false;$('paste-error').textContent=e.message}
};
$('about').onclick=$('help').onclick=()=>$('help-dialog').showModal();
document.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('query').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>filter(),source.total>15000?160:55)};
$('case').onclick=()=>{exact=!exact;filter()};
$('clear-query').onclick=()=>{$('query').value='';filter();$('query').focus()};
$('bookmarks').onclick=()=>{onlySaved=!onlySaved;filter()};
$('advanced').onclick=()=>setAdvanced(form.hidden);
$('reset').onclick=reset;
$('recover').onclick=()=>source.total?reset():$('file').click();
form.onsubmit=e=>{
  e.preventDefault();
  const next={};
  for(const k in fields){
    const value=form.elements[k].value;
    const term=(k==='exclude'||k==='tag')?value:value.trim();
    if(term)next[k]=term;
  }
  try{source.filter(next)}
  catch(error){$('field-error').textContent=error.message;$('field-error').hidden=false;return}
  condition=next;setAdvanced(false);filter();
};
$('clear-fields').onclick=()=>{condition={};setAdvanced(false);filter()};
$('levels').onclick=e=>{
  const l=e.target.closest('[data-level]')?.dataset.level;
  if(!l)return;
  if(l==='all')filterLevels=[];
  else if(filterLevels.includes(l))filterLevels=filterLevels.filter(x=>x!==l);
  else filterLevels.push(l);
  if(['D','I','W','E','F'].every(x=>filterLevels.includes(x)))filterLevels=[];
  filter();
};
$('back').onclick=()=>move(-1);$('next').onclick=()=>move(1);
$('close-detail').onclick=()=>{changeDetails(false);body.focus()};
$('show-detail').onclick=()=>changeDetails(true);
for(const host of [rows,$('detail-body')]){
  host.onclick=e=>{
    const star=e.target.closest('[data-save]');
    if(star){toggleMark(+star.dataset.save);return}
    const row=e.target.closest('.log-row');
    if(row){body.focus({preventScroll:true});select(+row.dataset.index)}
  };
}
rows.setAttribute('role','grid');
rows.setAttribute('aria-label','原始日志匹配结果');
body.addEventListener('scroll',renderRows,{passive:true});
mobile.addEventListener('change',()=>changeDetails(!mobile.matches));
function resize(){
  h=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--row'))||38;
  $('spacer').style.height=h*matches.length+'px';
  renderRows();
  chart.resize();
}
new ResizeObserver(resize).observe(body);
document.addEventListener('keydown',e=>{
  if(e.isComposing||document.querySelector('dialog[open]'))return;
  if((e.ctrlKey||e.metaKey)&&['o','f'].includes(e.key.toLowerCase())){
    e.preventDefault();
    if(e.key.toLowerCase()==='f'){$('query').focus();$('query').select()}else $('file').click();
    return;
  }
  if(e.key==='Escape'){
    if(!$('sources').hidden)setMenu(false);
    else if(!form.hidden)setAdvanced(false);
    else if(visibleDetail)changeDetails(false);
    return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,#plot'))return;
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(e.key==='ArrowUp'?-1:1)}
  if(e.key.toLowerCase()==='b'&&selected){e.preventDefault();toggleMark(selected.line)}
});
resize();sample('album');
installTests({ $, workbench, sampleText, load, sample, filter, getState:()=>({source,matches,selected,scale,saved}) });

return {};
})();
})();
if(window.name==='pg-hilog-check' && window.parent!==window){
 const r=window.niikaSelfTest();
 window.parent.postMessage({type:'pg-hilog-check',ok:r.ok===true,count:r.checks?.length||0,records:r.initialRecords||0},'*');
}
<\/script>
</body>
</html>
`, style: { display: "block", width: "100%", border: 0, minHeight: 0, flex: 1 } })
        );
      }
      return { inject: ["slots"], apply(ctx) {
        ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: "pg-hilog" }, Logs));
        ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({ name: "sidebar.panellist", id: "pg-hilog", order: -11, label: "HiLog 工作台" }, Icon));
      } };
    }
  });
})();
