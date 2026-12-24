export const build='0.2.1';
export const pages={agent:'SuperAgent',overview:'交付概览',todos:'我的待办',portals:'快捷入口',studio:'原型工坊',cases:'案例回流',ops:'运行中心'};
export const stages={discover:'澄清与原型',design:'方案设计',build:'开发实现',verify:'测试验证',release:'交付回看'};
export const stageKeys=Object.keys(stages);
export const owners=['林然','顾川','李沐','沈越','高远','陈欣','宋宁'];
export const names=['支付业务','钱包','风控','服务分发','公共','游戏推荐','元服务','内容分发'];
export const labels={attention:'待我处理',waiting:'等待协作',active:'执行中',done:'已完成'};
const samples=[
  [251,5,'游戏推荐 · 首发卡片',0,0,'attention','选定首发卡片原型','从预告到开服，卡片在原位变更。确认从详情返回时的曝光规则，避免重复上报。',['预告状态预留首发时间','开放后才能直达目标游戏','返回同一次展示不重复计数']],
  [247,0,'支付结果页 · 券后价展示',1,1,'attention','确认券后价默认方案','优惠总额应清晰可见，金额计算保持不变。',['支付页和账单展示一致','默认折叠多张优惠券','仅改变展示方式']],
  [248,3,'负一屏通勤卡 · 弱网缓存',3,3,'attention','复核缓存失效边界','弱网时允许看最近的线路，过期后给出清晰的更新时间。',['离线显示最近缓存时间','超时提示主动刷新','重连后不重复触发更新']],
  [245,1,'钱包 · 余额变动通知去重',2,1,'waiting','等待云侧幂等回执'],
  [236,1,'乘车码 · 离线补登',4,2,'done','演练回看已归档'],
  [252,6,'元服务 · 免安装直达',1,4,'active','拆分失败与重试检查点','明确入口、目标和本次尝试编号。仅展示方案，未接入交易服务。',['入口来源可追溯','兜底页不计入到达','每次重试有独立回执']],
  [253,7,'资讯卡片 · 曝光去重',3,3,'waiting','等待展示实例回执','按展示实例核验曝光，区分卡位重报和漏报。',['同一内容不同位置分别计数','同一实例重复曝光要告警','窗口不完整不能判通过']],
  [243,2,'异地登录 · 二次确认',0,4,'active','对照分级提醒原型'],
  [242,3,'服务分发 · 首屏预加载',2,2,'active','联调首屏关键路径'],
  [246,4,'通用组件 · 深色外观',4,0,'done','收集视觉回归记录'],
  [241,0,'退款重试 · 一次入账',3,3,'active','核对两次尝试的流水编号'],
  [240,0,'支付结果页 · 优惠失败原因',1,1,'active','拆分异常反馈口径'],
  [244,5,'游戏推荐 · 离线兜底',2,2,'active','核对离线状态切换'],
  [239,7,'资讯频道 · 稍后阅读',0,6,'active','确认列表状态'],
  [238,6,'元服务 · 入口折叠',4,4,'done','提交本次回看'],
  [237,7,'推荐理由 · 可解释文案',0,0,'active','整理文案方案'],
  [235,5,'首发预约 · 到期提醒',1,3,'active','整理通知策略'],
  [234,4,'消息中心 · 已读同步',2,1,'active','比对多端游标'],
  [233,3,'负一屏 · 轻量刷新',3,2,'active','复核点击到达顺序'],
  [232,1,'账单导出 · 周期筛选',4,5,'done','演练归档完成'],
  [231,6,'扫一扫 · 快捷入口',0,5,'active','核对入口排序'],
  [230,7,'新鲜内容 · 刷新提示',1,2,'active','界定差量接口'],
  [229,2,'风险提醒 · 异常设备',2,4,'waiting','等待异常状态定义'],
  [228,4,'无障碍 · 焦点顺序',3,6,'active','核对屏幕阅读顺序'],
  [227,0,'收银台 · 小额提醒',4,1,'done','回看体验指标'],
  [226,1,'银行卡 · 卡片排序',0,0,'active','收集拖动交互意见'],
  [225,4,'通用搜索 · 联想排序',1,2,'active','列出排序边界'],
  [224,3,'城市服务 · 入口管理',2,5,'active','端侧实现入口配置'],
  [223,7,'热点资讯 · 订阅提醒',3,6,'active','切换账号回归'],
  [222,5,'游戏专区 · 恢复浏览',4,3,'done','归档回归记录'],
  [221,0,'优惠券 · 可用状态',0,0,'active','梳理规则优先级'],
  [220,2,'登录验证 · 状态提示',1,4,'active','拆解安全校验接口'],
  [219,6,'元服务 · 搜索直达',2,1,'active','联调查询接口'],
  [218,5,'首发榜单 · 排名变化',3,3,'active','核验排序变化'],
  [217,3,'生活服务 · 最近使用',4,5,'done','查看版本反馈'],
  [216,2,'设备管理 · 信任时效',0,4,'active','明确有效时间范围'],
  [215,1,'权益中心 · 批次展示',1,3,'active','定义发放批次'],
  [214,4,'本地缓存 · 定期清理',2,1,'active','校准清理周期'],
  [213,0,'支付消息 · 重试窗口',3,2,'waiting','等待异步回执'],
  [212,7,'文章详情 · 字体适配',4,0,'done','复核展示效果'],
  [211,4,'快捷操作 · 多窗口',0,5,'active','整理窗口使用场景'],
  [210,5,'游戏详情 · 用户偏好',1,6,'active','明确偏好范围'],
  [209,7,'资讯流 · 断点恢复',2,3,'active','处理游标回退'],
  [208,2,'异常提醒 · 多次点击',3,4,'active','重复操作回归'],
  [207,6,'元服务 · 入口收藏',4,1,'done','查看归档记录'],
  [206,3,'服务搜索 · 最近记录',0,2,'active','审阅交互细节'],
  [205,1,'账户提醒 · 显示偏好',1,4,'active','制定偏好同步方案'],
  [204,0,'支付凭证 · 分享预览',2,3,'active','脱敏内容检查'],
  [203,6,'元服务 · 启动过渡',3,0,'active','首帧体验验证'],
  [202,4,'跨端组件 · 图标规范',4,5,'done','完成视觉对照'],
  [201,5,'新游订阅 · 游戏筛选',2,6,'active','核对筛选条件']
];
export function item(id,business,title,stage,owner,health,next,summary,criteria){
  return {
    id:'PG-'+id,business:names[business],title,stage:stageKeys[stage],owner:owners[owner],health,next,
    summary:summary||'围绕「'+title+'」核对业务入口、端云状态和异常路径。',
    criteria:criteria||['主流程可在目标版本复现','异常路径保留可恢复提示','关联回执与需求版本一致'],
    source:id===243?'本地创建':'DevOps 样例',sessionId:'',
    version:({251:'v3.0',252:'v2.3',253:'v2.2',247:'v1.8',248:'v2.2'})[id]||['v2.3','v2.2','v1.8','v3.0'][id%4],
    modified:'初始样例',notes:[],
  };
}
export function seed(){return {schema:1,items:samples.map(row=>item(...row)),tasks:[],activities:[],personal:'',options:{},bookmarks:{}}}
export function inbound(){return [
  item(250,0,'支付结果页 · 发票入口优化',1,1,'active','准备需求说明书'),
  item(249,7,'内容推荐 · 首次订阅引导',0,0,'active','整理偏好样例'),
  item(200,5,'游戏中心 · 首发合集',2,2,'active','确认合集样式'),
]}
export function heading(row){
 return row.health==='attention'?({251:'待选原型',247:'待定方案',248:'待复核'})[Number(row.id.slice(3))]||'待我处理':labels[row.health];
}
export function addNote(state,r,note){
 const at=new Date().toISOString();r.modified=at;
 if(!Array.isArray(r.notes))r.notes=[];
 r.notes.unshift({at,note});r.notes=r.notes.slice(0,50);
 state.activities.unshift({id:r.id,title:r.title,note,at});state.activities=state.activities.slice(0,100)
}
export function newId(state){
 return 'PG-'+(Math.max(...[...state.items,...inbound()].map(x=>Number(x.id.slice(3))).filter(Number.isFinite))+1)
}
export function filtered(state,filter={}){
 const search=(filter.search||'').toLocaleLowerCase().trim();
 return state.items.filter(r=>(!filter.business||filter.business===r.business)&&(!filter.version||filter.version===r.version)&&
   (!filter.focus||r.health==='attention')&&(!search||[r.id,r.title,r.next,r.owner,r.business,r.source].some(x=>String(x).toLocaleLowerCase().includes(search))));
}
