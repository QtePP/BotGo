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

export function sampleText(name = 'album') {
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
  ].join('\n');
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
  return lines.join('\n');
}
