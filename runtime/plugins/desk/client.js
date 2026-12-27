(() => {
  // ui/data.mjs
  var pages = { agent: "SuperAgent", overview: "交付概览", todos: "我的待办", portals: "快捷入口", studio: "原型工坊", cases: "案例回流", ops: "运行中心" };
  var stages = { discover: "澄清与原型", design: "方案设计", build: "开发实现", verify: "测试验证", release: "交付回看" };
  var stageKeys = Object.keys(stages);
  var owners = ["林然", "顾川", "李沐", "沈越", "高远", "陈欣", "宋宁"];
  var names = ["支付业务", "钱包", "风控", "服务分发", "公共", "游戏推荐", "元服务", "内容分发"];
  var labels = { attention: "待我处理", waiting: "等待协作", active: "执行中", done: "已完成" };
  var samples = [
    [251, 5, "游戏推荐 · 首发卡片", 0, 0, "attention", "选定首发卡片原型", "从预告到开服，卡片在原位变更。确认从详情返回时的曝光规则，避免重复上报。", ["预告状态预留首发时间", "开放后才能直达目标游戏", "返回同一次展示不重复计数"]],
    [247, 0, "支付结果页 · 券后价展示", 1, 1, "attention", "确认券后价默认方案", "优惠总额应清晰可见，金额计算保持不变。", ["支付页和账单展示一致", "默认折叠多张优惠券", "仅改变展示方式"]],
    [248, 3, "负一屏通勤卡 · 弱网缓存", 3, 3, "attention", "复核缓存失效边界", "弱网时允许看最近的线路，过期后给出清晰的更新时间。", ["离线显示最近缓存时间", "超时提示主动刷新", "重连后不重复触发更新"]],
    [245, 1, "钱包 · 余额变动通知去重", 2, 1, "waiting", "等待云侧幂等回执"],
    [236, 1, "乘车码 · 离线补登", 4, 2, "done", "演练回看已归档"],
    [252, 6, "元服务 · 免安装直达", 1, 4, "active", "拆分失败与重试检查点", "明确入口、目标和本次尝试编号。仅展示方案，未接入交易服务。", ["入口来源可追溯", "兜底页不计入到达", "每次重试有独立回执"]],
    [253, 7, "资讯卡片 · 曝光去重", 3, 3, "waiting", "等待展示实例回执", "按展示实例核验曝光，区分卡位重报和漏报。", ["同一内容不同位置分别计数", "同一实例重复曝光要告警", "窗口不完整不能判通过"]],
    [243, 2, "异地登录 · 二次确认", 0, 4, "active", "对照分级提醒原型"],
    [242, 3, "服务分发 · 首屏预加载", 2, 2, "active", "联调首屏关键路径"],
    [246, 4, "通用组件 · 深色外观", 4, 0, "done", "收集视觉回归记录"],
    [241, 0, "退款重试 · 一次入账", 3, 3, "active", "核对两次尝试的流水编号"],
    [240, 0, "支付结果页 · 优惠失败原因", 1, 1, "active", "拆分异常反馈口径"],
    [244, 5, "游戏推荐 · 离线兜底", 2, 2, "active", "核对离线状态切换"],
    [239, 7, "资讯频道 · 稍后阅读", 0, 6, "active", "确认列表状态"],
    [238, 6, "元服务 · 入口折叠", 4, 4, "done", "提交本次回看"],
    [237, 7, "推荐理由 · 可解释文案", 0, 0, "active", "整理文案方案"],
    [235, 5, "首发预约 · 到期提醒", 1, 3, "active", "整理通知策略"],
    [234, 4, "消息中心 · 已读同步", 2, 1, "active", "比对多端游标"],
    [233, 3, "负一屏 · 轻量刷新", 3, 2, "active", "复核点击到达顺序"],
    [232, 1, "账单导出 · 周期筛选", 4, 5, "done", "演练归档完成"],
    [231, 6, "扫一扫 · 快捷入口", 0, 5, "active", "核对入口排序"],
    [230, 7, "新鲜内容 · 刷新提示", 1, 2, "active", "界定差量接口"],
    [229, 2, "风险提醒 · 异常设备", 2, 4, "waiting", "等待异常状态定义"],
    [228, 4, "无障碍 · 焦点顺序", 3, 6, "active", "核对屏幕阅读顺序"],
    [227, 0, "收银台 · 小额提醒", 4, 1, "done", "回看体验指标"],
    [226, 1, "银行卡 · 卡片排序", 0, 0, "active", "收集拖动交互意见"],
    [225, 4, "通用搜索 · 联想排序", 1, 2, "active", "列出排序边界"],
    [224, 3, "城市服务 · 入口管理", 2, 5, "active", "端侧实现入口配置"],
    [223, 7, "热点资讯 · 订阅提醒", 3, 6, "active", "切换账号回归"],
    [222, 5, "游戏专区 · 恢复浏览", 4, 3, "done", "归档回归记录"],
    [221, 0, "优惠券 · 可用状态", 0, 0, "active", "梳理规则优先级"],
    [220, 2, "登录验证 · 状态提示", 1, 4, "active", "拆解安全校验接口"],
    [219, 6, "元服务 · 搜索直达", 2, 1, "active", "联调查询接口"],
    [218, 5, "首发榜单 · 排名变化", 3, 3, "active", "核验排序变化"],
    [217, 3, "生活服务 · 最近使用", 4, 5, "done", "查看版本反馈"],
    [216, 2, "设备管理 · 信任时效", 0, 4, "active", "明确有效时间范围"],
    [215, 1, "权益中心 · 批次展示", 1, 3, "active", "定义发放批次"],
    [214, 4, "本地缓存 · 定期清理", 2, 1, "active", "校准清理周期"],
    [213, 0, "支付消息 · 重试窗口", 3, 2, "waiting", "等待异步回执"],
    [212, 7, "文章详情 · 字体适配", 4, 0, "done", "复核展示效果"],
    [211, 4, "快捷操作 · 多窗口", 0, 5, "active", "整理窗口使用场景"],
    [210, 5, "游戏详情 · 用户偏好", 1, 6, "active", "明确偏好范围"],
    [209, 7, "资讯流 · 断点恢复", 2, 3, "active", "处理游标回退"],
    [208, 2, "异常提醒 · 多次点击", 3, 4, "active", "重复操作回归"],
    [207, 6, "元服务 · 入口收藏", 4, 1, "done", "查看归档记录"],
    [206, 3, "服务搜索 · 最近记录", 0, 2, "active", "审阅交互细节"],
    [205, 1, "账户提醒 · 显示偏好", 1, 4, "active", "制定偏好同步方案"],
    [204, 0, "支付凭证 · 分享预览", 2, 3, "active", "脱敏内容检查"],
    [203, 6, "元服务 · 启动过渡", 3, 0, "active", "首帧体验验证"],
    [202, 4, "跨端组件 · 图标规范", 4, 5, "done", "完成视觉对照"],
    [201, 5, "新游订阅 · 游戏筛选", 2, 6, "active", "核对筛选条件"]
  ];
  function item(id, business, title, stage, owner, health, next, summary, criteria) {
    return {
      id: "PG-" + id,
      business: names[business],
      title,
      stage: stageKeys[stage],
      owner: owners[owner],
      health,
      next,
      summary: summary || "围绕「" + title + "」核对业务入口、端云状态和异常路径。",
      criteria: criteria || ["主流程可在目标版本复现", "异常路径保留可恢复提示", "关联回执与需求版本一致"],
      source: id === 243 ? "本地创建" : "DevOps 样例",
      sessionId: "",
      version: { 251: "v3.0", 252: "v2.3", 253: "v2.2", 247: "v1.8", 248: "v2.2" }[id] || ["v2.3", "v2.2", "v1.8", "v3.0"][id % 4],
      modified: "初始样例",
      notes: []
    };
  }
  function seed() {
    return { schema: 1, items: samples.map((row) => item(...row)), tasks: [], activities: [], personal: "", options: {}, bookmarks: {} };
  }
  function inbound() {
    return [
      item(250, 0, "支付结果页 · 发票入口优化", 1, 1, "active", "准备需求说明书"),
      item(249, 7, "内容推荐 · 首次订阅引导", 0, 0, "active", "整理偏好样例"),
      item(200, 5, "游戏中心 · 首发合集", 2, 2, "active", "确认合集样式")
    ];
  }
  function heading(row) {
    return row.health === "attention" ? { 251: "待选原型", 247: "待定方案", 248: "待复核" }[Number(row.id.slice(3))] || "待我处理" : labels[row.health];
  }
  function addNote(state, r, note) {
    const at = (/* @__PURE__ */ new Date()).toISOString();
    r.modified = at;
    if (!Array.isArray(r.notes)) r.notes = [];
    r.notes.unshift({ at, note });
    r.notes = r.notes.slice(0, 50);
    state.activities.unshift({ id: r.id, title: r.title, note, at });
    state.activities = state.activities.slice(0, 100);
  }
  function newId(state) {
    return "PG-" + (Math.max(...[...state.items, ...inbound()].map((x) => Number(x.id.slice(3))).filter(Number.isFinite)) + 1);
  }
  function filtered(state, filter = {}) {
    const search2 = (filter.search || "").toLocaleLowerCase().trim();
    return state.items.filter((r) => (!filter.business || filter.business === r.business) && (!filter.version || filter.version === r.version) && (!filter.focus || r.health === "attention") && (!search2 || [r.id, r.title, r.next, r.owner, r.business, r.source].some((x) => String(x).toLocaleLowerCase().includes(search2))));
  }

  // runtime/plugins/desk/reply.mjs
  var questions = [
    {
      id: "PG-251",
      subject: "详情返回曝光",
      ask: "从详情页返回推荐页时，原卡片是否需要重新上报曝光？",
      answer: "从详情页返回时，同一轮展示不重复上报曝光。"
    },
    {
      id: "PG-253",
      subject: "两个卡位计数",
      ask: "同一游戏同时出现在两个卡位时，曝光次数是否按卡位分别统计？",
      answer: "两个卡位分别统计，同时展示一次就计两次曝光。"
    }
  ];
  var peer = "demo-product-lin";
  var sharedQuestion = "林然你好，这个需求的卡片曝光规则按原方案执行，可以吗？";
  function questionText(question, version2, wording) {
    if (wording === "same") return sharedQuestion;
    return "林然你好，想确认一下 " + question.id + "（" + version2 + "）的口径。" + question.ask;
  }
  function answerText(question, wording) {
    return wording === "same" ? "可以" : question.answer;
  }
  function unique(rows) {
    return rows.length === 1 ? rows[0] : void 0;
  }
  var format = /^WL-[0-9]{3,12}$/;
  function currentQuestion(events, items, issueId) {
    const item2 = unique(items.filter((i) => i?.id === issueId));
    const question = questions.find((q) => q.id === issueId);
    const inactive = !item2 || item2.health === "done" || ["closed", "cancelled", "canceled"].includes(item2.status);
    const info3 = { item: item2, question, inactive };
    const sent = events.findLast((e) => e.kind === "question" && e.issue === issueId);
    if (!question || !item2 || !sent || sent.version !== item2.version || sent.sessionId !== (item2.sessionId || "") || sent.to !== peer || sent.ref !== "" || typeof sent.id !== "string" || !format.test(sent.id) || ![void 0, "specific", "same"].includes(sent.wording) || sent.text !== questionText(question, item2.version, sent.wording) || events.some((e) => e.kind === "reset" && e.ref === sent.id)) return info3;
    const closed = inactive || events.some((e) => e.kind === "close" && e.ref === sent.id);
    return { ...info3, sent, closed };
  }
  function matchesSession(sent, answer) {
    return answer.sessionId === sent.sessionId || sent.wording === void 0 && !Object.hasOwn(answer, "sessionId");
  }
  function matchedAnswer(relay, { sent, closed, question }) {
    if (!sent || closed) return;
    const { events } = relay;
    const answer = unique(events.filter((e) => e.route === "matched" && e.ref === sent.id));
    if (!answer || answer.kind !== "incoming" || events.indexOf(answer) <= events.indexOf(sent) || answer.from !== peer || answer.author !== "human" || answer.issue !== sent.issue || answer.version !== sent.version || !matchesSession(sent, answer) || answer.text !== answerText(question, sent.wording) || typeof answer.id !== "string" || !format.test(answer.id)) return;
    const occurrences = events.filter((e) => e.id === sent.id || e.id === answer.id);
    if (occurrences.length !== 2 || sent.id === answer.id || relay.backlog?.some((e) => e.id === sent.id || e.id === answer.id)) return;
    return answer;
  }
  function replyDraft(state, issueId) {
    const items = state?.items;
    const events = state?.relay?.events;
    if (!Array.isArray(items) || !Array.isArray(events)) return;
    const current = currentQuestion(events, items, issueId);
    const answer = matchedAnswer(state.relay, current);
    if (!answer) return;
    const { item: item2, question, sent } = current;
    const { sessionId, version: version2 } = item2;
    if (typeof sessionId !== "string" || !sessionId || sessionId.length > 180 || sessionId.trim() !== sessionId || typeof version2 !== "string" || !/^v[0-9]+(?:\.[0-9]+){0,3}$/.test(version2) || version2.length > 32 || items.some((i) => i !== item2 && i?.sessionId === sessionId) || state.personal === sessionId || state.studio?.cards?.some((c) => c.receiverSessionId === sessionId)) return;
    const resume = { source: peer, messageId: answer.id, questionId: sent.id, issueId, version: version2, sessionId };
    const text = [
      "以下是离线演练的合成材料，待本人核对。请仅整理影响，不执行审批或发送消息。",
      issueId + "（" + version2 + "）" + question.subject,
      "问题：" + (sent.wording === "same" ? sharedQuestion : question.ask),
      "林然的模拟回复（引用 " + sent.id + "，消息 " + answer.id + "）：" + answerText(question, sent.wording)
    ].join("\n");
    return { resume, text };
  }
  var resumeFields = ["source", "messageId", "questionId", "issueId", "version", "sessionId"];
  function matchesReply(resume, row) {
    return resume?.source === peer && !!row && Object.keys(resume).length === resumeFields.length && resumeFields.every((key2) => typeof resume[key2] === "string" && !!resume[key2] && row[key2] === resume[key2]);
  }

  // ui/icons.mjs
  var paths = {
    brand: "M5 20V4h8a4 4 0 0 1 0 8H9m4 0h1a4 4 0 0 1 0 8H9",
    home: "M3 10 12 3l9 7v10H3z M9 20v-6h6v6",
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    overview: "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M9 4v16M15 4v16",
    agent: "M12 3a10 10 0 0 0 9 9 10 10 0 0 0-9 9 10 10 0 0 0-9-9 10 10 0 0 0 9-9Z M19 2v5m-2.5-2.5h5",
    todos: "M9 5H6a2 2 0 0 0-2 2v13h16V7q0-2-2-2h-3M9 3h6v4H9z M8 13l3 3 5-6",
    ops: "M2 13h5l3-10 4 18 3-11 2 3h3",
    portals: "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4q-1 0-1-1V5q0-1 1-1Z M3 9h18M9 9v11",
    studio: "m4 15 11-11 5 5-11 11H4ZM13 6l5 5 M14 20h7",
    cases: "M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14",
    search: "M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 6 5 5",
    filter: "M3 5h18M6 12h12M10 19h4",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    right: "m9 6 6 6-6 6",
    down: "m6 9 6 6 6-6",
    close: "m6 6 12 12 M18 6 6 18",
    plus: "M12 4v16M4 12h16",
    check: "m4 12 5 5L20 6",
    clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
    bot: "M4 7h16v13H4zM12 3v4M8 12v2M16 12v2M2 11v4M22 11v4",
    play: "M6 3l15 9-15 9z",
    pause: "M7 4v16M17 4v16",
    refresh: "M4 10a8 8 0 0 1 14-3l2 3m0-5v5h-5M20 14A8 8 0 0 1 6 17l-2-3m0 5v-5h5",
    send: "m3 11 18-8-7 18-3-7z M11 14 21 3",
    monitor: "M2 4h20v13H2ZM12 17v4M7 21h10",
    server: "M3 4h18v6H3z M3 14h18v6H3z M6 7h2M6 17h2",
    copy: "M10 8h10v13H8V8z M4 15H3V3h12v2",
    file: "M5 2h9l5 5v15H5z M13 2v6h6M8 12h8M8 16h6",
    folder: "M2 6q0-2 2-2h5l3 3h8q2 0 2 2v10H2Z",
    star: "m12 3 2.9 6 6.6.9-4.8 4.7 1.2 6.4L12 18l-5.9 3 1.2-6.4-4.8-4.7L9.1 9Z",
    trash: "M4 7h16M7 7v14h10V7M9 3h6v4M10 11v6M14 11v6",
    phone: "M7 2h10a1 1 0 0 1 1 1v18H6V3q0-1 1-1M11 18h2",
    layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
    code: "m7 6-5 6 5 6m10-12 5 6-5 6M14 3l-4 18",
    link: "M9 14 15 8M8 9l3-3 2-2a5 5 0 0 1 7 7l-2 2M16 15l-5 5a5 5 0 1 1-7-7l2-2",
    shield: "M12 2 4 5v6q0 8 8 11 8-3 8-11V5zm-4 10 3 3 5-6",
    chart: "M4 20V9M12 20V4M20 20v-7",
    branch: "M6 8v8m2 0c0-6 10-1 10-8M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    log: "M3 4h18v16H3z M7 9l3 3-3 3m6 0h4",
    chat: "M4 17a8 8 0 0 1 4-14h8a8 8 0 0 1 0 16H8l-5 3zM8 9h8m-8 4h5",
    alert: "M12 3 2 20h20ZM12 9v4m0 3v.5",
    settings: "M3 7h5m5 0h8M3 17h10m5 0h3 M8 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
    user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0",
    pin: "M9 3h9l-2 6 3 5H5l3-5ZM12 14v7",
    download: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
    expand: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
    list: "M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13",
    focus: "M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3v.3",
    bolt: "M13 2 4 14h7l-1 8 10-12h-7z",
    circle: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z"
  };
  Object.assign(paths, { chevron: paths.right, spark: paths.agent, book: paths.cases, checklist: paths.todos });
  function drawPath(n) {
    return Object.hasOwn(paths, n) ? paths[n] : paths.circle;
  }
  function icon(n, size = 16) {
    return '<svg width="' + Number(size) + '" height="' + Number(size) + '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="' + drawPath(n) + '"/></svg>';
  }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  // modules/workspace.mjs
  var resourceGroups = [
    ["知识库", "book", "knowledge", [["cases", "已复核案例"], ["owl", "OWL 本体"]]],
    ["代码库", "code", "repos", [["arkts", "端侧 · ArkTS"], ["java", "云端 · Java"]]]
  ];
  var examples = {
    "PG-251": {
      client: "首发卡片按预约状态更新按钮，返回列表时保留原位置。",
      cloud: "核对游戏编号与预约状态。重复预约只产生一条记录。",
      normal: "从首发卡片进入详情，核对游戏编号，返回后核对列表位置。",
      edge: "连续点击两次，只能打开一个详情页。",
      branches: ["卡片展示", "预约与取消", "详情跳转", "返回位置"],
      api: ["查询首发卡片", "game.id", "GAME-17", "读取预约状态", "reservation.count", 1],
      plan: [
        ["进入推荐页", "home"],
        ["首发卡曝光", "show_card"],
        ["点击首发卡", "tap_card"],
        ["进入详情页", "detail"],
        ["点击预约", "reserve"],
        ["预约成功", "booked"],
        ["返回推荐页", "back"],
        ["卡片已预约", "reserved"]
      ],
      reports: {
        duplicate: "home show_card show_card detail reserve booked back reserved",
        order: "home show_card tap_card detail reserve booked reserved back",
        match: "home show_card tap_card detail reserve booked back reserved"
      }
    },
    "PG-252": {
      client: "请求超时后显示兜底入口，重试期间禁止重复提交。",
      cloud: "区分超时和业务失败。按请求编号核对重试次数。",
      normal: "制造首次超时，恢复网络后点重试，确认原任务可以继续。",
      edge: "恢复时连续点击重试，新增请求只能有一次。",
      branches: ["请求超时", "兜底状态", "重试互斥", "恢复原任务"],
      api: ["查询任务", "task.state", "TIMEOUT", "重试任务", "retry.count", 1],
      plan: [
        ["打开元服务", "open"],
        ["发起请求", "request"],
        ["请求超时", "timeout"],
        ["显示兜底页", "fallback"],
        ["点击重试", "retry"],
        ["重试成功", "success"],
        ["收起兜底页", "close"],
        ["恢复原任务", "resume"]
      ],
      reports: {
        duplicate: "open request request fallback retry success close resume",
        order: "open request timeout fallback retry success resume close",
        match: "open request timeout fallback retry success close resume"
      }
    },
    "PG-253": {
      client: "以页面、内容编号和可见区间区分曝光。同一区间内滚动不重报。",
      cloud: "按同一批次逐条回读曝光，保留原始上报顺序和区间编号。",
      normal: "依次露出卡片 A、B。进入详情再返回，A 在新区间重新曝光。",
      edge: "A 在同一可见区间内滚动三次，仍只计一次曝光。",
      branches: ["首次可见", "区间内去重", "离开与重入", "顺序与完整性"],
      api: ["查询曝光批次", "batch.size", 8, "核对可见区间", "exposure.A1.count", 1],
      plan: [
        ["进入推荐页", "home"],
        ["曝光 A · 区间 1", "show_A1"],
        ["曝光 B · 区间 1", "show_B1"],
        ["点击卡片 A", "tap_A"],
        ["进入详情页", "detail"],
        ["返回推荐页", "back"],
        ["曝光 A · 区间 2", "show_A2"],
        ["退出推荐页", "exit"]
      ],
      reports: {
        duplicate: "home show_A1 show_A1 tap_A detail back show_A2 exit",
        order: "home show_A1 show_B1 tap_A detail back exit show_A2",
        match: "home show_A1 show_B1 tap_A detail back show_A2 exit"
      }
    }
  };
  var generalExample = {
    client: "核对需求入口、交互状态和异常反馈。",
    cloud: "核对请求参数、响应结果和重复提交限制。",
    normal: "进入页面并完成一次提交，核对反馈与结果页。",
    edge: "重复提交后，核对请求与结果的数量。",
    branches: ["入口", "正常提交", "异常分支", "结果回读"],
    api: ["查询状态", "state", "READY", "提交后回读", "records.count", 1],
    plan: [
      ["打开页面", "open"],
      ["入口曝光", "show"],
      ["点击入口", "tap"],
      ["进入表单", "form"],
      ["点击提交", "submit"],
      ["提交成功", "success"],
      ["结果曝光", "result"],
      ["退出页面", "exit"]
    ],
    reports: {
      duplicate: "open show show form submit success result exit",
      order: "open show tap form submit success exit result",
      match: "open show tap form submit success result exit"
    }
  };
  function initialBindings(id) {
    const seeded = Object.hasOwn(examples, id);
    return {
      knowledge: seeded ? ["cases"] : [],
      repos: seeded ? ["arkts", "java"] : [],
      alias: seeded ? id.toLowerCase() : ""
    };
  }
  function disclosure(view, key2, title, subtitle2, body, attributes = "") {
    const { ui, icon: icon2 } = view;
    return `<details class="wsp-detail" data-wsp-detail="${key2}" ${ui.expanded[key2] ? "open" : ""}>
    <summary ${attributes}><span>${title}</span><small>${subtitle2}</small>${icon2("chevron", 14)}</summary>
    <div class="wsp-content">${body}</div></details>`;
  }
  function bindings(view) {
    const { icon: icon2, data } = view;
    return resourceGroups.map(([name, glyph, group, options2]) => `
    <div class="wsp-row" role="group" aria-label="${name}，可多选">
      <span class="wsp-field">${icon2(glyph, 15)}${name}</span>
      <div class="wsp-options">${options2.map(([id, label]) => {
      const on = data[group].includes(id);
      return `<button type="button" class="wsp-choice" aria-pressed="${on}" data-wsp-bind="${id}"
          title="${on ? "解除绑定" : "绑定"}${label}">${icon2(on ? "check" : "plus", 14)}${label}</button>`;
    }).join("")}</div>
    </div>`).join("");
  }
  function prototype(view) {
    const { icon: icon2, esc: esc2, data, project, revision } = view;
    if (!project?.bound || data.prototype === false) {
      return `<div class="wsp-row">
      <span class="wsp-field">${icon2("phone", 15)}原型</span>
      <div class="wsp-options"><span>可选</span>
        <button type="button" class="wsp-link" ${project?.bound ? 'data-wsp-bind="prototype"' : "data-wsp-open"}>
          ${icon2("plus", 14)}${project?.bound ? "关联已有原型" : "去工坊绑定"}</button>
      </div></div>`;
    }
    return `<div class="wsp-preview" data-wsp-prototype>
    <button type="button" class="wsp-open" data-wsp-open>
      <span class="wsp-phone">${icon2("phone", 22)}</span>
      <span><strong>${esc2(revision?.copy?.title ?? "首发卡片")} · 原型 v${esc2(revision?.version ?? 1)}</strong>
        <small>${project.draft ? "工坊有未保存草稿" : esc2(revision?.copy?.blurb || "在工坊查看交互状态")}</small></span>
      <span class="wsp-link">预览${icon2("right", 14)}</span>
    </button>
    <button type="button" class="wsp-unbind" data-wsp-bind="prototype" aria-label="解除原型关联" title="仅解除本需求的原型展示，工坊版本保留">解除</button>
  </div>`;
  }
  function documents(view) {
    const { esc: esc2, item: item2, sample: sample2, project, revision } = view;
    const prd = project?.prds?.[revision?.version];
    const criteria = prd?.criteria ?? item2.criteria ?? [];
    const stories2 = item2.stories ?? [];
    const doc = (key2, title, subtitle2, body) => disclosure(view, key2, title, subtitle2, body, `data-wsp-doc="${key2}"`);
    return `<div class="wsp-docs">
    ${doc("prd", "PRD · 需求文档", prd ? "工坊 v" + esc2(prd.version) : "需求摘要", `
      <p>${esc2(prd?.summary || item2.summary || item2.title)}</p>
      ${prd ? `<p><b>${esc2(prd.game)}</b>　${esc2(prd.blurb)}</p>
        <ul>${prd.states.map((row) => `<li>${esc2(row.name)} · ${esc2(row.button)}　${esc2(row.rule)}</li>`).join("")}</ul>` : ""}
      ${criteria.length ? `<b>验收条件</b><ul>${criteria.map((text) => `<li>${esc2(text)}</li>`).join("")}</ul>` : "<p>需求验收条件尚待补充。</p>"}`)}
    ${doc("se", "SE · 方案设计", item2.se ? esc2(item2.se.id) : "方案建议", `
      <p><b>${esc2(item2.se?.title || item2.title)}</b></p>
      <p>${esc2(item2.next || "待确认任务边界与负责人。")}</p>
      <p>联调要点 · ${esc2(sample2.cloud)}</p>`)}
    ${doc("stories", "端云 Story", stories2.length ? "已生成 " + stories2.length + " 条" : "拆分建议", `
      ${stories2.length ? `<b>已生成的 Story</b><ul>${stories2.map((story) => `<li data-wsp-story="${esc2(story.id)}"><code>${esc2(story.id)}</code>　${esc2(story.title)}</li>`).join("")}</ul>` : ""}
      <p><b>端侧建议</b>　${esc2(sample2.client)}</p><p><b>云端建议</b>　${esc2(sample2.cloud)}</p>`)}
    ${doc("plan", "测试方案", "覆盖范围", `
      <p>按操作列出预期序列，再独立核对采集记录。云端分别核对推送回读和实跑回执。</p>
      <p>重点场景 · ${esc2(sample2.edge)}</p>`)}
    ${doc("tests", "测试用例", "2 条示例", `
      <p><b>主流程</b>　${esc2(sample2.normal)}</p><p><b>边界条件</b>　${esc2(sample2.edge)}</p>`)}
    ${doc("map", "测试脑图", "4 个分支", `
      <b>${esc2(item2.title)}</b>
      <ul class="wsp-tree">${sample2.branches.map((text) => `<li>${esc2(text)}</li>`).join("")}</ul>`)}
  </div>`;
  }
  function work(view) {
    const { icon: icon2, ui, data, esc: esc2 } = view;
    return `<header class="wsp-heading"><strong>绑定资源</strong><small>可多选 · 再点一次解除</small></header>
    ${bindings(view)}
    <form class="wsp-row" data-wsp-form>
      <span class="wsp-field">${icon2("folder", 15)}工作目录</span>
      <div class="wsp-alias">
        <input class="pg-input" type="text" data-wsp-alias aria-label="工作目录别名" maxlength="32" autocomplete="off"
          placeholder="仅填别名，例如 pg-demo" value="${esc2(ui.alias ?? data.alias)}">
        <button type="submit" class="pg-btn" data-wsp-save>保存</button>
        ${data.alias ? '<button type="button" class="wsp-unbind" data-wsp-clear aria-label="解除工作目录关联">解除</button>' : ""}
      </div>
    </form>
    ${prototype(view)}
    <p class="wsp-caption">离线演练只保存关联和目录别名，不读取文件、仓库或外部知识库。</p>
    <header class="wsp-heading wsp-heading-gap"><strong>需求与测试资料</strong><small>本地摘要</small></header>
    ${documents(view)}`;
  }
  var scenarios = { duplicate: "重报与漏报", order: "顺序颠倒", window: "缺采集窗口", match: "逐项匹配" };
  function compareSequence(expected, stream, label) {
    if (!stream) return { code: "UNVERIFIED", status: "无法核验", detail: "缺少采集窗口，无法判断漏报或顺序。" };
    const diff = expected.findIndex((id, index) => id !== stream[index]);
    if (diff < 0 && expected.length === stream.length) return { code: "MATCH", status: "逐项一致", detail: "该样例顺序和次数一致，端侧通过条件仍待确认。" };
    const first = diff < 0 ? expected.length : diff;
    const missing = expected.filter((id) => !stream.includes(id));
    const repeats = stream.filter((id, index) => stream.indexOf(id) !== index);
    const extra = stream.filter((id) => !expected.includes(id));
    const counts = [["重报", repeats], ["漏报", missing], ["未知事件", extra]].filter(([, list]) => list.length);
    const problem2 = counts.length ? counts.map(([name, list]) => `${name} ${list.length} 条（${list.map(label).join("、")}）`).join("，") + "。" : `发生错序，应为「${label(expected[first])}」，实报「${label(stream[first])}」。`;
    const status5 = counts.map(([name]) => name).join("与") || "顺序告警";
    return { code: "ALERT", status: status5, detail: `首个差异在第 ${first + 1} 条。${problem2}` };
  }
  function status(code2, title, icon2) {
    const glyph = code2 === "MATCH" ? "check" : code2 === "ALERT" ? "alert" : "clock";
    return `<span class="wsp-status" data-wsp-status="${code2}">${icon2(glyph, 14)}${title}</span>`;
  }
  function device(view) {
    const { icon: icon2, esc: esc2, mode, sample: sample2 } = view;
    const stream = sample2.reports[mode]?.split(" ");
    const expected = sample2.plan.map(([, id]) => id);
    const label = (id) => sample2.plan.find(([, key2]) => key2 === id)?.[0] ?? id;
    const result = compareSequence(expected, stream, label);
    const report = stream ? `实报 ${stream.length}` : "实报未知";
    const event = (id) => id ? `${esc2(label(id))}<code class="wsp-event">${esc2(id)}</code>` : "—";
    const rows = Array.from({ length: Math.max(expected.length, stream?.length ?? 0) }, (_, index) => {
      const mismatch = stream && expected[index] !== stream[index];
      return `<tr ${mismatch ? "data-wsp-mismatch" : ""}><td>${index + 1}</td>
      <td>${event(expected[index])}</td><td>${event(stream?.[index])}</td>
      <td>${!stream ? "未知" : mismatch ? "差异" : "一致"}</td></tr>`;
    }).join("");
    return `<section class="wsp-device" data-wsp-verdict="${result.code}">
    <header class="wsp-heading"><strong>${icon2("phone", 17)}端侧打点</strong>${status(result.code, result.status, icon2)}</header>
    <div class="wsp-modes" role="group" aria-label="合成采集场景">
      ${Object.entries(scenarios).map(([id, title]) => `<button type="button" data-wsp-mode="${id}" aria-pressed="${mode === id}">${title}</button>`).join("")}
    </div>
    <div class="wsp-finding" role="status"><b>预期 ${expected.length}　${report}</b><span>${esc2(result.detail)}</span></div>
    ${disclosure(view, "sequence", "逐序比对", "合成实报", `
      <p>${esc2(sample2.normal)}</p>
      <table class="wsp-table" aria-label="打点预期与实报逐序比对">
        <thead><tr><th>序号</th><th>操作预期</th><th>合成实报</th><th>核对</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p>先按操作固定预期，再对照独立样例。此处假设完整窗口内顺序可信。真实采集顺序或完整性未知时须保留未核验。</p>`, "data-wsp-sequence")}
    ${disclosure(view, "review", "端侧通过条件", "待人工确认", `
      <p>下列证据均未接入，是否齐全、如何判定通过仍需团队确认。</p>
      <ul><li>任务报告　<code>taskReport</code></li><li>截图证据　<code>screenshotEvidence</code></li>
        <li>设备日志　<code>deviceLogEvidence</code></li></ul>
      <p>即使合成实报匹配，也无法证明真机行为或云端入库。</p>`, "data-wsp-review")}
  </section>`;
  }
  var apiModes = {
    write: "仅收到写入回执",
    identity: "推送缺少 number",
    content: "回读断言错误",
    pending: "回读正确，尚未实跑",
    clone: "误跑克隆用例",
    steps: "实跑步骤不同",
    assertion: "实跑断言不同",
    task: "缺少 taskId",
    result: "实跑 result 非零",
    invalid: "result 为 false",
    cause: "存在失败原因",
    logs: "缺少实跑日志",
    complete: "完整演练"
  };
  function apiFixture(view) {
    const { api, item: item2, sample: sample2 } = view;
    const identity2 = { tcId: "SIM-TC-" + item2.id, number: "API-" + item2.id };
    const step = (aw_instance, property, value2) => ({
      aw_instance,
      check_point_list: [{ property, comparison: "eq", value: value2 }]
    });
    const [name, field, value, next, key2, count2] = sample2.api;
    const target = { ...identity2, steps: [step(name, field, value), step(next, key2, count2)] };
    const push = { ...identity2 };
    const read = structuredClone(target);
    const run = { ...structuredClone(target), result: 0, failureCause: "", logs: ["SIM · 步骤 1", "SIM · 步骤 2"] };
    const task = { taskId: "SIM-RUN-" + item2.id, caseResults: [run] };
    switch (api) {
      case "identity":
        delete push.number;
        return { target, push };
      case "write":
        return { target, push };
      case "pending":
        return { target, push, read };
      case "content":
        read.steps[1].check_point_list[0].value = 2;
        break;
      case "clone":
        Object.assign(run, { tcId: "SIM-CLONE", number: "API-CLONE" });
        break;
      case "steps":
        run.steps.reverse();
        break;
      case "assertion":
        run.steps[1].check_point_list[0].comparison = "gt";
        break;
      case "task":
        delete task.taskId;
        break;
      case "result":
        run.result = 1;
        run.failureCause = "模拟请求超时";
        break;
      case "invalid":
        run.result = false;
        break;
      case "cause":
        run.failureCause = "模拟断言失败";
        break;
      case "logs":
        run.logs = [];
        break;
      case "complete":
        run.result = "0";
        break;
    }
    return { target, push, read, task };
  }
  function sameIdentity(target, candidate) {
    return target.tcId === candidate?.tcId && target.number === candidate?.number;
  }
  function sameSteps(target, candidate) {
    return Array.isArray(candidate?.steps) && candidate.steps.length === target.steps.length && target.steps.every((step, i) => {
      const actual = candidate.steps[i];
      const checks = actual?.check_point_list;
      return step.aw_instance === actual?.aw_instance && Array.isArray(checks) && checks.length === step.check_point_list.length && step.check_point_list.every((check, j) => {
        const recorded = checks[j];
        return check.property === recorded?.property && check.comparison === recorded?.comparison && check.value === recorded?.value;
      });
    });
  }
  function checkContent({ target, push, read }) {
    if (!sameIdentity(target, push)) return ["UNVERIFIED", "推送未确认", "需同时取得目标用例的 tcId 和 number。"];
    if (!read) return ["UNVERIFIED", "已推送，待回读", "仅有写入回执，尚未核对步骤和断言。"];
    if (!sameIdentity(target, read)) return ["ALERT", "回读身份不符", "回读的 tcId 或 number 与推送目标不一致。"];
    if (!sameSteps(target, read)) return ["ALERT", "回读内容不符", "回读步骤或断言与推送目标不一致。"];
    return ["MATCH", "回读一致", "已推送，目标身份、步骤顺序和断言字段均一致。"];
  }
  function checkRun({ target, read, task }) {
    if (typeof task?.taskId !== "string" || !task.taskId.trim()) {
      return ["UNVERIFIED", "缺少任务证据", "没有 taskId，无法核实目标用例是否实际执行。"];
    }
    if (!Array.isArray(task.caseResults) || !task.caseResults.length) {
      return ["UNVERIFIED", "缺少实跑结果", "未取得 caseResults。"];
    }
    const matches2 = task.caseResults.filter((row2) => sameIdentity(target, row2));
    if (!matches2.length) return ["ALERT", "用例身份错误", "未找到目标 tcId 和 number。克隆用例即使成功也不能代替目标。"];
    if (matches2.length !== 1) return ["UNVERIFIED", "结果不唯一", "同一用例有多条结果，需人工确认本次执行记录。"];
    const [row] = matches2;
    if (!sameSteps(target, row) || !sameIdentity(target, read) || !sameSteps(target, read)) {
      return ["ALERT", "执行内容不符", "目标、回读与实跑的身份、步骤和断言必须一致。"];
    }
    if (row.result !== 0 && row.result !== "0") return ["ALERT", "结果不符合", 'result 仅接受数字 0 或字符串 "0"。'];
    if (row.failureCause !== "") return ["ALERT", "失败原因非空", "即使 result 为 0，也须核对 failureCause。"];
    if (!Array.isArray(row.logs) || !row.logs.some((line2) => typeof line2 === "string" && line2.trim())) {
      return ["UNVERIFIED", "证据不完整", "缺少可回溯的实跑日志 logs。"];
    }
    return ["MATCH", "实跑一致", "目标用例与回读一致，结果、失败原因和日志均已核对。"];
  }
  function receipt(view, fixture) {
    const { esc: esc2 } = view;
    const { target, push, read, task } = fixture;
    const actual = task?.caseResults?.[0];
    const identity2 = (row) => row ? esc2(row.tcId || "缺 tcId") + " / " + esc2(row.number || "缺 number") : "未取得";
    const steps = (row) => row?.steps.map((step) => `
    <div class="wsp-step">${esc2(step.aw_instance)}${step.check_point_list.map((check) => `<code>${esc2(check.property)} ${esc2(check.comparison)} ${esc2(JSON.stringify(check.value))}</code>`).join("")}</div>`).join("") || "—";
    const fields6 = [
      ["推送 tcId / number", identity2(push)],
      ["taskId", esc2(task?.taskId ?? "未取得")],
      ["caseResults[0].result", esc2(JSON.stringify(actual?.result) ?? "未取得")],
      ["failureCause", esc2(JSON.stringify(actual?.failureCause) ?? "未取得")],
      ["logs", esc2(actual?.logs?.join(" · ") || "未取得")]
    ];
    return disclosure(view, "receipt", "对照目标与回执", "合成证据", `
    <dl class="wsp-receipts">${fields6.map(([key2, value]) => `<dt>${key2}</dt><dd>${value}</dd>`).join("")}</dl>
    <p>逐步核对 <code>aw_instance</code>，再核对 <code>check_point_list</code> 中的 <code>property</code>、<code>comparison</code>、<code>value</code>。</p>
    <table class="wsp-table wsp-comparison" aria-label="目标、回读和实跑内容">
      <thead><tr><th>阶段</th><th>tcId / number　·　步骤与断言</th></tr></thead>
      <tbody>${[["目标", target], ["回读", read], ["实跑", actual]].map(([label, row]) => `<tr ${row && (!sameIdentity(target, row) || !sameSteps(target, row)) ? "data-wsp-mismatch" : ""}>
          <td>${label}</td><td><code>${identity2(row)}</code>${steps(row)}</td></tr>`).join("")}</tbody>
    </table>`, "data-wsp-receipt");
  }
  function cloud(view) {
    const { api, icon: icon2 } = view;
    const fixture = apiFixture(view);
    const content = checkContent(fixture);
    const run = checkRun(fixture);
    const complete = content[0] === "MATCH" && run[0] === "MATCH";
    const part = (key2, name, [code2, title, reason]) => `
    <div class="wsp-part" data-wsp-${key2}="${code2}">
      <div class="wsp-heading"><b>${name}</b>${status(code2, title, icon2)}</div>
      <p>${reason}</p>
    </div>`;
    return `<section class="wsp-cloud" data-wsp-complete="${complete}" data-wsp-push="${sameIdentity(fixture.target, fixture.push)}">
    <header class="wsp-heading"><strong>${icon2("server", 17)}API 测试</strong>
      <select class="pg-input" aria-label="API 演练场景" data-wsp-api>
        ${Object.entries(apiModes).map(([id, label]) => `<option value="${id}" ${id === api ? "selected" : ""}>${label}</option>`).join("")}
      </select></header>
    <div aria-live="polite">
      ${part("read", "01　推送与内容回读", content)}
      ${part("run", "02　实跑核验", run)}
    </div>
    ${receipt(view, fixture)}
    <p class="wsp-caption">${complete ? "两段合成证据均匹配，仍待人工复核。" : "推送与实跑两段须同时满足，当前证据不足以签收。"}</p>
  </section>`;
  }
  function evidence(view) {
    return `<div class="wsp-notice">${view.icon("shield", 16)}
    <span><b>离线演练</b>　仅使用合成数据。最终由人工复核，不写入真实验收结果。</span></div>
    ${device(view)}${cloud(view)}`;
  }
  function renderWorkspace(host, ctx, item2, tab) {
    const { state, icon: icon2 } = ctx;
    const esc2 = (value) => ctx.esc(String(value ?? ""));
    const views = ctx.ui.workspace ??= {};
    const ui = views[item2.id] ??= { expanded: {} };
    const data = state.workspaces?.[item2.id] ?? initialBindings(item2.id);
    const project = state.studio?.projects?.[item2.id] ?? (item2.id === "PG-251" ? { bound: true } : void 0);
    const view = {
      ui,
      data,
      item: item2,
      icon: icon2,
      esc: esc2,
      project,
      revision: project?.versions?.at(-1),
      sample: Object.hasOwn(examples, item2.id) ? examples[item2.id] : generalExample,
      mode: ui.mode ?? (item2.id === "PG-253" ? "duplicate" : "match"),
      api: ui.api ?? "clone"
    };
    host.innerHTML = `<div class="wsp-root" data-wsp-item="${esc2(item2.id)}">${tab === "work" ? work(view) : evidence(view)}</div>`;
    const root = host.firstElementChild;
    const active = () => host.firstElementChild === root && ctx.ui.workspace?.[item2.id] === ui;
    function repaint(selector) {
      for (const detail2 of root.querySelectorAll("[data-wsp-detail]")) {
        ui.expanded[detail2.dataset.wspDetail] = detail2.open;
      }
      renderWorkspace(host, ctx, item2, tab);
      host.querySelector(selector)?.focus({ preventScroll: true });
    }
    function save(message, selector) {
      const resources = state.workspaces ??= {};
      resources[item2.id] = data;
      ctx.save();
      repaint(selector);
      ctx.toast(message);
    }
    for (const detail2 of root.querySelectorAll("[data-wsp-detail]")) {
      detail2.ontoggle = () => {
        if (active()) ui.expanded[detail2.dataset.wspDetail] = detail2.open;
      };
    }
    const input2 = root.querySelector("[data-wsp-alias]");
    if (input2) {
      input2.oninput = () => {
        if (!active()) return;
        ui.alias = input2.value;
        input2.setCustomValidity("");
      };
      root.querySelector("[data-wsp-form]").onsubmit = (event) => {
        event.preventDefault();
        if (!active()) return;
        const alias = input2.value.trim();
        if (!/^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,31}$/u.test(alias)) {
          input2.setCustomValidity("请填 1 至 32 个字的目录别名，可使用文字、数字、空格、下划线或短横线，请勿粘贴路径。");
          input2.reportValidity();
          return;
        }
        data.alias = alias;
        delete ui.alias;
        save("工作目录别名已保存", "[data-wsp-alias]");
      };
    }
    root.onchange = (event) => {
      if (!active() || !event.target.matches("[data-wsp-api]")) return;
      ui.api = event.target.value;
      repaint("[data-wsp-api]");
    };
    root.onclick = (event) => {
      const button3 = event.target.closest("button");
      if (!active() || !button3 || !root.contains(button3)) return;
      if (button3.hasAttribute("data-wsp-open")) return ctx.go("studio", { id: item2.id, tab: "preview" });
      if (button3.hasAttribute("data-wsp-clear")) {
        data.alias = "";
        delete ui.alias;
        return save("已解除目录关联", "[data-wsp-alias]");
      }
      const { wspBind: key2, wspMode: mode } = button3.dataset;
      if (mode && Object.hasOwn(scenarios, mode)) {
        ui.mode = mode;
        return repaint(`[data-wsp-mode="${mode}"]`);
      }
      if (!key2) return;
      if (key2 === "prototype") {
        data.prototype = data.prototype === false;
        return save(data.prototype ? "已关联原型" : "已解除展示关联，工坊版本保留", '[data-wsp-bind="prototype"]');
      }
      for (const [, , group, options2] of resourceGroups) {
        const selected = options2.find(([id]) => id === key2);
        if (!selected) continue;
        const on = data[group].includes(key2);
        data[group] = on ? data[group].filter((id) => id !== key2) : [...data[group], key2];
        return save((on ? "已解除关联 · " : "已绑定 · ") + selected[1], `[data-wsp-bind="${key2}"]`);
      }
    };
  }

  // modules/experience.mjs
  var inspection = Object.freeze({
    leaf: "hop.ai-card.inspect",
    grade: "L2",
    method: "核对 AI 卡片与落地页的游戏编号。"
  });
  var counterexample = Object.freeze({
    path: "按首屏固定坐标识别卡片，合成回放中误选了相邻游戏。",
    trigger: "推荐列表刷新后，卡片顺序变化。",
    alternative: "重新按游戏编号定位卡片，再核对落地页编号。"
  });
  var axes = Object.freeze([
    Object.freeze({ key: "tool", label: "Tool", min: "1.9.0", max: "1.10.0", outside: "1.11.0" }),
    Object.freeze({ key: "os", label: "OS", min: "5.0.0", max: "5.1.0", outside: "4.9.0" }),
    Object.freeze({ key: "hop", label: "HOP", min: "2.3.0", max: "2.4.0", outside: "2.5.0" })
  ]);
  var observations = [
    { tool: "1.9.0", os: "5.0.0", hop: "2.3.0", proof: "SIM-CARD-01" },
    { tool: "1.10.0", os: "5.1.0", hop: "2.4.0", proof: "SIM-CARD-02" }
  ];
  function version(value) {
    if (typeof value !== "string" || !/^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/.test(value)) return null;
    return value.split(".").reduce((n, component) => n * 1e4 + Number(component), 0);
  }
  function observed(selection2) {
    if (!selection2 || Object.getPrototypeOf(selection2) !== Object.prototype || Reflect.ownKeys(selection2).length !== axes.length) return { reason: "版本字段不完整或含额外字段" };
    const values = {};
    for (const { key: key2, label, min, max } of axes) {
      const value = Object.getOwnPropertyDescriptor(selection2, key2)?.value;
      const current = version(value);
      if (current === null) return { reason: label + " 版本未知" };
      if (current < version(min) || current > version(max)) return { reason: label + " 超出范围" };
      values[key2] = value;
    }
    return observations.find((row) => axes.every(({ key: key2 }) => row[key2] === values[key2])) ?? { reason: "各轴在范围内，组合未验证" };
  }
  function reviewExperience(selection2) {
    const { tool: tool2, os, hop, proof, reason } = observed(selection2);
    if (!proof) return { grade: inspection.grade, reason, summary: null };
    const summary = JSON.stringify({
      schema: 1,
      leaf: inspection.leaf,
      tool: tool2,
      os,
      hop,
      outcome: "same-game-id",
      proof
    });
    return { grade: inspection.grade, proof, summary };
  }
  var accepted = /* @__PURE__ */ new Map([
    ["SIM-CARD-01", '{"schema":1,"leaf":"hop.ai-card.inspect","tool":"1.9.0","os":"5.0.0","hop":"2.3.0","outcome":"same-game-id","proof":"SIM-CARD-01"}'],
    ["SIM-CARD-02", '{"schema":1,"leaf":"hop.ai-card.inspect","tool":"1.10.0","os":"5.1.0","hop":"2.4.0","outcome":"same-game-id","proof":"SIM-CARD-02"}']
  ]);
  function acceptsSummary(message, selection2) {
    return typeof message === "string" && accepted.get(observed(selection2).proof) === message;
  }

  // modules/cases.mjs
  var samples2 = [
    {
      id: "CASE-251",
      issueId: "PG-251",
      version: 1,
      runId: "SIM-RUN-251-01",
      title: "首发卡片落地",
      topic: "游戏推荐",
      tags: ["推荐", "首发", "卡片", "落地页", "跳转"],
      method: "从首发卡片进入详情页，逐项核对卡片和落地页的游戏编号。",
      tools: ["页面检查", "路由记录"],
      steps: ["记录卡片的游戏编号和入口位置。", "点击卡片，核对落地页对应的游戏编号。"],
      evidence: "合成样例中，入口和落地页都指向 GAME-17。",
      scope: "只覆盖单次点击，返回与重复进入仍待核对。"
    },
    {
      id: "CASE-251",
      issueId: "PG-251",
      version: 2,
      runId: "SIM-RUN-251-02",
      title: "首发卡片落地",
      topic: "游戏推荐",
      tags: ["游戏", "推荐", "首发", "卡片", "落地页", "跳转", "返回", "回退", "路由"],
      method: "用游戏编号串起卡片、目标页和返回位置，再检查重复点击是否打开了多个页面。",
      tools: ["页面检查", "路由记录", "操作回放"],
      steps: ["记录首发卡片的游戏编号、列表位置和目标路由。", "连续点击两次，检查只打开一个详情页且游戏编号一致。", "返回列表，核对滚动位置和选中卡片。"],
      evidence: "合成回放中，GAME-17 只打开一个详情页，返回后仍停在第 3 张卡片。",
      scope: "未覆盖目标页下线、账号切换和真机返回手势。"
    },
    {
      id: "CASE-252",
      issueId: "PG-252",
      version: 1,
      runId: "SIM-RUN-252-01",
      title: "元服务兜底与重试",
      topic: "元服务",
      tags: ["元服务", "兜底", "重试", "弱网", "超时", "失败", "降级", "离线", "恢复", "断网"],
      method: "分别模拟超时和恢复，检查兜底入口能否继续操作，以及重试是否重复提交。",
      tools: ["故障模拟", "路由记录", "请求计数"],
      steps: ["让首次请求超时，记录兜底页和可用操作。", "恢复连接后连续点击重试，核对只发起一次请求。", "检查成功后关闭兜底页并回到原任务。"],
      evidence: "合成请求在首次超时后进入兜底页，恢复后新增请求 1 次。",
      scope: "演练只用本地响应。服务端幂等与真实弱网表现未知。"
    },
    {
      id: "CASE-253",
      issueId: "PG-253",
      version: 1,
      runId: "SIM-RUN-253-01",
      title: "曝光去重",
      topic: "埋点验证",
      tags: ["曝光", "埋点", "去重", "上报", "打点", "事件", "埋点序列", "重复曝光", "曝光次数", "曝光量"],
      method: "先按操作写出预期曝光序列，再按页面、内容编号和可见区间逐项对照采集记录。",
      tools: ["操作回放", "事件序列比对"],
      steps: ["固定页面和内容编号，列出首次可见、区间内滚动和再次进入的预期事件。", "独立读取合成采集记录，按采集顺序核对事件和次数。", "标记区间内重复曝光及乱序事件。采集不完整时保留未知。"],
      evidence: "合成记录中，同一可见区间滚动 3 次只计 1 次曝光。",
      scope: "只适用于示例去重口径。真实采集顺序和完整性未知。"
    }
  ];
  var tabs = { library: "案例库", tree: "会话专家树", candidates: "候选回流", ontology: "本体关联" };
  var labels2 = { pending: "待复核", accepted: "已收录", returned: "待修改" };
  var normalize = (text) => String(text ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  var lines = (text) => text.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  var versions = (state) => [...samples2, ...state?.cases?.versions ?? []];
  var latest = (state) => [...new Map(versions(state).map((row) => [row.id, row])).values()];
  var getCase = (state, id, version2) => versions(state).findLast((row) => row.id === id && (!version2 || row.version === version2));
  var historicalRun = (row) => row.runId || row.previousRun || "";
  var itemFor = (state, id) => state.items.find((item2) => item2.id === id);
  var ref = (row) => row.id + " · v" + row.version;
  var versionRef = (row) => ({ id: row.id, version: row.version });
  function listCases(state) {
    return latest(state).map(({ id, title, method, issueId, version: version2, runId }) => ({ id, title, method, issueId, version: version2, runId }));
  }
  function mentions(query, value) {
    const id = normalize(value);
    const start = query.indexOf(id);
    return id && start !== -1 && !/\d/.test(query[start + id.length] ?? "");
  }
  function scoreCase(row, query) {
    if ([row.id, row.issueId, row.runId, row.candidateId].some((value) => mentions(query, value))) return 100;
    const title = normalize(row.title);
    if (query.includes(title)) return 98;
    const tags = [...new Set([row.topic, ...row.tags].map(normalize))].filter(Boolean);
    const hits = tags.filter((tag) => query.includes(tag));
    if (hits.length) return Math.min(96, 62 + hits.length * 9 + Math.max(...hits.map((tag) => tag.length)) * 2);
    if (title.includes(query)) return 84;
    if ([row.id, row.issueId, row.runId, ...tags].some((value) => normalize(value).includes(query))) return 71;
    if ([row.method, ...row.tools, ...row.steps].some((value) => normalize(value).includes(query))) return 52;
    return 0;
  }
  function search(state, text) {
    const query = normalize(text);
    if (!query) return [];
    const requested = query.match(/(casel?\d+)v(\d+)/);
    const linked = state?.cases?.links?.filter((link2) => mentions(query, link2.issueId)) ?? [];
    const matches2 = /* @__PURE__ */ new Map();
    for (const row of versions(state)) {
      if (requested && (normalize(row.id) !== requested[1] || row.version !== Number(requested[2]))) continue;
      const pinned = linked.some((link2) => link2.caseId === row.id && link2.caseVersion === row.version);
      const score = pinned ? 100 : scoreCase(row, query);
      if (score && score >= (matches2.get(row.id)?.score ?? 0)) matches2.set(row.id, { row, score });
    }
    return [...matches2.values()].sort((left, right) => right.score - left.score);
  }
  function recommend(text, state) {
    return search(state, text).map(({ row: { id, title, method }, score }) => ({ id, title, score, method }));
  }
  function match(state, text) {
    const result = search(state, text)[0];
    return result?.score >= 73 ? versionRef(result.row) : null;
  }
  function initialTree(state, item2) {
    const row = getCase(state, item2.caseId, item2.caseVersion) ?? samples2.findLast((entry2) => entry2.issueId === item2.id) ?? latest(state).find((entry2) => entry2.issueId === item2.id);
    const topic = row?.title ?? item2.title;
    const root = { id: "N1", kind: "question", title: topic + "的验收条件是什么？", binding: row ? versionRef(row) : match(state, topic) };
    if (!row?.runId) return [root];
    return [
      root,
      {
        id: "N2",
        parent: "N1",
        kind: "check",
        title: row.steps[0],
        binding: versionRef(row),
        summary: row.method,
        evidence: row.evidence,
        submitted: true
      },
      { id: "N3", parent: "N1", kind: "question", title: "还有哪些场景需要补充验证？", summary: row.scope }
    ];
  }
  function activeTree(state, ui) {
    const item2 = itemFor(state, ui.issueId) ?? itemFor(state, "PG-251") ?? state.items[0];
    const nodes = state.cases.trees[item2.id] ??= initialTree(state, item2);
    const node = nodes.find((entry2) => entry2.id === ui.nodeId) ?? nodes[0];
    return { item: item2, nodes, node };
  }
  var children = (nodes, node) => nodes.filter((child) => child.parent === node.id);
  var known = (value) => Boolean(normalize(value)) && !/^(未知|暂无|无|缺失|待补充|待验证|未验证|未提供|待补证|unknown|na|none|todo)$/.test(normalize(value));
  var ready = (nodes, node) => known(node.evidence) && known(node.summary) && children(nodes, node).every((child) => child.accepted);
  var status2 = (nodes, node) => node.accepted ? "已采纳" : !ready(nodes, node) ? "未知" : !node.submitted ? "待回传" : node.parent ? "待验收" : "已汇总";
  function invalidate(nodes, node) {
    for (let current = node; current; current = nodes.find((entry2) => entry2.id === current.parent)) {
      current.accepted = false;
      current.submitted = false;
    }
  }
  function button(ctx, action3, label, glyph = "", value = "", style = "quiet") {
    return `<button type="button" class="pg-btn ${style}" data-cse="${action3}" data-value="${ctx.esc(value)}">${glyph ? ctx.icon(glyph, 15) : ""}${ctx.esc(label)}</button>`;
  }
  function sessionButton(ctx, item2) {
    if (!item2) return "";
    return button(ctx, "chat", item2.sessionId ? "打开原 DSH 会话" : "新建 DSH 会话", "chat", item2.id);
  }
  function selectCase(ctx, row) {
    return `<select class="pg-input cse-select" aria-label="选择案例" data-cse-select="case">${latest(ctx.state).map((entry2) => `<option value="${ctx.esc(entry2.id)}" ${entry2.id === row.id ? "selected" : ""}>${ctx.esc(entry2.id + " · " + entry2.title)}</option>`).join("")}</select>`;
  }
  function info(ctx, title, text, type = "") {
    return `<div class="cse-info ${type}"><span>${ctx.esc(title)}</span><div>${ctx.esc(text)}</div></div>`;
  }
  function input(ctx, field, label, value, hint = "", multiline = false, required2 = false) {
    const attributes = `name="${field}" class="pg-input" placeholder="${ctx.esc(hint)}" maxlength="${multiline ? 800 : 120}" ${required2 ? "required" : ""}`;
    return `<label class="cse-field"><span>${ctx.esc(label)}</span>${multiline ? `<textarea ${attributes} rows="3">${ctx.esc(value)}</textarea>` : `<input ${attributes} value="${ctx.esc(value)}">`}</label>`;
  }
  function reviewResult(ctx, selection2, extra = false) {
    const { grade, proof, reason, summary } = reviewExperience(selection2);
    if (!summary) return `<strong class="cse-warn">仅暂停本次复用 · ${ctx.esc(reason)}</strong>
    <p>知识等级 ${grade} 保留，可人工查阅。补齐该组合的证据后再复核。</p>`;
    const packet = extra ? JSON.stringify({ ...JSON.parse(summary), rawLog: "" }) : summary;
    const accepted2 = acceptsSummary(packet, selection2);
    return `<strong>合成组合匹配 · ${proof}</strong>
    <p class="${accepted2 ? "" : "cse-warn"}">${accepted2 ? "本地接收端复核通过" : "本地接收端拒绝摘要"}</p>
    <code>${ctx.esc(packet)}</code>`;
  }
  function experiencePanel(ctx, row) {
    if (row?.id !== "CASE-251" || row.version !== 2 || !samples2.includes(row)) return "";
    const initial = Object.fromEntries(axes.map(({ key: key2, min }) => [key2, min]));
    return `<details class="cse-inset cse-review" data-cse-review>
    <summary>AI 卡片 · 版本复核演练</summary>
    <p class="pg-sub">仅合成样例，真机未实测。全程离线，不上传，不参与自动推荐。</p>
    <p><span class="cse-id">${inspection.leaf}</span> · 知识等级 ${inspection.grade} · ${inspection.method}</p>
    <div class="cse-axes">${axes.map(({ key: key2, label, min, max, outside }) => `<label class="cse-field">
      <span>${label} · ${min} – ${max}</span>
      <select class="pg-input" data-cse-select="review" data-cse-axis="${key2}">
        ${[min, max, outside, ""].map((value) => `<option value="${value}">${value || "未知"}</option>`).join("")}
      </select></label>`).join("")}</div>
    <div class="pg-sub">三项都选下限或都选上限，有合成记录。只切换一项可查看未验证组合。</div>
    <div data-cse-verdict role="status">${reviewResult(ctx, initial)}</div>
    <label class="cse-check"><input type="checkbox" data-cse-select="review" data-cse-extra>模拟向白名单摘要加原日志字段（空值）</label>
    <details><summary>反例 · 仅供人工查阅</summary>
      ${info(ctx, "已证伪路径", counterexample.path, "cse-warn")}
      ${info(ctx, "触发条件", counterexample.trigger)}
      ${info(ctx, "可行替代", counterexample.alternative)}
    </details>
  </details>`;
  }
  function caseDetails(ctx, row) {
    const { state, ui: { cases: ui }, esc: e } = ctx;
    const history3 = versions(state).filter((entry2) => entry2.id === row.id).reverse();
    const source = itemFor(state, row.issueId);
    const links = state.cases.links.filter((link2) => link2.caseId === row.id && link2.caseVersion === row.version);
    const run = historicalRun(row);
    return `<article class="cse-detail">
    <div class="cse-row"><div><span class="cse-id">${e(row.id)}</span> · ${e(row.topic)}<h3>${e(row.title)}</h3></div>
      <select class="pg-input cse-select" data-cse-select="version" aria-label="切换案例版本">
        ${history3.map((record2, index) => `<option value="${record2.version}" ${record2.version === row.version ? "selected" : ""}>v${record2.version} · ${index ? "历史版本" : "当前版本"}</option>`).join("")}
      </select>
    </div>
    <div class="cse-actions">${button(ctx, "create-issue", "从案例创建 Issue", "plus", row.id, "primary")}${button(ctx, "improve", "改进案例", "file", row.id, "")}</div>
    ${ui.creating ? `<form class="cse-inset" data-cse-form="issue">
      ${input(ctx, "title", "新 Issue 标题", "复用 · " + row.title, "", false, true)}
      <div class="pg-sub">将绑定 ${e(ref(row))} 和 ${e(row.issueId)}${run ? " · " + e(run) : ""}，不会继承会话内容。</div>
      <div class="cse-actions"><button class="pg-btn primary" data-cse-confirm="issue">创建并打开</button>${button(ctx, "cancel-issue", "取消")}</div>
    </form>` : ""}
    <p class="cse-method">${e(row.method)}</p>
    ${info(ctx, row.runId ? "成功执行 · 合成" : "本地复核", row.runId || (run ? "沿用历史参考 " + run + "，本版尚未执行" : "未执行，结果未知"))}
    ${row.base ? info(ctx, "改进自", ref(row.base)) : ""}
    ${info(ctx, "复核工具", row.tools.join("  /  ") || "待选定")}
    <h4>复核步骤</h4><ol class="cse-steps">${row.steps.map((step) => `<li>${e(step)}</li>`).join("")}</ol>
    <div class="cse-notes">${info(ctx, row.runId ? "样例证据" : "复核记录", row.evidence)}${info(ctx, "适用边界", row.scope, "cse-warn")}</div>
    <div class="cse-actions">${button(ctx, "issue", row.issueId, "link", row.issueId)}${sessionButton(ctx, source)}${button(ctx, "tree", "查看专家树", "branch", row.issueId)}${button(ctx, "ontology", "本体关联", "layers", row.id)}</div>
    ${links.length ? `<div class="cse-actions"><span class="pg-sub">从本版创建</span>${links.map((link2) => button(ctx, "issue", link2.issueId, "right", link2.issueId)).join("")}</div>` : ""}
    ${experiencePanel(ctx, row)}
  </article>`;
  }
  function libraryBody(ctx) {
    const { ui: { cases: ui }, state, esc: e } = ctx;
    const rows = ui.query?.trim() ? search(state, ui.query).map((result) => result.row) : latest(state);
    const selected = rows.find((row) => row.id === ui.id) ?? rows[0];
    if (!selected) return `<div class="cse-empty">没有匹配的案例。可搜索「首发」、PG-252 或执行编号。${button(ctx, "clear", "查看全部")}</div>`;
    const detail2 = getCase(state, selected.id, ui.version || selected.version) ?? selected;
    ui.id = detail2.id;
    ui.version = detail2.version;
    return `<div class="cse-list"><div class="cse-caption">匹配案例 · ${rows.length}</div>${rows.map((row) => `<button type="button" class="cse-entry" data-cse="select" data-value="${e(row.id)}" data-version="${row.version}" aria-pressed="${row.id === detail2.id}">
      <span class="cse-id">${e(row.id)} · v${row.id === detail2.id ? detail2.version : row.version}</span>
      <strong>${e(row.title)}</strong><small>${e(row.topic)} · ${e(row.issueId)}</small></button>`).join("")}</div>${caseDetails(ctx, detail2)}`;
  }
  function library(ctx) {
    return `<div class="cse-toolbar"><label class="cse-search">${ctx.icon("search")}<input type="search" class="pg-input" data-cse-search aria-label="搜索案例" maxlength="120" placeholder="搜索关键词、Issue、案例或执行编号" value="${ctx.esc(ctx.ui.cases.query ?? "")}"></label>
    ${button(ctx, "new", "新建候选", "plus", "", "")}</div>
    <section class="pg-card cse-layout" data-cse-results>${libraryBody(ctx)}</section>`;
  }
  function issueOptions(ctx, id) {
    return ctx.state.items.map((item2) => `<option value="${ctx.esc(item2.id)}" ${item2.id === id ? "selected" : ""}>${ctx.esc(item2.id + " · " + item2.title)}</option>`).join("");
  }
  function treeList(ctx, nodes, selected) {
    const { esc: e } = ctx;
    const branch = (node) => {
      const group = children(nodes, node);
      return `<li><button type="button" class="cse-node cse-${node.kind}" data-cse="node" data-value="${e(node.id)}" aria-pressed="${selected.id === node.id}">
      <span>${node.kind === "check" ? "验证" : "决策"} · ${status2(nodes, node)}</span>
      <strong>${e(node.title)}</strong>
      <small>${node.binding ? e(ref(node.binding)) : "未匹配案例"}</small>
    </button>${group.length ? `<ul>${group.map(branch).join("")}</ul>` : ""}</li>`;
    };
    return `<div class="cse-list"><div class="cse-caption">分支 · ${nodes.length} 个节点</div><ul class="cse-tree">${branch(nodes[0])}</ul></div>`;
  }
  function returnedSummary(ctx, nodes, child) {
    const canAccept = child.submitted && !child.accepted && ready(nodes, child);
    return `<div class="cse-child">
    <div class="cse-row">${button(ctx, "node", child.title, "branch", child.id)}<span class="pg-sub">${status2(nodes, child)}</span></div>
    ${child.submitted ? `<div>${ctx.esc(child.summary || "结论未知")}</div>
      ${info(ctx, "证据", child.evidence || "未知，待补充")}
      ${canAccept ? button(ctx, "accept-child", "采纳摘要", "check", child.id, "") : ""}` : '<span class="pg-sub">尚未回传摘要</span>'}
  </div>`;
  }
  function treePage(ctx) {
    const { state, ui: { cases: ui }, esc: e } = ctx;
    const { item: item2, nodes, node } = activeTree(state, ui);
    const row = node.binding && getCase(state, node.binding.id, node.binding.version);
    const group = children(nodes, node);
    const draft = ui.drafts?.[item2.id + "/" + node.id];
    const related = state.cases.candidates.filter((entry2) => entry2.issueId === item2.id && entry2.nodeId === node.id);
    return `<div class="cse-toolbar"><select class="pg-input cse-select" aria-label="专家树关联 Issue" data-cse-select="issue">${issueOptions(ctx, item2.id)}</select>${sessionButton(ctx, item2)}</div>
    <section class="pg-card cse-layout cse-tree-layout">
      ${treeList(ctx, nodes, node)}
      <article class="cse-detail">
       <div class="cse-row"><span class="cse-id">${e(item2.id)} / ${e(node.id)} · ${node.kind === "check" ? "验证分支" : "决策问题"}</span>
         ${node.parent ? button(ctx, "node", "返回上级", "branch", node.parent) : ""}</div>
       <h3>${e(node.title)}</h3>
       <div class="cse-actions">${button(ctx, "add-branch", "新增决策问题", "plus", "question", "")}${button(ctx, "add-branch", "新增验证分支", "plus", "check", "")}</div>
       ${ui.adding ? `<form data-cse-form="branch" class="cse-inset">
         ${input(ctx, "title", ui.adding === "question" ? "待决策的问题" : "要验证的条件", "", "输入主题后自动匹配案例", false, true)}
         <div class="cse-actions"><button class="pg-btn primary" data-cse-confirm="branch">添加并匹配</button>${button(ctx, "cancel-branch", "取消")}</div>
       </form>` : ""}
       <div class="cse-inset">
         <label class="cse-field"><span>${row ? "命中历史案例 · 本次结果仍需验证" : "未命中，可手动关联或创建候选"}</span>
           <select class="pg-input" data-cse-select="binding"><option value="">暂不关联</option>
            ${versions(state).slice().reverse().map((entry2) => `<option value="${e(entry2.id + "@" + entry2.version)}" ${row === entry2 ? "selected" : ""}>${e(ref(entry2) + " · " + entry2.title)}</option>`).join("")}
           </select>
         </label>
         ${row ? `<div>${e(row.method)}</div>` : ""}
         <div class="cse-actions">${row ? button(ctx, "bound-case", "查看案例", "book", row.id) : ""}${button(ctx, "node-candidate", row ? "提出改进" : "创建候选", "plus")}</div>
         ${related.length ? `<div class="cse-actions">${related.map((entry2) => button(ctx, "candidate", entry2.id + " · " + labels2[entry2.status], "file", entry2.id)).join("")}</div>` : ""}
       </div>
       ${group.length ? `<h4>下级回传 · ${group.filter((child) => child.accepted).length} / ${group.length} 已采纳</h4>${group.map((child) => returnedSummary(ctx, nodes, child)).join("")}` : ""}
       <form data-cse-form="summary" class="cse-form">
        <div class="cse-row"><h4>节点摘要</h4><span class="pg-pill">${status2(nodes, node)}</span></div>
        ${input(ctx, "summary", "结论", draft?.summary ?? node.summary ?? "", "只填可核对的结论，请勿填写推理过程", true)}
        ${input(ctx, "evidence", "证据摘要", draft?.evidence ?? node.evidence ?? "", "缺失时结论状态为未知，仅填写合成示例", true)}
        <span class="pg-sub">缺少结论、证据或下级验收时保留未知。修改分支后，上级需重新验收。</span>
        <div class="cse-actions"><button class="pg-btn primary" data-cse-confirm="summary">${node.parent ? "保存并回传上级" : "保存汇总"}</button></div>
       </form>
       ${item2.id === "PG-251" && node.id === "N2" && node.kind === "check" && !group.length ? experiencePanel(ctx, row) : ""}
      </article>
    </section><p class="pg-sub cse-footer">这里按 Issue 手动拆分和验收，未调用专家模型或读取 DSH 会话正文。</p>`;
  }
  function candidateForm(ctx, draft) {
    const { state, esc: e } = ctx;
    const base = draft.base && getCase(state, draft.base.id, draft.base.version);
    const latestBase = base && getCase(state, base.id);
    const recorded = draft.id && draft.status === "accepted";
    return `<article class="cse-detail">
    <div class="cse-row"><h3>${draft.id ? e(draft.id) + " · " + labels2[draft.status] : base ? "提交改进" : "新建候选"}</h3>
      ${!draft.id ? button(ctx, "cancel-new", "取消", "close") : ""}</div>
    ${base ? `<div class="cse-inset">${info(ctx, "版本来源", ref(base) + (historicalRun(base) ? " · " + historicalRun(base) : ""))}
      ${info(ctx, "原方法", base.method)}
      ${!recorded && latestBase.version !== base.version ? `<div class="cse-warn">当前为 v${latestBase.version}。复核后将从 v${base.version} 追加新版本，保留已有版本。</div>` : ""}
    </div>` : ""}
    ${draft.nodeId ? button(ctx, "source-node", draft.issueId + " · " + draft.nodeId + " 来源节点", "branch") : ""}
    ${recorded ? `<p class="cse-method">${e(draft.title)}</p>
      ${info(ctx, "复核说明", draft.evidence)}
      ${info(ctx, "收录版本", ref(draft.result))}
      <div class="cse-actions">${button(ctx, "accepted-case", "查看已收录版本", "book", draft.result.id, "primary")}</div>` : `<form class="cse-form" data-cse-form="candidate">
      ${draft.nodeId || base ? info(ctx, "关联 Issue", draft.issueId) : `<label class="cse-field"><span>关联 Issue</span><select class="pg-input" name="issueId">${issueOptions(ctx, draft.issueId)}</select></label>`}
      ${input(ctx, "title", "案例标题", draft.title, "简述可复用的场景", false, true)}
      ${input(ctx, "method", "处理方法", draft.method, "填写可重复执行的方法", true, true)}
      ${input(ctx, "tools", "工具", draft.tools.join("、"), "用顿号分隔")}
      ${input(ctx, "steps", "复核步骤", draft.steps.join("\n"), "每行一项", true)}
      ${input(ctx, "scope", "适用边界", draft.scope, "说明适用条件和未验证范围")}
      ${input(ctx, "evidence", "复核记录", draft.evidence, "仅填合成观察或手工核对结果，缺失时保持未知", true)}
      ${draft.id ? `<div class="cse-inset">
        <div class="pg-sub">收录需有复核步骤、适用边界及复核记录。仅追加到本机案例库，不代表已执行。</div>
        <label class="cse-check"><input type="checkbox" name="attested">我已人工核对本次改动和适用边界</label>
      </div>` : ""}
      <div class="cse-actions"><button class="pg-btn ${draft.id ? "" : "primary"}" value="save" data-cse-confirm="candidate">${draft.id ? "保存修改" : "提交为候选"}</button>
        ${draft.id ? `<button class="pg-btn quiet" value="return" data-cse-confirm="return">退回修改</button><button class="pg-btn primary" value="approve" data-cse="approve">复核并收录</button>` : ""}
      </div>
    </form>`}
  </article>`;
  }
  function candidatesPage(ctx) {
    const { state, ui: { cases: ui }, esc: e } = ctx;
    const list = state.cases.candidates;
    const draft = ui.draft ?? list.find((entry2) => entry2.id === ui.candidateId) ?? list[0];
    return `<div class="cse-toolbar"><span class="pg-sub">候选经过人工复核后，才能在案例库中检索。</span>${button(ctx, "new", "新建候选", "plus", "", "")}</div>
    <section class="pg-card cse-layout">
      <div class="cse-list"><div class="cse-caption">回流记录 · ${list.length}</div>
        ${list.map((entry2) => `<button type="button" class="cse-entry" data-cse="candidate" data-value="${e(entry2.id)}" aria-pressed="${entry2.id === draft?.id}">
          <span class="cse-id">${e(entry2.id)} · ${labels2[entry2.status]}</span><strong>${e(entry2.title)}</strong><small>${e(entry2.issueId)} · ${known(entry2.evidence) ? "有复核记录" : "证据未知"}</small>
        </button>`).join("")}
        ${list.length ? "" : '<p class="cse-caption">暂无记录</p>'}
      </div>
      ${draft ? candidateForm(ctx, draft) : `<div class="cse-empty">在案例库提出改进，或从专家树的任一节点创建候选。${button(ctx, "library", "浏览案例", "book")}</div>`}
    </section>`;
  }
  function ontologyPage(ctx) {
    const { state, ui: { cases: ui }, esc: e } = ctx;
    const row = getCase(state, ui.id, ui.version) ?? latest(state)[0];
    const item2 = itemFor(state, row.issueId);
    const links = state.cases.links.filter((link2) => link2.caseId === row.id && link2.caseVersion === row.version);
    const peers = latest(state).filter((entry2) => entry2.id !== row.id && entry2.tools.some((tool2) => row.tools.includes(tool2)));
    const vertex = (label, text, glyph, action3, value, emphasis = "") => `<button type="button" class="cse-vertex ${emphasis}" data-cse="${action3}" data-value="${e(value)}">
     ${ctx.icon(glyph, 18)}<small>${e(label)}</small><strong>${e(text)}</strong></button>`;
    return `<div class="cse-toolbar">${selectCase(ctx, row)}<span class="pg-sub">点击节点查看关联对象</span></div>
    <section class="pg-card cse-graph">
      <div class="cse-path">
        ${vertex(item2?.business || row.topic, row.issueId, "link", "issue", row.issueId)}
        <span>沉淀 ${ctx.icon("arrow")}</span>
        ${vertex(ref(row), row.title, "book", "select", row.id, "cse-focus")}
        <span>复用 ${ctx.icon("arrow")}</span>
        ${vertex("会话专家树", "决策与验证分支", "branch", "tree", row.issueId)}
      </div>
      <div class="cse-inset">${info(ctx, "关联工具", row.tools.join("、") || "尚未选定")}${info(ctx, "历史执行", historicalRun(row) || "未知")}${info(ctx, "适用边界", row.scope)}</div>
      <h4>共用工具的案例</h4>
      ${peers.map((entry2) => `<div class="cse-row">${button(ctx, "ontology", entry2.title, "layers", entry2.id)}<span class="pg-sub">${e(entry2.tools.filter((tool2) => row.tools.includes(tool2)).join("、"))}</span></div>`).join("") || '<span class="pg-sub">暂无关联</span>'}
      <h4>复用本版的 Issue</h4>
      <div class="cse-actions">${links.map((link2) => button(ctx, "issue", link2.issueId, "link", link2.issueId)).join("") || '<span class="pg-sub">暂无复用记录</span>'}${button(ctx, "create-issue", "从案例创建 Issue", "plus", row.id, "")}</div>
    </section><p class="pg-sub cse-footer">关联来自本机的业务、需求、案例版本和工具名称。未接入外部知识库。</p>`;
  }
  function show(ctx, values) {
    const ui = ctx.ui.cases;
    Object.assign(ui, { adding: "", creating: false, draft: null, ...values });
    ctx.render();
  }
  function openCase(ctx, row, creating = false) {
    show(ctx, { tab: "library", query: "", id: row.id, version: row.version, creating });
  }
  function newCandidate(ctx, base, origin) {
    const { state, ui: { cases: ui } } = ctx;
    const node = origin?.node;
    const issueId = origin?.item.id ?? base?.issueId ?? ui.issueId ?? state.items[0].id;
    const notes = node && (ui.drafts?.[issueId + "/" + node.id] ?? node);
    const draft = {
      issueId,
      nodeId: node?.id,
      base: base && versionRef(base),
      title: base?.title ?? node?.title ?? "",
      method: base?.method ?? notes?.summary ?? "",
      tools: base?.tools ?? [],
      steps: base?.steps ?? [],
      scope: base?.scope ?? "",
      evidence: notes?.evidence ?? ""
    };
    show(ctx, { tab: "candidates", draft });
  }
  function createIssue(ctx, title) {
    const { state, ui: { cases: ui } } = ctx;
    const row = getCase(state, ui.id, ui.version);
    const source = itemFor(state, row.issueId);
    const number = Math.max(0, ...state.items.map((item2) => Number(/^PG-(\d+)$/.exec(item2.id)?.[1] || 0))) + 1;
    const id = "PG-" + number;
    const link2 = { caseId: row.id, caseVersion: row.version, runId: historicalRun(row), sourceIssueId: row.issueId };
    state.items.unshift({
      id,
      title,
      business: source?.business || row.topic,
      version: source?.version || "待定",
      stage: "discover",
      owner: "待分配",
      summary: row.method,
      next: "核对适用边界 · " + row.scope,
      health: "active",
      criteria: [...row.steps],
      source: ["案例复用", ref(row), row.issueId, link2.runId && "历史参考 " + link2.runId].filter(Boolean).join(" · "),
      sessionId: "",
      ...link2
    });
    state.cases.links.push({ ...link2, issueId: id });
    ui.creating = false;
    ctx.save();
    ctx.render();
    ctx.issue(id);
  }
  function approve(ctx, draft) {
    const { state } = ctx;
    const { nodeId, issueId, base, title, method, tools, steps, evidence: evidence3, scope } = draft;
    const source = base && getCase(state, base.id, base.version);
    const row = {
      id: base?.id ?? "CASE-L" + draft.id.slice(5),
      version: base ? getCase(state, base.id).version + 1 : 1,
      issueId,
      title,
      method,
      tools,
      steps,
      evidence: evidence3,
      scope,
      base,
      runId: "",
      previousRun: source ? historicalRun(source) : "",
      candidateId: draft.id,
      topic: source?.topic ?? itemFor(state, issueId)?.business ?? "本地案例",
      tags: source?.tags ?? title.split(/[\s、，·]+/).filter(Boolean)
    };
    state.cases.versions.push(row);
    const result = versionRef(row);
    const tree2 = state.cases.trees[issueId];
    const node = nodeId && tree2?.find((entry2) => entry2.id === nodeId);
    if (node && !node.binding) {
      invalidate(tree2, node);
      node.binding = result;
    }
    return { ...draft, status: "accepted", result };
  }
  function submitCandidate(ctx, form, action3) {
    const { state, ui: { cases: ui } } = ctx;
    const list = state.cases.candidates;
    const original = ui.draft ?? list.find((entry3) => entry3.id === ui.candidateId) ?? list[0];
    if (!original || original.status === "accepted") return;
    const read = (key2) => form.elements.namedItem(key2)?.value.trim();
    const draft = {
      ...original,
      id: original.id ?? "CAND-" + String(list.length + 1).padStart(3, "0"),
      title: read("title"),
      method: read("method"),
      tools: read("tools").split(/[、，,\n]/).map((value) => value.trim()).filter(Boolean),
      issueId: read("issueId") || original.issueId,
      steps: lines(read("steps")),
      scope: read("scope"),
      evidence: read("evidence"),
      status: action3 === "return" ? "returned" : "pending"
    };
    if (!draft.title || !draft.method) return ctx.toast("请填写案例标题和处理方法");
    const reviewing = action3 === "approve" && original.id;
    if (reviewing && (!draft.steps.some(known) || !known(draft.scope) || !known(draft.evidence))) return ctx.toast("收录前请补充复核步骤、适用边界和复核记录");
    if (reviewing && !form.elements.namedItem("attested").checked) return ctx.toast("请先人工核对，并勾选复核确认");
    const entry2 = reviewing ? approve(ctx, draft) : draft;
    if (original.id) list[list.indexOf(original)] = entry2;
    else list.unshift(entry2);
    ctx.save();
    show(ctx, { tab: "candidates", candidateId: entry2.id });
    ctx.toast(reviewing ? "已在本机收录 " + ref(entry2.result) : "候选已保存 · " + labels2[entry2.status]);
  }
  function commitNode(ctx, tree2, nodeId) {
    ctx.state.cases.trees[tree2.item.id] = tree2.nodes;
    ctx.save();
    show(ctx, { tab: "tree", issueId: tree2.item.id, nodeId });
  }
  function submitTree(ctx, form, kind) {
    const { state, ui: { cases: ui } } = ctx;
    const tree2 = activeTree(state, ui);
    const { item: item2, nodes, node } = tree2;
    if (kind === "branch") {
      const title = form.elements.namedItem("title").value.trim();
      if (!title) return ctx.toast("请填写分支主题");
      const child = { id: "N" + (nodes.length + 1), kind: ui.adding, title, parent: node.id, binding: match(state, title) };
      invalidate(nodes, node);
      nodes.push(child);
      commitNode(ctx, tree2, child.id);
      ctx.toast(child.binding ? "匹配到 " + ref(child.binding) : "未匹配到案例，可创建候选");
      return;
    }
    invalidate(nodes, node);
    node.summary = form.elements.namedItem("summary").value.trim();
    node.evidence = form.elements.namedItem("evidence").value.trim();
    node.submitted = true;
    delete ui.drafts?.[item2.id + "/" + node.id];
    commitNode(ctx, tree2, node.parent ?? node.id);
    ctx.toast(ready(nodes, node) ? node.parent ? "摘要已回传，等待上级验收" : "本机汇总已保存" : "已保存，结论状态仍为未知");
  }
  function act(ctx, control2) {
    const { state, ui: { cases: ui } } = ctx;
    const { cse: action3, value, cseTab } = control2.dataset;
    if (cseTab) return show(ctx, { tab: cseTab });
    const current = () => getCase(state, ui.id, ui.version) ?? latest(state)[0];
    const candidate = () => ui.draft ?? state.cases.candidates.find((entry2) => entry2.id === ui.candidateId) ?? state.cases.candidates[0];
    switch (action3) {
      case "issue":
        return ctx.issue(value);
      case "chat":
        return ctx.chat(value);
      case "clear":
      case "library":
        return show(ctx, { tab: "library", query: "", version: 0 });
      case "select": {
        if (ui.tab === "ontology") return openCase(ctx, current());
        return show(ctx, { tab: "library", id: value, version: Number(control2.dataset.version) });
      }
      case "tree":
        return show(ctx, { tab: "tree", issueId: value, nodeId: "" });
      case "ontology":
        return show(ctx, { tab: "ontology", id: value, version: ui.id === value ? ui.version : 0 });
      case "create-issue":
        return openCase(ctx, current(), true);
      case "cancel-issue":
        return show(ctx, {});
      case "improve":
        return newCandidate(ctx, current());
      case "new":
        return newCandidate(ctx);
      case "cancel-new":
      case "candidate":
        return show(ctx, { tab: "candidates", candidateId: value });
      case "source-node":
        return show(ctx, { tab: "tree", issueId: candidate().issueId, nodeId: candidate().nodeId });
      case "accepted-case":
        return openCase(ctx, candidate().result);
      case "node":
        return show(ctx, { nodeId: value });
      case "add-branch":
        return show(ctx, { adding: value });
      case "cancel-branch":
        return show(ctx, {});
      case "node-candidate":
      case "bound-case": {
        const tree2 = activeTree(state, ui);
        const binding = tree2.node.binding;
        if (action3 === "bound-case") return openCase(ctx, binding);
        return newCandidate(ctx, binding && getCase(state, binding.id, binding.version), tree2);
      }
      case "accept-child": {
        const tree2 = activeTree(state, ui);
        const child = children(tree2.nodes, tree2.node).find((entry2) => entry2.id === value);
        if (!child?.submitted || !ready(tree2.nodes, child)) return ctx.toast("下级证据尚未补齐");
        invalidate(tree2.nodes, tree2.node);
        child.accepted = true;
        return commitNode(ctx, tree2, tree2.node.id);
      }
    }
  }
  function change(ctx, target) {
    const { state, ui: { cases: ui } } = ctx;
    switch (target.dataset.cseSelect) {
      case "review": {
        const panel2 = target.closest("[data-cse-review]");
        const selection2 = Object.fromEntries(axes.map(({ key: key2 }) => [key2, panel2.querySelector(`[data-cse-axis="${key2}"]`).value]));
        panel2.querySelector("[data-cse-verdict]").innerHTML = reviewResult(ctx, selection2, panel2.querySelector("[data-cse-extra]").checked);
        return;
      }
      case "version":
        return show(ctx, { version: Number(target.value) });
      case "case":
        return show(ctx, { id: target.value, version: 0 });
      case "issue":
        return show(ctx, { issueId: target.value, nodeId: "" });
      case "binding": {
        const tree2 = activeTree(state, ui);
        const [id, version2] = target.value.split("@");
        const row = id && getCase(state, id, Number(version2));
        invalidate(tree2.nodes, tree2.node);
        tree2.node.binding = row ? versionRef(row) : null;
        return commitNode(ctx, tree2, tree2.node.id);
      }
    }
  }
  function renderCases(host, ctx) {
    const data = ctx.state.cases ??= {};
    data.versions ??= [];
    data.candidates ??= [];
    data.links ??= [];
    data.trees ??= {};
    const ui = ctx.ui.cases ??= {};
    if (!Object.hasOwn(tabs, ui.tab)) ui.tab = "library";
    const pending = data.candidates.filter((entry2) => entry2.status === "pending").length;
    const page = { library, tree: treePage, candidates: candidatesPage, ontology: ontologyPage }[ui.tab];
    host.innerHTML = `<div class="cse-root">
    <div class="cse-nav"><nav aria-label="案例回流">
      ${Object.entries(tabs).map(([id, title]) => `<button type="button" data-cse-tab="${id}" aria-pressed="${ui.tab === id}">${title}${id === "candidates" && pending ? " · " + pending : ""}</button>`).join("")}
    </nav><span class="pg-sub">合成样例 · 仅本机</span></div>
    ${page(ctx)}
  </div>`;
    host.onclick = (event) => {
      const control2 = event.target.closest("[data-cse-tab], [data-cse]");
      if (control2 && host.contains(control2) && control2.type !== "submit") act(ctx, control2);
    };
    host.onchange = (event) => change(ctx, event.target);
    host.oninput = (event) => {
      const target = event.target;
      if (target.matches("[data-cse-search]")) {
        Object.assign(ui, { query: target.value, id: "", version: 0, creating: false });
        host.querySelector("[data-cse-results]").innerHTML = libraryBody(ctx);
      }
      const form = target.form;
      if (form?.dataset.cseForm === "summary") {
        const { item: item2, node } = activeTree(ctx.state, ui);
        ui.drafts ??= {};
        ui.drafts[item2.id + "/" + node.id] = {
          summary: form.elements.namedItem("summary").value,
          evidence: form.elements.namedItem("evidence").value
        };
      }
      if (form?.dataset.cseForm === "candidate" && target.name !== "attested") {
        const attested = form.elements.namedItem("attested");
        if (attested) attested.checked = false;
      }
    };
    host.onsubmit = (event) => {
      const form = event.target;
      const kind = form.dataset.cseForm;
      if (!kind) return;
      event.preventDefault();
      if (kind === "issue") {
        const title = form.elements.namedItem("title").value.trim();
        return title ? createIssue(ctx, title) : ctx.toast("请填写 Issue 标题");
      }
      if (kind === "candidate") return submitCandidate(ctx, form, event.submitter?.value);
      submitTree(ctx, form, kind);
    };
  }

  // ui/board.mjs
  var count = (n) => '<span class="pg-count">' + n + "</span>";
  var action = (id, label, symbol = "", cls = "", data = "") => `<button type="button" class="pg-btn ${cls}" data-pg-action="${id}" ${data}>${symbol ? icon(symbol, 15) : ""}${esc(label)}</button>`;
  var tool = (id, label, symbol, data = "") => `<button type="button" class="pg-btn quiet pg-ico" data-pg-action="${id}" title="${esc(label)}" aria-label="${esc(label)}" ${data}>${icon(symbol, 17)}</button>`;
  var seg = (rows, on, key2) => `<div class="pg-seg">${rows.map(([k, text, ic]) => `<button type="button" data-pg-action="${key2}" data-val="${esc(k)}" aria-pressed="${on === k}">${ic ? icon(ic, 14) : ""}${esc(text)}</button>`).join("")}</div>`;
  var opts = (list, value) => list.map((x) => `<option value="${esc(x)}" ${value === x ? "selected" : ""}>${esc(x)}</option>`).join("");
  var avatar = (who) => `<span class="pg-av c${Math.max(0, owners.indexOf(who))}">${esc(who?.slice(0, 1) || "我")}</span>`;
  var age = (r) => {
    const ms = Date.parse(r.modified);
    if (!Number.isFinite(ms)) return r.source === "DevOps 样例" ? "DevOps" : r.source || "演练";
    const min = Math.max(0, Math.floor((Date.now() - ms) / 6e4));
    return min < 1 ? "刚刚" : min < 60 ? min + " 分钟前" : new Date(ms).toLocaleDateString("zh-CN");
  };
  function card(r) {
    const step = stageKeys.indexOf(r.stage);
    return `<button class="pg-ticket pg-${r.health}" type="button" data-issue="${esc(r.id)}">
    <div class="pg-line"><b>${esc(r.id)}</b><span>${esc(age(r))}</span>${r.sessionId ? icon("chat", 14) : ""}</div>
    <div class="pg-ticket-title">${esc(r.title)}</div>
    <div class="pg-line pg-mini"><span>${esc(r.version)}</span><em>${esc(r.business)}</em>${avatar(r.owner)}<small>${esc(r.owner)}</small></div>
    <div class="pg-bottom"><span>${esc(r.next)}</span><span aria-label="${stages[r.stage]}" class="pg-bars">${stageKeys.map((s, i) => `<i class="${i <= step ? "lit" : ""}"></i>`).join("")}</span></div>
  </button>`;
  }
  function line(r) {
    return `<button class="pg-record pg-${r.health}" type="button" data-issue="${esc(r.id)}">
   <span class="pg-code">${esc(r.id)}</span><span class="pg-rec-title">${esc(r.title)}</span>
   <span>${esc(stages[r.stage])}</span><span class="pg-row">${avatar(r.owner)}${esc(r.owner)}</span>
   <span class="pg-state">${esc(r.next)}</span>${icon("right", 14)}
  </button>`;
  }
  function band(list) {
    const mine = list.filter((x) => x.health === "attention"), wait = list.filter((x) => x.health === "waiting").length;
    const active = list.filter((x) => x.health === "active").length;
    return `<div class="pg-band">
  <div class="pg-counter"><div><strong>${mine.length}</strong>件需要你决定</div>
   <span>${wait} 项等协作 · ${active} 项执行中</span>
  </div>${mine.length ? mine.slice(0, 3).map((r) => `<button class="pg-decision" data-issue="${esc(r.id)}">
   <div class="pg-row"><small>${esc(r.id)}</small><span>${esc(heading(r))} ${icon("arrow", 13)}</span></div>
   <b>${esc(r.title)}</b><p>${esc(r.next)}</p></button>`).join("") : '<div class="pg-clear-state">' + icon("check", 19) + " 当前范围没有待决定事项</div>"}
 </div>`;
  }
  function cards(rows, ui) {
    const list = filtered({ items: rows }, ui.filter);
    if (!list.length) return `<div class="pg-empty">${icon("search", 25)}<strong>没有匹配的需求</strong>${action("clear", "清空筛选", "reset")}</div>`;
    if (ui.view === "list") return `<div class="pg-card pg-records">${list.map(line).join("")}</div>`;
    if (ui.view === "focus") {
      const todo = list.filter((r) => r.health === "attention");
      const open = list.filter((r) => r.health === "waiting");
      return `<div class="pg-group"><h3>待我处理 ${count(todo.length)}</h3>${todo.length ? todo.map(line).join("") : '<p class="pg-sub">当前无待处理事项</p>'}</div>
   <div class="pg-group"><h3>等待协作 ${count(open.length)}</h3>${open.length ? open.map(line).join("") : '<p class="pg-sub">当前无协作阻塞</p>'}</div>`;
    }
    const groups = ui.view === "version" ? [...new Set(list.map((r) => r.version))].sort((a, b) => b.localeCompare(a, void 0, { numeric: true })).map((x) => [x, x]) : Object.entries(stages);
    return `<div class="pg-columns" style="--columns:${groups.length}">${groups.map(([key2, title], i) => {
      const items = list.filter((r) => r[ui.view === "version" ? "version" : "stage"] === key2).sort((a, b) => Number(b.health === "attention") - Number(a.health === "attention"));
      return `<section class="pg-col pg-step${i % 5}"><div class="pg-col-head"><i></i>${esc(title)}${count(items.length)}</div>
      ${items.map(card).join("") || '<div class="pg-placeholder">暂无需求</div>'}</section>`;
    }).join("")}</div>`;
  }
  function board(host, ctx) {
    const { state, ui } = ctx, f = ui.filter;
    host.innerHTML = `<div data-focus-band></div><div class="pg-controls">
  <label class="pg-search">${icon("search", 16)}<input id="pg-q" value="${esc(f.search || "")}" placeholder="搜索编号、需求或负责人" autocomplete="off" aria-label="搜索需求"><kbd>/</kbd></label>
  ${seg([["stage", "按阶段", "grid"], ["version", "按版本", "layers"], ["focus", "专注", "focus"], ["list", "列表", "list"]], ui.view, "view")}
  <select class="pg-input" id="pg-business" aria-label="筛选业务"><option value="">全部业务</option>${opts(names, f.business)}</select>
  <select class="pg-input" id="pg-version" aria-label="筛选版本"><option value="">全部版本</option>${opts([...new Set(state.items.map((r) => r.version))], f.version)}</select>
  <label class="pg-check"><input type="checkbox" id="pg-focus" ${f.focus ? "checked" : ""}>只看需我处理</label>
  <span class="pg-total"></span></div><div data-pg-board></div>`;
    function update2() {
      const rows = filtered(state, { ...f, focus: false });
      host.querySelector("[data-focus-band]").innerHTML = band(rows);
      host.querySelector(".pg-total").textContent = filtered(state, f).length + " / " + state.items.length;
      host.querySelector("[data-pg-board]").innerHTML = cards(state.items, ui);
    }
    host.querySelector("#pg-q").oninput = (e) => {
      f.search = e.target.value;
      update2();
    };
    host.querySelector("#pg-business").onchange = (e) => {
      f.business = e.target.value;
      update2();
    };
    host.querySelector("#pg-version").onchange = (e) => {
      f.version = e.target.value;
      update2();
    };
    host.querySelector("#pg-focus").onchange = (e) => {
      f.focus = e.target.checked;
      update2();
    };
    update2();
  }
  var attr = (id) => 'data-val="' + esc(id) + '"';
  var metric = (r) => r.id === "PG-251" ? ["3 种状态", "首发卡片"] : r.id === "PG-253" ? ["2 个卡位", "按展示核验"] : r.id === "PG-247" ? ["−¥20", "展示样例"] : ["v" + (r.version?.replace(/^v/, "") || "1.0"), "当前版本"];
  var purpose = { discover: ["产品 · 澄清与原型", "对照页面状态和需求口径，先稳定本版交互。"], design: ["SE · 测试方案", "拆分验收口径、风险、端云变更与测试范围。"], build: ["开发 · 端云联调", "分开跟踪端侧与云侧，合并后再核对运行版本。"], verify: ["测试 · 证据复核", "分别核对预期序列与实际回执，缺少证据时不签收。"], release: ["交付 · 版本回看", "复核归档结果、例外与可复用的检查步骤。"] };
  function surface(r, state) {
    const weight = r.stage === "verify" ? ["tool", "hero", "criteria", "team"] : ["hero", "tool", "criteria", "team"];
    const reasons2 = recommend(r.title + " " + r.summary, state);
    return {
      surfaceId: "pg-" + r.id + "-overview",
      version: 1,
      order: weight,
      data: {
        title: r.title,
        summary: r.summary,
        stage: r.stage,
        criteria: r.criteria ?? [],
        tag: r.business,
        metric: metric(r),
        signal: r.next,
        stories: r.stories?.length ?? 0,
        session: r.sessionId || null,
        case: reasons2[0]?.id || null
      },
      components: { hero: { kind: "Summary" }, tool: { kind: "StageTool", title: purpose[r.stage]?.[0] || "交付物", description: purpose[r.stage]?.[1] || "" }, criteria: { kind: "Acceptance" }, team: { kind: "Activities" } }
    };
  }
  function surfaceUI(r, ctx) {
    const model = surface(r, ctx.state), d = model.data;
    const at = r.stage === "discover" && r.id === "PG-251";
    const out = {
      Summary: () => `<section class="pg-feature"><div><div class="pg-small-label">${esc(d.tag)}　·　${esc(stages[r.stage])}</div><h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p></div>
   <div class="pg-metric"><b>${esc(d.metric[0])}</b><small>${esc(d.metric[1])}</small></div></section>`,
      StageTool: (c) => `<section class="pg-tool-card"><div class="pg-row">${icon("layers")}<b>${esc(c.title)}</b><span class="pg-pill">本地演练</span></div><p>${esc(c.description)}</p>
   <div class="pg-tool-row"><b>当前动作</b><span>${esc(d.signal)}</span></div>
   <div class="pg-tool-row"><b>验收口径</b><span>${d.criteria.length} 条　·　${d.stories} 个已拆分 Story</span></div>
   <div class="pg-tool-row"><b>专家经验</b><span>${d.case ? "已匹配 " + esc(d.case) + "，需重新核验" : "尚未命中，可从当前任务建立候选"}</span></div>
   <div class="pg-row pg-wrap">${at ? action("to-studio", "打开原型工坊", "studio", "primary", attr(r.id)) : action("tab", r.stage === "verify" ? "核验端云证据" : "打开需求交付物", "layers", "primary", attr(r.stage === "verify" ? "evidence" : "work"))}
    ${action("tree", "查看专家树", "branch", "", attr(r.id))}${action("team", "编队分工", "user", "", attr(r.id))}${action("chat", "和助手对话", "chat", "quiet", attr(r.id))}
   </div></section>`,
      Acceptance: () => `<section class="pg-section"><h3>验收口径 · ${d.criteria.length} 条</h3>${d.criteria.map((c) => `<div class="pg-criterion">${icon("circle", 13)}<span>${esc(c)}</span></div>`).join("")}<p class="pg-sub">口径仅供核对，不代表当前版本已通过。</p></section>`,
      Activities: () => `<section class="pg-section"><h3>需求记录</h3>
    ${(r.notes || []).slice(0, 3).map((n) => `<div class="pg-criterion">${icon("clock", 14)}${esc(n.note)}</div>`).join("") || '<p class="pg-sub">还没有本地更新</p>'}
    <div class="pg-row">${action("tab", "添加记录", "plus", "quiet", attr("notes"))}${r.sessionId ? action("chat", "回到原会话", "chat", "quiet", attr(r.id)) : ""}</div>
  </section>`
    };
    return model.order.map((k) => {
      const c = model.components[k];
      return out[c.kind](c);
    }).join("");
  }
  function drawer(ctx) {
    const r = ctx.get(ctx.ui.issue);
    if (!r) return "";
    const tab = ctx.ui.issueTab;
    const full = !!ctx.ui.wide;
    return `<div class="pg-shade" data-pg-action="dismiss"></div>
 <section class="pg-drawer ${full ? "pg-wide" : ""}" role="dialog" aria-label="需求 ${esc(r.id)}">
  <header class="pg-drawer-head"><div class="pg-row"><b class="pg-code">${esc(r.id)}</b><span class="pg-pill">${esc(r.business)}</span><small>${esc(r.source)}</small><span class="pg-grow"></span>
    ${action("chat", r.sessionId ? "原会话" : "对话", "chat", "", attr(r.id))}${tool("wide", full ? "恢复宽度" : "展开详情", "expand")}${tool("dismiss", "关闭需求详情", "close")}</div>
   <h2>${esc(r.title)}</h2>
   <div class="pg-row pg-sub">${avatar(r.owner)}${esc(r.owner)}<span>·</span>${esc(r.version)}<span class="pg-grow"></span><span>${esc(heading(r))}</span></div>
   <div class="pg-steps">${stageKeys.map((k, i) => `<div class="${k === r.stage ? "current" : i < stageKeys.indexOf(r.stage) ? "passed" : ""}"><i></i>${esc(stages[k])}</div>`).join("")}</div>
  </header>
  <div class="pg-drawer-scroll">
   ${r.health === "attention" || r.health === "waiting" ? `<div class="pg-intervene"><div class="pg-row">${icon(r.health === "attention" ? "alert" : "clock", 17)}<b>${esc(r.next)}</b></div>
    <div class="pg-row pg-wrap">${r.id === "PG-251" ? action("to-studio", "对照原型", "studio", "primary", attr(r.id)) : r.id === "PG-247" ? action("resolve", "采用券包折叠", "check", "primary", attr(r.id)) : action("tab", "查看本轮证据", "checklist", "", attr("evidence"))}
    ${action("tab", "记录处理意见", "file", "quiet", attr("notes"))}${["PG-251", "PG-253"].includes(r.id) ? action("relay", "私聊协作", "chat", "quiet") : ""}</div></div>` : ""}
   <nav class="pg-tabs">${[["summary", "概览"], ["work", "工作区"], ["evidence", "验收证据"], ["trace", "对话轨迹"], ["notes", "记录"], ["dsl", "布局 DSL"]].map(([k, label]) => `<button type="button" aria-pressed="${k === tab}" data-pg-action="tab" data-val="${k}">${label}</button>`).join("")}</nav>
   <div class="pg-draw-content">${tab === "summary" ? surfaceUI(r, ctx) : tab === "dsl" ? '<p class="pg-sub">此页展示实际驱动概览的本地声明式布局。仅用于演练，未对接远程 A2UI 服务。</p><pre class="pg-json">' + esc(JSON.stringify(surface(r, ctx.state), null, 2)) + "</pre>" : tab === "notes" ? `<form data-pg-form="note" class="pg-form"><label>本次处理意见<textarea class="pg-input" name="text" required maxlength="700" placeholder="记录影响范围、下一步或仍需补齐的证明"></textarea></label>
    <label>任务状态<select name="status" class="pg-input">${["attention", "active", "waiting"].map((k) => `<option value="${k}" ${r.health === k ? "selected" : ""}>${esc(labels[k])}</option>`).join("")}</select></label>
    <div class="pg-row">${action("dismiss", "取消")}<button class="pg-btn primary" type="submit">保存记录</button></div></form>
    ${(r.notes || []).map((n) => `<div class="pg-criterion">${esc(n.note)}</div>`).join("")}` : ""}
   </div></div>
 </section>`;
  }
  function fillDrawer(host, ctx) {
    const r = ctx.get(ctx.ui.issue), tab = ctx.ui.issueTab;
    if (!r) return;
    const sub = host.querySelector(".pg-draw-content");
    if (tab === "work" || tab === "evidence") renderWorkspace(sub, ctx, r, tab);
    if (tab === "trace") ctx.renderLive(sub, r);
  }
  function modal(ctx) {
    const mode = ctx.ui.layer;
    if (!mode) return "";
    const id = newId(ctx.state);
    let m = "", title = "";
    if (mode === "import") {
      title = "从 DevOps 导入";
      m = `<p class="pg-sub">本轮仅使用离线候选，不会访问真实平台。</p><form class="pg-form" data-pg-form="import">
   ${inbound().map((x) => {
        const done = !!ctx.get(x.id);
        return `<label class="pg-import"><input type="checkbox" name="ids" value="${x.id}" ${done ? "disabled" : ""}><div><b>${esc(x.title)}</b><div class="pg-sub">${x.id}　${x.business} · ${x.version}</div></div>${done ? "<small>已导入</small>" : ""}</label>`;
      }).join("")}
   <div class="pg-foot">${action("dismiss", "取消")}<button type="submit" class="pg-btn primary">导入选中需求</button></div></form>`;
    } else if (mode === "create") {
      title = "创建 Issue";
      m = `<form class="pg-form" data-pg-form="create"><label>标题<input name="title" class="pg-input" placeholder="需要解决什么问题？" maxlength="100" required></label>
    <div class="pg-cols2"><label>业务<select name="biz" class="pg-input">${opts(names, ctx.ui.filter.business)}</select></label><label>负责人<select name="owner" class="pg-input">${opts(owners, "宋宁")}</select></label></div>
    <label>问题描述<textarea name="desc" class="pg-input" maxlength="1000" placeholder="补充背景、预期与可复核的现象"></textarea></label>
    <div class="pg-foot"><span class="pg-sub">${id} · 本机保存</span><span class="pg-grow"></span>${action("dismiss", "取消")}<button type="submit" class="pg-btn primary">创建 Issue</button></div></form>`;
    } else if (mode === "help") {
      title = "本机工作台";
      m = `<div class="pg-info">
    <p><b>专属汇报</b>　在每个业务页右上角查看本机进度和需你核对的审批。点击绿色连接状态可检查插件。</p>
    <p><b>本机 DSH</b>　使用官方 0.4.0-alpha.1 预览版源码构建，独立 SQLite 会话和工作区，默认由本地规则生成回复。${ctx.account ? "当前工作区按已核验的账号隔离。退出登录将关闭这个工作区的本地服务。" : "没有使用你的正式账号与会话。"}</p>
    <p><b>实际执行</b>　在对话中输入「读取演练」「写入演练」「上一条是什么」或「长回复」。写入仅限本次进程的内存计数，需要在官方会话批准。</p>
    <p><b>合成业务</b>　需求、私聊、远端 Bot、测试回执和门户均为本机演练，不对外发送、不进行交易，不代表企业验收。</p>
    <p><b>只读插件</b>　侧栏的 HiLog 工作台可打开已获准的本地日志。切换离开该插件后不保留文件内容。</p>
    <p class="pg-sub">${ctx.account ? "BotGo UAT 0.3.0" : "BotGo 0.2.1 · 评审版"}　·　上游 e018ed8b</p>${action("connections", "查看插件连接", "shield") + action("brief", "向我汇报", "agent", "quiet")}</div>`;
    }
    return `<div class="pg-shade" data-pg-action="dismiss"></div><section role="dialog" aria-label="${title}" class="pg-modal"><div class="pg-row"><h2>${title}</h2><span class="pg-grow"></span>${tool("dismiss", "关闭", "close")}</div>${m}</section>`;
  }
  function submit(form, ctx) {
    const { ui, state } = ctx, f = new FormData(form);
    if (form.dataset.pgForm === "create") {
      const title = f.get("title").trim();
      if (!title) return ctx.toast("请输入标题");
      const r = item(Number(newId(state).slice(3)), names.indexOf(f.get("biz")), title, 0, owners.indexOf(f.get("owner")), "attention", "补充验收口径", f.get("desc").trim());
      r.source = "本地 Issue";
      state.items.unshift(r);
      addNote(state, r, "创建本地 Issue");
      ctx.save();
      ui.filter = {};
      ctx.issue(r.id);
      return;
    }
    if (form.dataset.pgForm === "import") {
      const ids2 = f.getAll("ids"), rows = inbound().filter((r) => ids2.includes(r.id) && !ctx.get(r.id));
      if (!rows.length) return ctx.toast("请选择未导入的需求");
      for (const r of rows) addNote(state, r, "从本地候选导入");
      state.items.unshift(...rows);
      ui.filter = {};
      ui.layer = null;
      ui.view = "stage";
      ctx.save();
      ctx.render();
      ctx.toast("已导入 " + rows.length + " 条离线需求");
      return;
    }
    if (form.dataset.pgForm === "note") {
      const r = ctx.get(ui.issue), note = f.get("text").trim();
      if (!note) return ctx.toast("请先填写意见");
      const next = f.get("status");
      if (next === "waiting" && r.health !== "waiting") r.waitingSince = (/* @__PURE__ */ new Date()).toISOString();
      if (next !== "waiting") delete r.waitingSince;
      r.next = note.slice(0, 70);
      r.health = next;
      addNote(state, r, note);
      ctx.save();
      ctx.issue(r.id);
      ctx.toast("已记录本次处理意见");
    }
  }

  // modules/relay-rules.mjs
  var samples3 = [
    ["plain", "“可以” · 无引用"],
    ["PG-251", "引用 PG-251 · 详情返回曝光"],
    ["PG-253", "引用 PG-253 · 两个卡位计数"],
    ["stale", "引用旧版本"],
    ["stranger", "其他同事回复"],
    ["echo", "本人消息回声"],
    ["bot", "对方的自动回复"]
  ];
  var replyBy = { [peer]: "林然", self: "我", other: "其他同事" };
  function newRelay() {
    return { manual: false, offline: false, events: [], backlog: [] };
  }
  function isRead(relay, id) {
    return relay.events.some((event) => event.kind === "read" && event.ref === id);
  }
  function threadFor(relay, items, id) {
    const current = currentQuestion(relay.events, items, id);
    const answer = matchedAnswer(relay, current);
    const receipt2 = answer && relay.events.find((event) => event.kind === "receipt" && event.ref === answer.id);
    return { ...current, answer, receipt: receipt2, read: !!answer && isRead(relay, answer.id) };
  }
  function inboxFor(relay) {
    return relay.events.filter((event) => event.route === "inbox" && !isRead(relay, event.id));
  }
  function getRelaySummary(state) {
    const relay = state.relay;
    if (!relay || !relay.backlog.length && relay.events.every((e) => e.kind === "cancel-preview")) {
      return { pending: 0, resolved: 0, latest: "" };
    }
    const threads = questions.map((q) => threadFor(relay, state.items, q.id));
    const pending = inboxFor(relay).length + threads.filter((t) => !t.inactive && !t.closed && (!t.sent || t.answer && !t.read)).length;
    const resolved = threads.filter((t) => t.answer).length;
    const latest2 = relay.events.findLast((event) => threads.some((t) => t.answer === event) || event.route === "inbox");
    return { pending, resolved, latest: latest2?.detail || (relay.backlog.length ? "离线消息待补读" : "") };
  }
  function nextId(relay) {
    const seen = new Set([...relay.events, ...relay.backlog].map((event) => event.id));
    let key2, offset = relay.events.length + relay.backlog.length;
    do {
      key2 = "WL-" + String(++offset).padStart(3, "0");
    } while (seen.has(key2));
    return key2;
  }
  function previewFor(relay, items, id, wording = "specific") {
    const { question, item: item2, sent, answer, receipt: receipt2, closed, inactive } = threadFor(relay, items, id);
    if (!question || !item2?.version || relay.offline || closed || inactive || !["specific", "same"].includes(wording)) return null;
    const common = { id: nextId(relay), issue: id, version: item2.version, to: peer, sessionId: item2.sessionId || "" };
    if (!sent) {
      return {
        ...common,
        kind: "question",
        ref: "",
        wording,
        text: questionText(question, item2.version, wording)
      };
    }
    if (!answer || receipt2 || relay.manual) return null;
    return {
      ...common,
      kind: "receipt",
      ref: answer.id,
      text: "收到，谢谢！" + id + " 的这条回复我会再核对。"
    };
  }
  function makeSample(relay, items, key2) {
    if (!samples3.some(([value]) => value === key2)) return null;
    const selected = questions.find((q) => q.id === key2);
    const sent = key2 === "plain" ? void 0 : selected ? threadFor(relay, items, key2).sent : relay.events.findLast((event) => event.kind === "question");
    if (key2 !== "plain" && !sent) return null;
    const from = key2 === "echo" ? "self" : key2 === "stranger" ? "other" : peer;
    const ref2 = sent?.id || "";
    const version2 = key2 === "stale" ? "旧版 " + sent.version : ref2 ? sent.version : "";
    return {
      id: nextId(relay),
      from,
      author: key2 === "bot" ? "automatic" : "human",
      name: replyBy[from],
      ref: ref2,
      version: version2,
      issue: ref2 ? sent.issue : "",
      sessionId: ref2 ? sent.sessionId : "",
      text: selected ? answerText(selected, sent.wording) : key2 === "bot" ? "自动回复，已收到。" : key2 === "echo" ? sent.text : "可以"
    };
  }
  function classify(relay, items, message) {
    const hold = (detail2) => ({ route: "held", detail: detail2 });
    const inbox = (detail2) => ({ route: "inbox", detail: detail2 });
    if (message.from === "self") return hold("本人回声已忽略");
    if (message.from !== peer) return hold("发件人不符，已隔离");
    if (message.author !== "human") return hold("自动消息已拦截，不触发回执");
    if (!message.ref) return inbox("无引用，仅放入我的待办");
    const originals = relay.events.filter((event) => event.id === message.ref);
    const original = originals.length === 1 && originals[0].kind === "question" && originals[0];
    if (!original || original.to !== message.from || original.issue !== message.issue) {
      return hold("引用与原问题不符，已隔离");
    }
    const current = threadFor(relay, items, original.issue);
    if (current.inactive || current.closed || relay.events.some((e) => e.ref === original.id && (e.kind === "close" || e.kind === "reset"))) {
      return hold("原问题已关闭，已隔离，不会转给其他会话");
    }
    if (!matchesSession(original, message) || original.sessionId !== (current.item.sessionId || "") || original.sessionId && items.some((item2) => item2 !== current.item && item2.sessionId === original.sessionId)) {
      return hold("原会话绑定不符，已隔离");
    }
    if (original.version !== message.version || current.sent?.id !== original.id) {
      return hold("版本已过期，已隔离");
    }
    if (current.answer) return inbox("同一问题有后续回复，待本人核对");
    if (message.text !== answerText(current.question, original.wording)) return inbox("回复内容待本人核对");
    return { route: "matched", detail: original.issue + " 已收到结论，待人工续接" };
  }
  function append(relay, event, at) {
    return { ...relay, events: [...relay.events, { ...event, at }] };
  }
  function receive(relay, items, message, at) {
    if (typeof message?.id !== "string" || !message.id || message.id.trim() !== message.id || message.id.length > 180 || relay.events.some((e) => e.id === message.id) || relay.backlog.some((e) => e.id === message.id)) {
      return { relay, notice: "已跳过重复消息，未新增待办" };
    }
    if (relay.offline) {
      return { relay: { ...relay, backlog: [...relay.backlog, message] }, notice: "已留在离线队列，恢复后补读" };
    }
    const result = classify(relay, items, message);
    const event = { ...message, kind: "incoming", ...result };
    return { relay: append(relay, event, at), notice: result.detail };
  }
  function stepRelay(relay, items, action3, at) {
    const record2 = (change2, event) => ({
      relay: append({ ...relay, ...change2 }, event, at),
      notice: event.detail
    });
    switch (action3.type) {
      case "cancel":
      case "confirm": {
        const draft = previewFor(relay, items, action3.preview?.issue, action3.preview?.wording);
        if (!draft || action3.id && action3.id !== draft.issue || Object.keys(draft).some((key2) => draft[key2] !== action3.preview[key2])) {
          return { relay, notice: "预览已失效，请重新预览" };
        }
        if (action3.type === "cancel") {
          return record2({}, { kind: "cancel-preview", id: draft.id, issue: draft.issue, detail: "本人取消预览，未发送" });
        }
        const detail2 = draft.issue + (draft.kind === "question" ? " 已模拟发问，等林然回复" : " 已模拟发送回执");
        return record2({}, { ...draft, detail: detail2 });
      }
      case "close":
      case "reset": {
        const { sent, closed, inactive } = threadFor(relay, items, action3.id);
        if (!sent || sent.id !== action3.ref || inactive || closed !== (action3.type === "reset")) {
          return { relay, notice: "原问题已变更，请核对问题编号" };
        }
        return record2({}, {
          kind: action3.type,
          ref: sent.id,
          issue: sent.issue,
          version: sent.version,
          sessionId: sent.sessionId,
          detail: closed ? "此题已重置，重新发问将使用新编号" : "此题已关闭，原引用不再有效"
        });
      }
      case "simulate": {
        const message = makeSample(relay, items, action3.key);
        if (!message) return { relay, notice: "请先预览并确认对应的模拟私聊" };
        return receive(relay, items, message, at);
      }
      case "manual":
        return record2({ manual: !relay.manual }, {
          kind: "mode",
          detail: relay.manual ? "已交回自动回复，仅自动拟稿" : "本人已接管，暂停自动拟稿"
        });
      case "offline": {
        if (!relay.offline) {
          return record2({ offline: true }, { kind: "mode", detail: "开始模拟离线，暂停收发" });
        }
        const messages = relay.backlog;
        const result = record2({ offline: false, backlog: [] }, {
          kind: "mode",
          detail: "模拟恢复，补读 " + messages.length + " 条消息"
        });
        for (const message of messages) {
          result.relay = receive(result.relay, items, message, at).relay;
        }
        return result;
      }
      case "replay": {
        const last = relay.backlog.at(-1) || relay.events.findLast((event) => event.kind === "incoming");
        return last ? receive(relay, items, last, at) : { relay, notice: "暂时没有消息可补读" };
      }
      case "read": {
        const message = relay.events.find((event) => event.id === action3.id);
        if (!["matched", "inbox"].includes(message?.route) || isRead(relay, action3.id)) {
          return { relay, notice: "没有可标记的消息" };
        }
        return record2({}, { kind: "read", ref: action3.id, detail: "本人已查看，仅移出未读待办" });
      }
      default:
        return { relay, notice: "未识别的演练操作" };
    }
  }

  // modules/relay.mjs
  function historyOf(ctx, id) {
    const draft = replyDraft(ctx.state, id);
    const runs = ctx.live?.().replyRuns ?? [];
    return { draft, run: runs.find((r) => matchesReply(draft?.resume, r)) };
  }
  function renderDestination(ctx, id) {
    const { esc: esc2, icon: icon2 } = ctx;
    const { draft, run } = historyOf(ctx, id);
    if (!draft) return "<small>发问时没有唯一会话，或关联已失效。结论只保留在本机。</small>";
    if (!run) return `<button type="button" class="pg-btn primary" data-rly="continue" data-id="${esc2(id)}" data-ref="${esc2(draft.resume.questionId)}">
    ${icon2("chat", 15)}在原会话继续</button>
    <small>只打开已绑定的 DSH 草稿，需本人确认发送。</small>`;
    const complete = run.status === "completed" && run.runReceiptId;
    const status5 = complete ? "本机 DSH 已完成此回合" : run.status === "running" ? "DSH 正在执行" : run.status === "reserved" ? "等待 DSH 记录本次输入" : "未能核实执行结果";
    return `<div data-rly-run="${esc2(run.status)}">
    <b>${esc2(status5)}</b>
    <button type="button" class="pg-btn quiet" data-rly="open-run" data-id="${esc2(id)}" data-ref="${esc2(run.questionId)}">${icon2("chat", 15)}查看原会话</button>
    <small>${complete ? "本地回执 " + esc2(run.runReceiptId.slice(0, 17)) + "… · 仅证实该会话回合结束" : "请核对原会话，不会再次提交。"}</small>
    <details><summary>消息与回合凭据</summary>
      <small>原问题 ${esc2(run.questionId)} · 回复 ${esc2(run.messageId)} · ${esc2(run.issueId)} ${esc2(run.version)}</small>
      <small>DSH 请求 ${esc2(run.requestId)}</small>
      ${complete ? `<small>回合 ${run.turn} · 开始 #${run.startSeq} → 用户 #${run.userSeq} → 助手 #${run.assistantSeq} → 结束 #${run.endSeq}</small>
      <small>本地派生 runReceiptId</small><code style="overflow-wrap:anywhere;white-space:normal">${esc2(run.runReceiptId)}</code>` : ""}
    </details></div>`;
  }
  function refreshReplyRuns(host, ctx) {
    for (const slot of host.querySelectorAll("[data-rly-destination]")) {
      const id = slot.dataset.rlyDestination;
      const { run } = historyOf(ctx, id);
      const state = run?.status || "";
      if ((slot.querySelector("[data-rly-run]")?.dataset.rlyRun || "") === state) continue;
      slot.innerHTML = renderDestination(ctx, id);
      const badge = slot.closest("[data-rly-thread]")?.querySelector(".rly-status");
      if (badge) badge.textContent = badgeFor(run);
    }
  }
  function badgeFor(run) {
    return run?.status === "completed" ? "本轮已结束" : run?.status === "running" ? "续接中" : run ? "待核对" : "待人工续接";
  }
  function renderRelay(host, ctx) {
    const { esc: esc2, icon: icon2, state } = ctx;
    const ui = ctx.ui.relay ??= { sample: "plain" };
    const relay = state.relay || newRelay();
    const items = state.items;
    const inbox = inboxFor(relay);
    const sample2 = makeSample(relay, items, ui.sample);
    const canReplay = relay.backlog.length || relay.events.some((event) => event.kind === "incoming");
    function button3(action3, label, { id = "", ref: ref2 = "", glyph = "", style = "", disabled = false } = {}) {
      return `<button type="button" class="pg-btn ${style}" data-rly="${action3}" data-id="${esc2(id)}"
      ${ref2 ? `data-ref="${esc2(ref2)}"` : ""} ${disabled ? "disabled" : ""}>${glyph ? icon2(glyph, 15) : ""}${esc2(label)}</button>`;
    }
    function preview2(draft) {
      return `<div class="rly-preview" role="group" aria-label="本人预览">
      <strong>我 → 林然（产品）</strong><span>团队普通私聊 · 仅本机演练</span>
      <small>${esc2(draft.issue)} ${esc2(draft.version)} · 会话 ${esc2(draft.sessionId || "未绑定，仅保留本机结论")}</small>
      ${draft.ref ? `<small>引用林然的回复 ${esc2(draft.ref)}</small>` : ""}
      <p>${esc2(draft.text)}</p>
      <div class="rly-line rly-end">
        ${button3("cancel", "取消", { id: draft.issue, ref: draft.id, style: "quiet" })}
        ${button3("confirm", "本人确认，模拟发送", { id: draft.issue, ref: draft.id, glyph: "send", style: "primary" })}
      </div>
    </div>`;
    }
    function thread({ id, subject, ask }) {
      const { item: item2, sent, answer, receipt: receipt2, read, closed, inactive } = threadFor(relay, items, id);
      if (!item2) return "";
      const draft = previewFor(relay, items, id, ui.preview?.issue === id ? ui.preview.wording : void 0);
      const showPreview = draft && ui.preview && Object.keys(draft).every((key2) => ui.preview[key2] === draft[key2]);
      const badge = inactive ? "需求已结束" : closed ? "问题已关闭" : answer ? badgeFor(historyOf(ctx, id).run) : sent ? "等林然回复" : "待本人确认";
      const bound = item2.sessionId?.trim();
      const session = bound ? `<code title="${esc2(bound)}">${esc2(bound)}</code>` : "待绑定";
      return `<article class="rly-thread" data-rly-thread="${esc2(id)}">
      <div class="rly-line">
        <button class="rly-jump" type="button" data-rly="issue" data-id="${esc2(id)}">${esc2(id)} ${icon2("right", 13)}</button>
        <strong>${esc2(subject)}</strong><span class="rly-muted">${esc2(item2.version)}</span>
        <span class="rly-status ${answer ? "rly-received" : ""}">${badge}</span>
      </div>
      <p>${esc2(sent?.wording === "same" ? sent.text : ask)}</p>
      ${sent ? `<div class="rly-ref">${icon2("link", 13)} 林然 · 已模拟发问 ${esc2(sent.id)}</div>` : ""}
      ${answer ? `<div class="rly-conclusion">
        <div class="rly-line"><strong>林然的结论</strong><small>引用 ${esc2(answer.ref)} → ${esc2(id)}</small></div>
        <p>${esc2(answer.text)}</p>
        <div class="rly-line">
          <div data-rly-destination="${esc2(id)}">${renderDestination(ctx, id)}</div>
          ${read ? "<small>已查看</small>" : button3("read", "标为已查看", { id: answer.id, style: "quiet" })}
        </div>
      </div>` : ""}
      <div class="rly-line rly-footer">
        <span class="rly-session">${icon2("chat", 14)} 原会话 ${session}</span>
        ${sent && !inactive ? button3(
        closed ? "reset" : "close",
        closed ? "重置此题" : "关闭问题",
        { id, ref: sent.id, style: "quiet" }
      ) : ""}
        ${draft && !sent && !showPreview ? button3("preview-same", "预览同文提问", { id, style: "quiet" }) : ""}
        ${receipt2 ? "<small>已模拟回执</small>" : answer && relay.manual ? "<small>本人已接管，暂停拟稿</small>" : relay.offline && (!sent || answer) ? "<small>离线中，暂停发送</small>" : draft && !showPreview ? button3(
        "preview",
        answer ? "预览回执" : "预览私聊",
        { id, glyph: "send", style: answer ? "quiet" : "" }
      ) : ""}
      </div>
      ${closed ? "<small>原引用已停用。迟来的回复只保留在处理记录中。</small>" : ""}
      ${showPreview ? preview2(ui.preview) : ""}
    </article>`;
    }
    function simulation() {
      const options2 = samples3.map(([key2, label]) => {
        const disabled = !makeSample(relay, items, key2);
        const closed = questions.some((q) => q.id === key2) && threadFor(relay, items, key2).closed;
        return `<option value="${esc2(key2)}" ${ui.sample === key2 ? "selected" : ""} ${disabled ? "disabled" : ""}>
        ${esc2(label)}${disabled ? "（待发问）" : closed ? "（已关闭）" : ""}</option>`;
      }).join("");
      const sender = sample2?.author === "automatic" ? "林然的助手" : sample2?.name;
      return `<section class="pg-card rly-side">
      <div class="rly-line">
        <h3>模拟收件</h3>
        ${button3(
        "offline",
        relay.offline ? "恢复并补读（" + relay.backlog.length + "）" : "模拟离线",
        { glyph: relay.offline ? "refresh" : "pause", style: "quiet" }
      )}
      </div>
      <label class="rly-select">选择同事的回复
        <select class="pg-input" data-rly="sample">${options2}</select>
      </label>
      ${sample2 ? `<div class="rly-message">
        <small>${esc2(sender)} · ${sample2.ref ? "引用 " + esc2(sample2.ref) + " · " + esc2(sample2.issue) + " " + esc2(sample2.version) : "未引用任何消息"}</small>
        <p>${esc2(sample2.text)}</p>
      </div>` : ""}
      <div class="rly-line">
        ${button3("simulate", relay.offline ? "放入离线队列" : "模拟收到", { glyph: "chat", style: "primary", disabled: !sample2 })}
        ${button3("replay", "重复补读", { glyph: "refresh", style: "quiet", disabled: !canReplay })}
      </div>
      <small>${relay.offline ? "模拟离线中，恢复后按消息编号去重。" : "先确认私聊，再选择引用。重复补读不会新增待办。"}</small>
      <div class="rly-inbox">
        <div class="rly-line"><h3>待我分拣</h3><span class="rly-count">${inbox.length}</span></div>
        ${inbox.length ? inbox.map((event) => `<div class="rly-inbox-row">
          <small>${esc2(event.name)} · ${esc2(event.id)}</small>
          <p>${esc2(event.text)}</p><small>${esc2(event.detail)}</small>
          ${button3("read", "标为已查看", { id: event.id, style: "quiet" })}
        </div>`).join("") : "<small>没有待分拣的消息。无引用的回复留在这里，助手不会猜测归属。</small>"}
      </div>
    </section>`;
    }
    function history3(event) {
      const incoming = event.kind === "incoming";
      const outbound = event.kind === "question" || event.kind === "receipt";
      const who = incoming ? (event.author === "automatic" ? "林然的助手" : event.name) + " → 我" : outbound ? "我 → 林然" : "我的汇报助手";
      const info3 = [event.id, event.ref && "引用 " + event.ref, event.issue, event.version].filter(Boolean);
      const glyph = event.route === "held" ? "shield" : incoming ? "chat" : outbound ? "send" : "bot";
      return `<li class="rly-event" data-rly-route="${esc2(event.route || event.kind)}">
      <span class="rly-marker">${icon2(glyph, 14)}</span>
      <div><div class="rly-line"><strong>${esc2(who)}</strong><span>${esc2(event.detail)}</span></div>
        ${event.text ? `<p>${esc2(event.text)}</p>` : ""}
        ${info3.length ? `<small>${esc2(info3.join(" · "))}</small>` : ""}
      </div>
      <time>${esc2(event.at)}</time>
    </li>`;
    }
    host.innerHTML = `<div class="rly-root">
    <div class="rly-top">
      <div class="rly-identity">${icon2("bot", 22)}</div>
      <div>
        <div class="rly-line"><strong>我的汇报助手</strong><span class="rly-tag">离线演练 · 不会实发</span></div>
        <p>汇报只留在本人设备。团队私聊仅用于模拟与同事的普通私聊。</p>
        <small>${relay.manual ? "本人已接管，自动回复已暂停。" : "自动回复只拟回执，每条都需本人预览确认。"}助手不会审批或自动续接。</small>
      </div>
      ${button3("manual", relay.manual ? "交回自动回复" : "本人接管", { glyph: relay.manual ? "play" : "pause" })}
    </div>
    <div class="rly-grid">
      <section class="pg-card rly-threads">
        <div class="rly-line rly-heading"><h3>我与林然的私聊</h3><span class="rly-muted">产品 · 同一位联系人</span></div>
        <small>先在 SuperAgent 分别绑定两条需求，再逐条确认同文提问。关闭问题后仍可模拟迟到回复。</small>
        ${questions.map(thread).join("")}
      </section>
      ${simulation()}
    </div>
    <section class="pg-card rly-history">
      <div class="rly-line"><h3>本机处理记录</h3><span class="rly-muted">最近在前 · ${relay.events.length} 条</span></div>
      ${relay.events.length ? `<ol>${relay.events.slice().reverse().map(history3).join("")}</ol>` : "<p>确认私聊或模拟收件后，可在这里查看每条消息的引用和去向。</p>"}
    </section>
  </div>`;
    const root = host.querySelector(".rly-root");
    function redraw(action3, id = "") {
      ui.focus = { action: action3, id };
      renderRelay(host, ctx);
    }
    if (ui.focus) {
      const target = Array.from(root.querySelectorAll("[data-rly]")).find((node) => node.dataset.rly === ui.focus.action && (node.dataset.id || "") === ui.focus.id);
      target?.focus();
      ui.focus = null;
    }
    const attached = () => root.isConnected !== false && host.querySelector(".rly-root") === root;
    root.onchange = (event) => {
      if (!attached() || event.target.dataset.rly !== "sample") return;
      ui.sample = event.target.value;
      redraw("sample");
    };
    root.onkeydown = (event) => {
      if (event.key === "Escape" && ui.preview) {
        event.stopPropagation();
        act2("cancel", ui.preview.issue, ui.preview.id);
      }
    };
    root.onclick = (event) => {
      const control2 = event.target.closest("button[data-rly]");
      if (!control2 || control2.disabled) return;
      const { rly: type, id, ref: ref2 } = control2.dataset;
      act2(type, id, ref2);
    };
    function act2(type, id, ref2) {
      if (!attached()) return;
      const current = state.relay || newRelay();
      if (type === "issue") return ctx.issue(id);
      if (type === "continue" || type === "open-run") {
        const { draft, run } = historyOf(ctx, id);
        if (!draft || ref2 && ref2 !== draft.resume.questionId) return ctx.toast("请先核对原会话、引用及需求版本");
        if (run) return ctx.openDsh(run.sessionId);
        if (type === "open-run") return ctx.toast("原回执暂不可用，请核对运行中心");
        return ctx.chat(id, draft.text, draft.resume);
      }
      if (type === "preview" || type === "preview-same") {
        ui.preview = previewFor(current, state.items, id, type === "preview-same" ? "same" : "specific");
        if (!ui.preview) return ctx.toast("暂时无法预览，请核对当前状态");
        return redraw("cancel", id);
      }
      if (["confirm", "cancel"].includes(type) && (ui.preview?.issue !== id || ref2 && ref2 !== ui.preview.id)) return;
      const action3 = { type, id, ref: ref2, key: ui.sample, preview: ui.preview };
      const result = stepRelay(current, state.items, action3, (/* @__PURE__ */ new Date()).toLocaleTimeString("zh-CN", { hour12: false }));
      const previewAction = ui.preview?.wording === "same" ? "preview-same" : "preview";
      ui.preview = null;
      if (result.relay !== current) {
        state.relay = result.relay;
        if (type === "close" && ctx.ui.agent?.resume?.questionId === ref2 && ctx.ui.agent.resume.issueId === id) {
          ctx.ui.agent = { id: "", draft: "" };
        }
        ctx.save();
      }
      if (type === "confirm" && result.relay !== current) ui.sample = id;
      if (type === "reset" && ui.sample === id) ui.sample = "plain";
      ui.focus = type === "cancel" ? { action: previewAction, id } : type === "close" ? { action: "reset", id } : type === "reset" ? { action: "preview-same", id } : { action: type === "confirm" || type === "read" ? "sample" : type, id: "" };
      ctx.render();
      ctx.toast(result.notice);
    }
  }

  // modules/team.mjs
  var people = [...owners, "陈屿", "沈青", "周岚", "陆遥"];
  var roles = [
    ["product", "产品", "明确需求", "整理用户场景、边界和可验收的预期。"],
    ["se", "SE", "拆解方案", "核对方案和接口，拆分端侧与云侧的交付项。"],
    ["device", "端侧", "核对交互", "核对页面、交互和上报顺序，列出差异。"],
    ["cloud", "云侧", "核对回执", "核对接口回执、重试和幂等约束，列出差异。"],
    ["qa", "测试", "复核证据", "对照验收口径复核端云证据，标明缺口和待确认项。"]
  ];
  var labels3 = { ready: "待补证", waiting: "等前置", unbound: "待绑定", stale: "待复核", recorded: "已补证", blocked: "有阻塞" };
  var eventLabels = {
    "user/message": "用户消息",
    "assistant/message": "助手回复",
    "tool/result": "工具回执",
    "turn/start": "回合开始",
    "turn/end": "回合结束",
    "agent/error": "运行异常",
    "approval/asked": "等待审批",
    "approval/decided": "审批决定",
    "tool/call": "工具请求",
    "agent/inbox/spliced": "输入已接收",
    "context/input": "上下文注入"
  };
  var clean = (value) => String(value ?? "").trim();
  var person = (value) => {
    const name = clean(value).split(" · ")[0];
    return people.includes(name) ? name : "";
  };
  var assignments = (state, item2) => (state.studio?.cards || []).filter((card2) => card2.issueId === item2.id && card2.kind === "delegate" && card2.status === "accepted");
  var info2 = (state, item2) => state.team?.[item2.id] || {};
  var indexOf = (state, item2) => {
    const suffix = /^PG-(\d+)$/i.exec(item2.id)?.[1];
    return info2(state, item2).aliases ?? (suffix ? ["AR-" + suffix, "SR-" + suffix] : []);
  };
  var normalize2 = (raw) => clean(raw).toUpperCase().replace(/^(PG|AR|SR)[-_]?(\d+)$/, "$1-$2");
  var references = (raw) => clean(raw).toUpperCase().match(/\b(?:PG|AR|SR)(?:[-_][A-Z\d]+(?:[-_][A-Z\d]+)*|\d+)\b/g) || [];
  function resolveTeamAlias(state, text) {
    const refs = references(text).map(normalize2);
    if (!refs.length) return "";
    const matches2 = /* @__PURE__ */ new Set();
    for (const ref2 of refs) {
      const hits = state.items.filter((item2) => [item2.id, ...indexOf(state, item2)].includes(ref2));
      if (hits.length !== 1) return "";
      matches2.add(hits[0].id);
    }
    return matches2.size === 1 ? [...matches2][0] : "";
  }
  function validateAliases(state, item2, ar, sr) {
    const keys = [];
    for (const [prefix, input2] of [["AR", ar], ["SR", sr]]) {
      for (const part of clean(input2).split(/[\s,，、;；]+/u).filter(Boolean)) {
        const key2 = normalize2(part);
        if (!/^(AR|SR)-[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(key2) || !key2.startsWith(prefix + "-")) {
          return { error: "请使用 " + prefix + "-编号，多个别名用空格分开。" };
        }
        const other = state.items.find((row) => row.id !== item2.id && indexOf(state, row).includes(key2));
        if (other) return { error: key2 + " 已属于 " + other.id + "，请换一个别名。" };
        if (!keys.includes(key2)) keys.push(key2);
      }
    }
    return { keys };
  }
  function bindings2(state, item2) {
    const handoff = assignments(state, item2).at(-1);
    const defaults = [person(handoff?.from) || person(item2.owner), person(handoff?.to) || owners[1], owners[2], owners[3], owners[4]];
    const team = info2(state, item2);
    return roles.map(([key2, role, title, description], i) => ({
      key: key2,
      role,
      title,
      member: person(team.members?.[key2] ?? defaults[i]),
      task: clean(team.tasks?.[key2]) || description
    }));
  }
  function teamPlan(state, item2) {
    const team = info2(state, item2);
    const serial = team.mode === "serial";
    const needs = { product: [], se: ["product"], device: ["se"], cloud: [serial ? "device" : "se"], qa: ["device", "cloud"] };
    const plan = [];
    for (const node of bindings2(state, item2)) {
      const before = plan.filter((previous) => needs[node.key].includes(previous.key));
      const waiting = before.filter((previous) => previous.status !== "recorded");
      const history3 = (team.records || []).filter((record2) => record2.key === node.key);
      const last = history3.at(-1);
      const stamp = JSON.stringify([
        item2.version,
        item2.title,
        item2.summary,
        item2.criteria,
        node.member,
        node.task,
        before.map((previous) => [previous.key, previous.last?.number])
      ]);
      const status5 = !node.member ? "unbound" : waiting.length ? "waiting" : !last ? "ready" : last.stamp !== stamp ? "stale" : last.blocked ? "blocked" : "recorded";
      plan.push({ ...node, before, waiting, history: history3, last, stamp, status: status5, available: !!node.member && !waiting.length });
    }
    return plan;
  }
  function linkedSessions(state, item2, live) {
    const ids2 = /* @__PURE__ */ new Map();
    if (item2.sessionId) ids2.set(item2.sessionId, "需求会话");
    for (const card2 of assignments(state, item2)) {
      if (card2.receiverSessionId && !ids2.has(card2.receiverSessionId)) ids2.set(card2.receiverSessionId, "接收方 · " + (person(card2.to) || "委托"));
    }
    for (const session of live.sessions || []) {
      if (session.bound !== item2.id || ids2.has(session.id)) continue;
      const card2 = state.studio?.cards?.find((row) => row.receiverSessionId === session.id);
      if (card2 && (card2.status !== "accepted" || card2.kind !== "delegate")) continue;
      ids2.set(session.id, session.receiver ? "接收方" : "需求会话");
    }
    return [...ids2].map(([sid, label]) => {
      const conflict = sid === state.personal || state.items.some((row) => row.id !== item2.id && row.sessionId === sid) || state.studio?.cards?.some((card2) => card2.issueId !== item2.id && card2.receiverSessionId === sid);
      const session = !conflict && live.sessions?.find((row) => row.id === sid && (!row.bound || row.bound === item2.id));
      const events = session ? (live.trace || []).filter((row) => row.session === sid).sort((a, b) => b.id - a.id) : [];
      return { sid, label, session, events };
    });
  }
  function draftFor(item2, aliases, selected, includeCriteria) {
    return [
      "本机编队演练 · " + item2.id + " " + item2.version + "「" + item2.title + "」",
      aliases.length ? "需求别名　" + aliases.join("、") : "",
      "仅处理以下分工。人员为合成示例，请勿外发或联系任何人。",
      ...selected.map((row) => "• " + row.role + "（" + row.member + "）　" + row.task + (row.before.length ? " 前置记录 " + row.before.map((prev) => "#" + prev.last.number).join("、") + "，内容待人工核对。" : "")),
      includeCriteria && item2.criteria?.length ? "验收口径\n" + item2.criteria.map((text) => "· " + text).join("\n") : "",
      "请逐项说明实际依据、产出和阻塞。没有证据的地方标为未验证，不能据此宣称已经验收。"
    ].filter(Boolean).join("\n");
  }
  function editor(view) {
    const { edit } = view.local;
    if (!edit) return "";
    const { esc: esc2, plan } = view;
    return `<section class="team-editor">
    <div class="team-aliases">${["ar", "sr"].map((key2) => `<label>${key2.toUpperCase()} 别名
      <input class="pg-input" data-team-index="${key2}" autocomplete="off" maxlength="180" value="${esc2(edit[key2])}" placeholder="多个别名以空格分开"></label>`).join("")}
    </div>
    <p>仅在本机建立索引。每个角色可独立绑定，同一名合成成员可同时承担多个角色。</p>
    <div class="team-bindings">${plan.map((row) => `<div>
      <b>${row.role}</b><select data-team-member="${row.key}" class="pg-input" aria-label="${row.role}成员">
        <option value="">暂不绑定</option>
        ${people.map((name) => `<option value="${esc2(name)}" ${edit.members[row.key] === name ? "selected" : ""}>${esc2(name)}</option>`).join("")}
      </select>
      <input class="pg-input" data-team-task="${row.key}" aria-label="${row.role}任务" maxlength="180" value="${esc2(edit.tasks[row.key])}">
    </div>`).join("")}</div>
    <div class="pg-row pg-wrap">${edit.error ? `<span class="pg-bad" role="alert">${esc2(edit.error)}</span>` : "<span>更改分工后，对应证据和后续步骤需要复核。</span>"}
      <span class="pg-grow"></span><button type="button" class="pg-btn quiet" data-team-action="cancel">取消</button>
      <button type="button" class="pg-btn primary" data-team-action="bind">保存编队</button>
    </div>
  </section>`;
  }
  function roster(view) {
    const { state, item: item2, icon: icon2, esc: esc2, aliases, local, team } = view;
    const card2 = assignments(state, item2).at(-1);
    return `<section class="pg-card team-roster">
    <div class="team-line">
      <select class="pg-input" data-team-issue aria-label="切换需求">
        ${state.items.map((entry2) => `<option value="${esc2(entry2.id)}" ${entry2.id === item2.id ? "selected" : ""}>${esc2(entry2.id + " · " + entry2.title)}</option>`).join("")}
      </select>
      <form class="team-lookup" data-team-lookup>
        <input class="pg-input" data-team-query value="${esc2(local.query)}" aria-label="按 PG、AR 或 SR 编号定位" placeholder="PG / AR / SR 编号" autocomplete="off" maxlength="100">
        <button type="submit" class="pg-btn" aria-label="定位需求">${icon2("search", 15)}定位</button>
      </form>
      <button class="pg-btn" type="button" data-team-action="edit" aria-expanded="${!!local.edit}">${icon2("settings", 15)}成员与别名</button>
    </div>
    <div class="team-meta">
      <button type="button" data-team-action="issue">${icon2("file", 14)} ${esc2(item2.version)} 需求详情</button>
      <span>负责人　${esc2(person(item2.owner) || "未绑定演练成员")}</span>
      ${card2 ? `<span>工坊交接　${esc2(person(card2.from) || "发起人")} → ${esc2(person(card2.to) || "接收方")}</span>` : ""}
      ${item2.se?.id ? `<span>${esc2(item2.se.id)} · ${item2.stories?.length || 0} 条 Story</span>` : ""}
      ${aliases.map((alias) => `<code>${esc2(alias)}</code>`).join("")}
      ${!team.aliases && aliases.length ? "<small>演练别名</small>" : ""}
    </div>
    ${editor(view)}
  </section>`;
  }
  function graph(view) {
    const { plan, local, team, selected, aliases, item: item2, esc: esc2, icon: icon2, focus } = view;
    const serial = team.mode === "serial";
    const node = (row) => `<button type="button" class="team-node" data-team-action="focus" data-team-key="${row.key}"
    data-team-status="${row.status}" aria-pressed="${row === focus}">
    <span class="team-node-head">${row.role}<small>${labels3[row.status]}</small></span>
    <b>${row.title}</b><span class="team-person">${icon2("user", 13)}${esc2(row.member || "未指定")}</span>
  </button>`;
    const groups = serial ? plan.map((row) => [row]) : [[plan[0]], [plan[1]], [plan[2], plan[3]], [plan[4]]];
    const prompt = draftFor(item2, aliases, selected, local.criteria);
    return `<section class="pg-card team-flow">
    <header class="pg-row pg-wrap">
      <h3>${icon2("branch", 17)}本机小队</h3>
      <span>${team.members ? "已绑定分工" : "建议分工"} · 合成人员</span>
      <span class="pg-grow"></span>
      <div class="pg-seg" aria-label="任务顺序" role="group">
        <button type="button" data-team-action="parallel" aria-pressed="${!serial}">端云并行</button>
        <button type="button" data-team-action="serial" aria-pressed="${serial}">依次串行</button>
      </div>
    </header>
    <div class="team-graph ${serial ? "team-series" : ""}">
      ${groups.map((group) => `<div class="team-stage ${group.length > 1 ? "team-fork" : ""}">${group.map(node).join("")}</div>`).join("")}
    </div>
    <div class="team-selection">
      <b>拟稿范围</b>
      ${plan.map((row) => `<label class="pg-check" title="${row.available ? row.title : "请先绑定成员并补齐前置证据"}">
        <input type="checkbox" data-team-pick="${row.key}" ${selected.includes(row) ? "checked" : ""} ${row.available ? "" : "disabled"}>${row.role}
      </label>`).join("")}
      <label class="pg-check"><input type="checkbox" data-team-criteria ${local.criteria ? "checked" : ""}>附验收口径</label>
      <span class="pg-grow"></span>
      <button type="button" class="pg-btn primary" data-team-action="draft" ${selected.length && !local.edit ? "" : "disabled"}>
        ${icon2("chat", 15)}打开待审草稿${selected.length ? " (" + selected.length + ")" : ""}
      </button>
    </div>
    <div class="team-disclosure">${selected.length ? `<details><summary>核对草稿</summary><pre>${esc2(prompt)}</pre></details>` : ""}
      <span>本地演练，仅拟稿，不调用模型或通知成员。</span>
    </div>
    ${local.replace ? `<div class="team-warning" role="alert">SuperAgent 已有未发送的草稿。
      <button type="button" class="pg-btn" data-team-action="keep">保留原稿</button>
      <button type="button" class="pg-btn" data-team-action="replace">替换原稿</button>
    </div>` : ""}
  </section>`;
  }
  function time(value) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toLocaleString("zh-CN", { hour12: false }) : "";
  }
  function evidence2(view) {
    const { focus, local, esc: esc2, icon: icon2, plan, sessions } = view;
    const form = local.notes?.[focus.key] || {};
    const blocked = focus.waiting.length ? "请先补齐" + focus.waiting.map((prev) => prev.role).join("、") + "证据。" : "请先到「成员与别名」绑定此角色。";
    const linked = sessions.filter((row) => row.session);
    return `<section class="team-evidence">
    <header class="pg-row pg-wrap">
      <h3>${icon2("checklist", 17)}${focus.role} · ${focus.title}</h3>
      <span class="pg-grow"></span><span>已补证 ${plan.filter((row) => row.status === "recorded").length} / ${plan.length}</span>
    </header>
    <p>${esc2(focus.task)}</p>
    <div class="team-deps">前置任务
      ${focus.before.map((prev) => `<button type="button" data-team-action="focus" data-team-key="${prev.key}">
        ${prev.role} · ${labels3[prev.status]} ${icon2("right", 12)}</button>`).join("") || "<span>无，可从这里开始</span>"}
    </div>
    ${focus.status === "stale" ? '<p class="team-warn">当前版本、分工或前置记录有变化，请核对后重新补证。</p>' : ""}
    ${focus.available ? `<textarea class="pg-input" data-team-note rows="2" maxlength="600" aria-label="手工证据或阻塞说明"
      placeholder="填入证据摘要、产物编号或阻塞原因，仅留在本机。">${esc2(form.text)}</textarea>
      <div class="pg-row pg-wrap">
        ${linked.length ? `<select class="pg-input" data-team-ref aria-label="可选的会话引用">
          <option value="">不附会话</option>${linked.map((row) => `<option value="${esc2(row.sid)}" ${row.sid === form.sid ? "selected" : ""}>${esc2(row.label)}</option>`).join("")}
        </select>` : ""}
        <span class="pg-grow"></span>
        <button type="button" class="pg-btn" data-team-action="block" ${local.edit ? "disabled" : ""}>记录阻塞</button>
        <button type="button" class="pg-btn" data-team-action="record" ${local.edit ? "disabled" : ""}>手工补证</button>
      </div>` : `<p class="team-warn">${esc2(blocked)}</p>`}
    <p class="team-sub">手工记录仅用于推进分工。验收结果仍需人工核对。</p>
    ${focus.history.length ? `<div class="team-history">${[...focus.history].reverse().map((entry2, i) => `<details ${i === 0 ? "open" : ""}>
        <summary>#${esc2(entry2.number)}　${entry2.blocked ? "阻塞" : "手工证据"} · ${esc2(entry2.member)} · ${esc2(entry2.version)}　${esc2(time(entry2.at))}</summary>
        <p class="team-sub">${esc2(entry2.task)}${entry2.requires?.length ? "　前置 " + esc2(entry2.requires.map((number) => "#" + number).join("、")) : ""}</p>
        <p class="team-result">${esc2(entry2.text)}</p>
        ${entry2.sid ? linked.some((row) => row.sid === entry2.sid) ? `<button type="button" class="pg-btn quiet" data-team-action="session" data-team-sid="${esc2(entry2.sid)}">回看引用会话</button>` : "<small>引用的会话已不可用</small>" : ""}
      </details>`).join("")}</div>` : ""}
  </section>`;
  }
  function feedback(view) {
    const { icon: icon2, esc: esc2, sessions, live } = view;
    return `<section class="team-feedback">
    <header class="pg-row pg-wrap"><h3>${icon2("chat", 17)}会话反馈</h3>
      <span class="pg-grow"></span>
      <button type="button" class="pg-btn quiet" data-team-action="refresh">${icon2("refresh", 14)}刷新</button>
    </header>
    ${live.connected ? "" : '<p class="team-warn">本机连接未确认，以下为最近可见的会话信息。</p>'}
    ${sessions.length ? sessions.map(({ sid, session, label, events }) => {
      if (!session) return `<div class="team-session"><b>${esc2(label)}</b><p>已有关联，当前目录不可用或归属有冲突。</p></div>`;
      const last = events[0];
      const count2 = events.filter((event) => event.type === "assistant/message").length;
      return `<div class="team-session">
        <div class="pg-row pg-wrap"><b>${esc2(label)}</b><span class="team-sub">${session.running ? "正在运行" : session.running === false ? "空闲" : "状态未采集"}</span>
          <span class="pg-grow"></span>
          <button type="button" data-team-action="session" data-team-sid="${esc2(sid)}" class="pg-btn quiet">回看会话 ${icon2("right", 13)}</button>
        </div>
        <p>${esc2(session.title || "未命名会话")}</p>
        ${last ? `<div class="team-sub">近期回执中有 ${count2} 条助手回复<br>最近事件　${esc2(eventLabels[last.type] || last.type)}
          ${esc2(last.status || "")}　${esc2(last.at ? time(last.at) : "")}</div>` : '<p class="team-sub">暂未收到这条会话的事件。</p>'}
      </div>`;
    }).join("") : '<div class="team-session"><b>尚未绑定会话</b><p>打开待审草稿，在 SuperAgent 手动发送后，需求会关联本机 DSH 会话。</p></div>'}
    <p class="team-sub">仅显示本需求会话的元数据，回复和工具回执不会自动计入证据。</p>
  </section>`;
  }
  function snapshot(ctx) {
    const { state, esc: esc2, icon: icon2 } = ctx;
    const ui = ctx.ui.team ??= {};
    const item2 = state.items.find((row) => row.id === ui.id) || state.items.find((row) => row.id === "PG-251") || state.items[0];
    if (!item2) return null;
    ui.id = item2.id;
    const map = ui.groups ??= {};
    const local = map[item2.id] ??= {};
    const aliases = indexOf(state, item2);
    const plan = teamPlan(state, item2);
    const team = info2(state, item2);
    const live = ctx.live();
    const sessions = linkedSessions(state, item2, live);
    const ready2 = plan.filter((row) => row.available && row.status !== "recorded");
    const focus = plan.find((row) => row.key === local.focus) || ready2[0] || plan.at(-1);
    const selected = local.picks ? plan.filter((row) => row.available && local.picks.includes(row.key)) : ready2;
    return { state, ui, item: item2, local, team, aliases, plan, live, sessions, focus, selected, esc: esc2, icon: icon2 };
  }
  function freshEditor({ plan, aliases }) {
    return {
      ar: aliases.filter((key2) => key2.startsWith("AR-")).join(" "),
      sr: aliases.filter((key2) => key2.startsWith("SR-")).join(" "),
      tasks: Object.fromEntries(plan.map((row) => [row.key, row.task])),
      members: Object.fromEntries(plan.map((row) => [row.key, row.member]))
    };
  }
  function record(view, ctx, blocked, save) {
    const { focus, item: item2, local, team, state } = view;
    const note = local.notes?.[focus.key];
    if (!focus.available || local.edit) return;
    if (!clean(note?.text)) return ctx.toast("请先填写证据或阻塞说明");
    if (note.stamp !== focus.stamp) return ctx.toast("分工已有变化，请核对后编辑这条说明再补证");
    if (note.sid && !linkedSessions(state, item2, ctx.live()).some((row) => row.session && row.sid === note.sid)) {
      return ctx.toast("会话引用已失效，请刷新后核对");
    }
    const records2 = team.records || [];
    const entry2 = {
      number: records2.length + 1,
      key: focus.key,
      member: focus.member,
      task: focus.task,
      stamp: focus.stamp,
      version: item2.version,
      text: clean(note.text),
      sid: note.sid || "",
      blocked,
      at: Date.now(),
      requires: focus.before.map((previous) => previous.last.number)
    };
    delete local.notes[focus.key];
    delete local.picks;
    local.focus = focus.key;
    save({ records: [...records2, entry2] });
  }
  function renderTeam(host, ctx) {
    const view = snapshot(ctx);
    if (!view) {
      host.innerHTML = '<div class="pg-card pg-empty">暂无可编队的需求。</div>';
      return;
    }
    const { state, item: item2, ui, aliases, focus, plan, local, selected, team, esc: esc2 } = view;
    host.innerHTML = `<div class="team-root" data-team-for="${esc2(item2.id)}">
    ${roster(view)}
    ${graph(view)}
    <div class="pg-card team-bottom">${evidence2(view)}${feedback(view)}</div>
  </div>`;
    function render() {
      delete local.replace;
      ctx.render();
    }
    function save(change2) {
      const all = state.team ??= {};
      all[item2.id] = { ...team, ...change2 };
      ctx.save();
      render();
    }
    function switchTo(id) {
      if (!state.items.some((entry2) => entry2.id === id)) return;
      ui.id = id;
      render();
    }
    function note() {
      const notes = local.notes ??= {};
      return notes[focus.key] ??= {};
    }
    function bind() {
      const edit = local.edit;
      if (!edit) return;
      const { keys, error } = validateAliases(state, item2, edit.ar, edit.sr);
      edit.error = error || plan.some((row) => !clean(edit.tasks[row.key])) && "请填完整各角色的任务。";
      if (edit.error) return render();
      const members = Object.fromEntries(plan.map((row) => [row.key, person(edit.members[row.key])]));
      const tasks = Object.fromEntries(plan.map((row) => [row.key, clean(edit.tasks[row.key])]));
      delete local.edit;
      delete local.picks;
      save({ members, tasks, aliases: keys });
    }
    function draft(replace) {
      if (!selected.length || local.edit) return;
      const prompt = draftFor(item2, aliases, selected, local.criteria);
      const existing = ctx.ui.agent?.draft;
      if (clean(existing) && existing !== prompt && (!replace || local.replace !== existing)) {
        local.replace = existing;
        return ctx.render();
      }
      delete local.replace;
      return ctx.chat(item2.id, prompt);
    }
    host.onsubmit = (event) => {
      event.preventDefault();
      const id = resolveTeamAlias(state, local.query);
      if (!id) return ctx.toast("编号不存在或不唯一，请核对需求与别名");
      local.query = "";
      switchTo(id);
    };
    host.oninput = (event) => {
      const { dataset, value } = event.target;
      if ("teamQuery" in dataset) local.query = value;
      if ("teamNote" in dataset) Object.assign(note(), { text: value, stamp: focus.stamp });
      if (dataset.teamIndex && local.edit) local.edit[dataset.teamIndex] = value;
      if (dataset.teamTask && local.edit) local.edit.tasks[dataset.teamTask] = value;
    };
    host.onchange = (event) => {
      const { dataset, value, checked } = event.target;
      if ("teamIssue" in dataset) return switchTo(value);
      if ("teamRef" in dataset) note().sid = value;
      if (dataset.teamMember && local.edit) local.edit.members[dataset.teamMember] = value;
      if ("teamCriteria" in dataset) {
        local.criteria = checked;
        render();
      }
      if (dataset.teamPick) {
        const keys = new Set(selected.map((row) => row.key));
        if (checked) keys.add(dataset.teamPick);
        else keys.delete(dataset.teamPick);
        local.picks = [...keys];
        render();
      }
    };
    host.onclick = (event) => {
      const target = event.target.closest("[data-team-action]");
      if (!target || target.disabled) return;
      const { teamAction: action3, teamKey: key2, teamSid: sid } = target.dataset;
      switch (action3) {
        case "issue":
          return ctx.issue(item2.id);
        case "focus":
          local.focus = key2;
          return render();
        case "edit":
          local.edit ??= freshEditor(view);
          return render();
        case "cancel":
          delete local.edit;
          return render();
        case "bind":
          return bind();
        case "serial":
        case "parallel":
          delete local.picks;
          return save({ mode: action3 });
        case "draft":
          return draft(false);
        case "keep":
          return render();
        case "replace":
          return draft(true);
        case "record":
          return record(view, ctx, false, save);
        case "block":
          return record(view, ctx, true, save);
        case "session":
          if (!linkedSessions(state, item2, ctx.live()).some((row) => row.session && row.sid === sid)) {
            return ctx.toast("原会话已不可用，请刷新后核对");
          }
          return ctx.openDsh(sid);
        case "refresh":
          return render();
      }
    };
  }

  // modules/ops.mjs
  var tabs2 = { sessions: "会话轨迹", team: "智能体编队", bots: "Bot 平台", models: "模型用量" };
  var locations = { local: "本机", server: "服务器" };
  var notices = {
    self: "只向我汇报，保留在本机",
    ask: "结果留本机，需要协助时私聊负责人",
    both: "结果和协助请求都私聊负责人"
  };
  var statuses = { active: "已启用", paused: "已暂停", stopped: "已停用" };
  var outcomes = { ok: "已完成", tested: "试跑通过", blocked: "未执行", pending: "待人工确认", replied: "已模拟回复" };
  var panes = { runs: "运行记录", chat: "与 Bot 对话", versions: "版本记录" };
  var skills = ["核对验收条件", "汇总需求进度", "整理回归结果", "检查埋点顺序"];
  var triggers = ["手动触发", "每个工作日 09:30", "需求阶段变更时", "回归结束后"];
  var models = [
    { id: "quick", title: "快速问答", count: 184, success: 182, latency: 380, tokens: 95840 },
    { id: "reason", title: "复杂推理", count: 62, success: 61, latency: 1430, tokens: 82110 },
    { id: "code", title: "代码分析", count: 34, success: 34, latency: 920, tokens: 42600 }
  ];
  var fields = ["name", "location", "skill", "trigger", "notice", "caseId"];
  var questions2 = [
    "给这个 Bot 起个名字吧。",
    "让它在哪里运行？",
    "它要完成什么任务？",
    "什么时候触发？",
    "结果和协助请求怎么处理？",
    "它应当参考哪个 Case？"
  ];
  function initialState() {
    const templates = [
      ["local-check", "验收检查", "local", 0, 2, "self", "251", "active"],
      ["local-logs", "埋点复核", "local", 3, 0, "ask", "253", "paused"],
      ["server-review", "回归跟进", "server", 2, 3, "ask", "252", "active"],
      ["server-digest", "进度简报", "server", 1, 1, "both", "251", "active"]
    ];
    return {
      preferred: "quick",
      bots: templates.map(([id, name, location, task, timer, notice, key2, status5]) => ({
        id,
        name,
        location,
        skill: skills[task],
        trigger: triggers[timer],
        notice,
        caseId: "CASE-" + key2,
        status: status5,
        version: 1,
        runs: [],
        versions: [],
        messages: []
      }))
    };
  }
  function definition(bot) {
    return Object.fromEntries([...fields, "version"].map((key2) => [key2, bot[key2]]));
  }
  function formatTime() {
    const time2 = /* @__PURE__ */ new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(time2.getMonth() + 1)}-${pad(time2.getDate())} ${pad(time2.getHours())}:${pad(time2.getMinutes())}:${pad(time2.getSeconds())}`;
  }
  function findCase(cases, bot) {
    return cases.find((item2) => item2.id === bot.caseId);
  }
  function problem(bot, cases, offline) {
    if (offline && bot.location === "local") return "PC 正在模拟离线。恢复在线后再试，或选择服务器 Bot。";
    if (!findCase(cases, bot)) return "关联的 Case 已不可用，请重新关联。";
    if (fields.some((key2) => !bot[key2]?.trim()) || !Object.hasOwn(locations, bot.location) || !Object.hasOwn(notices, bot.notice)) {
      return "请补全名称、运行位置、技能、触发条件和通知规则。";
    }
    return "";
  }
  function simulate(bot, mode, cases, ctx) {
    const { ops } = ctx.state;
    const offline = ctx.ui.ops.offline;
    const entry2 = findCase(cases, bot);
    const issue = ctx.state.items.find((item2) => item2.id === entry2?.issueId);
    const failure = problem(bot, cases, offline);
    const ask = mode === "ask";
    const test = mode === "test";
    const outcome = failure ? "blocked" : test ? "tested" : ask ? "pending" : "ok";
    const owner = issue?.owner?.trim();
    const privatePreview = !failure && !test && owner && !["我", "本人", "自己"].includes(owner) && (bot.notice === "both" || bot.notice === "ask" && ask);
    const content = failure || (test ? `已检查技能「${bot.skill}」、触发条件和通知规则，已找到 ${bot.caseId}。` : ask ? `${entry2.title} 需要确认范围。是否把「${issue?.criteria?.[0] || "首条验收条件"}」纳入本次检查？` : `「${bot.skill}」已完成演练。参考「${entry2.title}」的做法，${entry2.method || issue?.next || "复核验收条件。"}`);
    return {
      outcome,
      content,
      time: formatTime(),
      location: bot.location,
      version: bot.version,
      pcOffline: !!offline,
      caseId: bot.caseId,
      caseVersion: entry2?.version,
      model: models.find((model) => model.id === ops.preferred)?.title,
      route: privatePreview ? "模拟私聊预览" : "本机记录",
      recipient: privatePreview ? owner : "我"
    };
  }
  function reply(bot, query, cases, offline) {
    if (/谁|通知|私聊|汇报/u.test(query)) return notices[bot.notice] + "。这里只生成预览，没有发出消息。";
    if (/触发|定时|频率|时间/u.test(query)) return `触发规则为「${bot.trigger}」。本次演练只响应手动操作。`;
    if (/技能|能做|任务|负责/u.test(query)) return `我负责${bot.skill}。可以试跑，或演练向真人请示。`;
    if (/case|案例|参考/iu.test(query)) return findCase(cases, bot)?.title || "请重新关联 Case。";
    if (/状态|位置|在线|离线/u.test(query)) return `${locations[bot.location]} · ${statuses[bot.status]}。${problem(bot, cases, offline) || "可以试运行。"}`;
    if (/结果|运行|最近|进度/u.test(query)) return bot.runs[0]?.content || "尚无记录，点击「试运行」检查配置。";
    return "我能在本机回答关于运行状态、最近结果、技能、触发条件、通知规则和 Case 的问题。";
  }
  function button2(action3, label, { icon: icon2, type = "", value = "", disabled = false } = {}, ctx) {
    return `<button type="button" class="pg-btn ${type}" data-ops-action="${action3}" data-ops-value="${ctx.esc(value)}" ${disabled ? "disabled" : ""}>${icon2 ? ctx.icon(icon2, 15) : ""}${ctx.esc(label)}</button>`;
  }
  function status3(text, tone = "") {
    return `<span class="ops-status ${tone}">${text}</span>`;
  }
  function roster2(ops, selected, ui, ctx) {
    return Object.entries(locations).map(([location, label]) => {
      const bots = ops.bots.filter((bot) => bot.location === location);
      const local = location === "local";
      return `<section class="ops-group">
      <h3>${ctx.icon(local ? "monitor" : "server")}${label} <span>${bots.length}</span>
        ${local && ui.offline ? status3("离线", "ops-warn") : status3("在线", "ops-good")}</h3>
      ${bots.map((bot) => `<button type="button" class="ops-bot" data-ops-bot="${ctx.esc(bot.id)}" aria-pressed="${bot.id === selected.id}">
        <span class="ops-stamp">${ctx.icon("bot", 18)}</span>
        <span class="ops-bot-info"><strong>${ctx.esc(bot.name)}</strong><small>${ctx.esc(bot.trigger)}</small></span>
        <span class="ops-dot ops-${bot.status === "active" ? "active" : "idle"}" title="${statuses[bot.status]}" aria-label="${statuses[bot.status]}"></span>
      </button>`).join("")}
    </section>`;
    }).join("");
  }
  function records(bot, ctx, ui) {
    const { esc: esc2, icon: icon2 } = ctx;
    if (!bot.runs.length) return `<div class="ops-empty">${icon2("clock", 21)}<strong>暂无运行记录</strong>试运行后，可以在这里查看结果与通知去向。</div>`;
    return `<ol class="ops-runs">${bot.runs.map((run, index) => {
      const pending = run.outcome === "pending";
      const number = bot.runs.length - index;
      const tone = pending || run.outcome === "blocked" ? "ops-warn" : "ops-good";
      return `<li data-ops-outcome="${esc2(run.outcome)}"><details ${index === 0 ? "open" : ""}>
      <summary>${status3(outcomes[run.outcome], tone)}<time>${esc2(run.time)}</time><span>v${esc2(String(run.version))} · ${locations[run.location]}</span>
        <span class="ops-run-route">${esc2(run.route)}</span>${icon2("down", 14)}</summary>
      <div class="ops-record">
        <div class="ops-run-meta">${esc2(run.caseId)}${run.caseVersion ? " v" + esc2(String(run.caseVersion)) : ""} · PC ${run.pcOffline ? "离线" : "在线"} · 演练模型「${esc2(run.model)}」</div>
        <div class="ops-preview">
          <div>${icon2(run.recipient === "我" ? "monitor" : "chat", 14)}${esc2(run.route)} · ${esc2(run.recipient)} · 未发送</div>
          <p>${esc2(run.content)}</p>
          ${run.response ? `<p>模拟回复 · ${esc2(run.response)}</p>` : ""}
          ${pending ? `<form data-ops-form="reply" data-ops-number="${number}" class="ops-compose">
            <input class="pg-input" name="answer" required maxlength="160" autocomplete="off" aria-label="模拟真人回复" placeholder="填写模拟真人回复，仅保存在本机" value="${esc2(ui.answers?.[bot.id + ":" + number] || "")}">
            <button class="pg-btn" type="submit">模拟回复</button></form>` : ""}
        </div>
      </div>
    </details></li>`;
    }).join("")}</ol>`;
  }
  function conversation(bot, ctx, ui) {
    const { esc: esc2, icon: icon2 } = ctx;
    return `<div class="ops-chat">
    <p class="ops-note">${icon2("shield", 15)}本机规则问答，只保留最近 20 轮。不调用模型或发送私聊。</p>
    <div class="ops-turns" aria-live="polite">
      ${bot.messages.map(({ ask, answer }) => `<div class="ops-say ops-mine">${esc2(ask)}</div><div class="ops-say">${esc2(answer)}</div>`).join("")}
    </div>
    <div class="ops-actions">${["最近的结果", "怎么触发", "谁会收到通知", "查看状态"].map((label) => button2("ask", label, { value: label }, ctx)).join("")}</div>
    <form class="ops-compose" data-ops-form="chat">
      <input class="pg-input" name="question" required maxlength="200" autocomplete="off" placeholder="询问技能、触发条件或运行结果" aria-label="向 Bot 提问" value="${esc2(ui.questions?.[bot.id] || "")}">
      <button class="pg-btn primary" type="submit">${icon2("chat", 15)}提问</button>
    </form>
  </div>`;
  }
  function history(bot, ctx) {
    return `<ol class="ops-history">${[bot, ...bot.versions].map((item2, i) => `<li>
    <span class="ops-version">v${ctx.esc(String(item2.version))}</span>
    <div><strong>${ctx.esc(item2.name)}</strong> · ${locations[item2.location]} · ${ctx.esc(item2.caseId)}
      <p>${ctx.esc(item2.skill)} · ${ctx.esc(item2.trigger)}</p>
      <small>${notices[item2.notice]}</small></div>
    ${i === 0 ? status3("当前", "ops-good") : button2("revise", "基于此版改造", { value: String(i) }, ctx)}
  </li>`).join("")}</ol>`;
  }
  function detail(bot, cases, ui, ctx) {
    const { esc: esc2, icon: icon2 } = ctx;
    const pane = ui.pane || "runs";
    const active = bot.status === "active";
    const stopped = bot.status === "stopped";
    const entry2 = findCase(cases, bot);
    const warning = problem(bot, cases, ui.offline);
    const action3 = (key2, text, options2) => button2(key2, text, options2, ctx);
    return `<section class="ops-detail" data-ops-detail="${esc2(bot.id)}">
    <div class="ops-summary">
      <div class="ops-bot-head">
        <h3>${esc2(bot.name)} <span class="ops-version">v${esc2(String(bot.version))}</span></h3>
        ${status3(statuses[bot.status], active ? "ops-good" : "")}
        ${action3("revise", "改造版本", { icon: "branch", type: "quiet" })}
      </div>
      <dl class="ops-config">
        <dt>技能</dt><dd>${esc2(bot.skill)}</dd>
        <dt>触发</dt><dd>${esc2(bot.trigger)}</dd>
        <dt>通知</dt><dd>${notices[bot.notice]}</dd>
        <dt>关联 Case</dt><dd>${entry2 ? `<button type="button" data-ops-action="case" class="ops-text">${esc2(entry2.id)} · ${esc2(entry2.title)} ${icon2("right", 13)}</button>` : "已失效"}</dd>
      </dl>
      ${warning ? `<p class="ops-note ops-warn">${icon2("alert", 15)}${esc2(warning)}</p>` : ""}
      <div class="ops-actions">
        ${action3("test", "试运行", { icon: "play", type: active ? "" : "primary" })}
        ${active ? action3("run", "立即执行", { type: "primary" }) + action3("request", "演练请示", { icon: "chat" }) : ""}
        ${active ? action3("pause", "暂停", { icon: "pause", type: "quiet" }) : action3("resume", stopped ? "重新启用" : "恢复", { disabled: !!warning || stopped && !bot.retested })}
        ${stopped ? "" : action3("stop", "停用", { type: "quiet" })}
      </div>
      ${stopped && !bot.retested ? '<p class="ops-note">已停用，重新试跑通过后才能启用。</p>' : ""}
    </div>
    <div class="ops-panes">${Object.entries(panes).map(([key2, title]) => `<button type="button" data-ops-pane="${key2}" aria-pressed="${pane === key2}">${title}${key2 === "runs" ? " <span>" + bot.runs.length + "</span>" : ""}</button>`).join("")}
    </div>
    ${pane === "chat" ? conversation(bot, ctx, ui) : pane === "versions" ? history(bot, ctx) : records(bot, ctx, ui)}
  </section>`;
  }
  function options(field, cases) {
    switch (field) {
      case "location":
        return Object.entries(locations);
      case "notice":
        return Object.entries(notices);
      case "caseId":
        return cases.map((item2) => [item2.id, item2.id + " · " + item2.title]);
      case "name":
        return [["发布检查", "发布检查"], ["异常跟进", "异常跟进"]];
      case "skill":
        return skills.map((text) => [text, text]);
      case "trigger":
        return triggers.map((text) => [text, text]);
      default:
        return [];
    }
  }
  function wizard(draft, cases, ctx) {
    const { esc: esc2, icon: icon2 } = ctx;
    const { bot, step, result } = draft;
    const field = fields[step];
    const passed = result?.outcome === "tested";
    const changing = Boolean(bot.id);
    const choices = options(field, cases);
    const editable = ["name", "skill", "trigger"].includes(field);
    const action3 = (key2, label, opts2) => button2(key2, label, opts2, ctx);
    return `<section class="ops-builder pg-card">
    <div class="ops-builder-head">
      <h3>${icon2("bot", 18)}${changing ? "改造 Bot" : "新建 Bot"} <span class="ops-version">v${esc2(String(bot.version))}</span></h3>
      <small>${field ? `第 ${step + 1} 步，共 ${fields.length} 步` : "配置确认"}</small>
      ${action3("cancel", "取消", { type: "quiet" })}
    </div>
    <div class="ops-dialog">
      <div class="ops-say">${changing ? "点选要调整的回答，原版本会保留到新版本启用。" : "我会帮你设置运行位置、技能、触发条件、通知规则和参考 Case。"}</div>
      ${fields.map((key2, index) => {
      if (!bot[key2] || key2 === field) return "";
      const text = options(key2, cases).find(([value]) => bot[key2] === value)?.[1] || bot[key2];
      return `<div class="ops-answer"><span>${questions2[index]}</span>
          <button type="button" data-ops-action="edit" data-ops-value="${index}" title="修改回答">${esc2(text)} ${icon2("settings", 13)}</button></div>`;
    }).join("")}
      ${field ? `<div class="ops-say">${questions2[step]}</div>
        <div class="ops-actions">${choices.map(([value, title]) => action3("choose", title, { type: "ops-choice", value })).join("")}</div>
        ${editable ? `<form class="ops-compose" data-ops-form="builder">
          <input class="pg-input" autocomplete="off" required maxlength="${field === "name" ? "36" : "120"}" aria-label="${questions2[step]}"
            name="value" value="${esc2(draft.input ?? bot[field] ?? "")}" placeholder="${field === "name" ? "输入名称" : "也可以自定义一句话规则"}">
          <button type="submit" class="pg-btn primary">下一步 ${icon2("arrow", 14)}</button></form>` : ""}
        ${field === "caseId" && !choices.length ? '<p class="ops-note">暂无可用 Case。请先在 Case 库创建案例。</p>' : ""}
        ${field === "location" ? '<p class="ops-note">在离线演练中，PC 断开后只有服务器 Bot 可以执行。</p>' : ""}
      ` : `<div class="ops-say" aria-live="polite">${result ? status3(outcomes[result.outcome], passed ? "ops-good" : "ops-warn") + " " + esc2(result.content) : "配置齐了。试运行会检查配置和 Case 关联，确认后才能启用。"}</div>
        <div class="ops-actions">
          ${action3("trial", "试运行", { type: passed ? "" : "primary", icon: "play" })}
          ${action3("enable", changing ? "启用新版本" : "启用 Bot", { type: "primary", disabled: !passed, icon: "check" })}
        </div>`}
    </div>
  </section>`;
  }
  function botsPage(ctx, cases, selected) {
    const ui = ctx.ui.ops;
    return `<div class="ops-tools">
    <div class="ops-mode">${ctx.icon("shield", 16)}<strong>离线演练</strong><span>只写本机记录，不自动调度或发送消息。</span></div>
    ${button2("offline", ui.offline ? "恢复 PC 在线" : "模拟 PC 离线", { icon: "monitor" }, ctx)}
    ${ui.draft ? "" : button2("create", "新建 Bot", { icon: "plus", type: "primary" }, ctx)}
  </div>
  ${ui.offline ? `<p class="ops-disconnected">${ctx.icon("alert", 16)}已模拟 PC 离线，本机暂停执行。服务器 Bot 仍可执行演练。</p>` : ""}
  ${ui.draft ? wizard(ui.draft, cases, ctx) : `<div class="ops-work pg-card">
    <aside class="ops-roster">${roster2(ctx.state.ops, selected, ui, ctx)}</aside>
    ${detail(selected, cases, ui, ctx)}
  </div>`}`;
  }
  function modelPage(ctx) {
    const { esc: esc2, icon: icon2 } = ctx;
    const live = ctx.live();
    const preferred = ctx.state.ops.preferred;
    const number = (n) => n.toLocaleString("zh-CN");
    const total = models.reduce((sum, model) => sum + model.count, 0);
    const liveModel = live.model || "未采集";
    return `<section class="ops-models pg-card">
    <header class="ops-model-head">
      <h3>${icon2("monitor", 17)}本地 DSH</h3>
      ${live.connected ? status3("已连接", "ops-good") : status3("未连接")}
    </header>
    <div class="ops-table-wrap"><table class="ops-table">
      <thead><tr><th scope="col">合成模型</th><th scope="col">请求量</th><th scope="col">成功率</th><th scope="col">延迟</th><th scope="col">Token 用量</th></tr></thead>
      <tbody><tr><th scope="row">${esc2(liveModel)}</th>${"<td>未采集</td>".repeat(4)}</tr></tbody>
    </table></div>
    <p class="ops-note">${icon2("log", 15)}${live.connected ? "连接状态来自当前 DSH。" : "连接断开，当前模型可用性未知。"}请求与用量指标尚未接入。</p>
  </section>
  <section class="ops-models pg-card">
    <header class="ops-model-head">
      <h3>${icon2("chart", 17)}可用模型演练</h3>${status3("示例统计", "ops-warn")}
    </header>
    <div class="ops-table-wrap"><table class="ops-table">
      <thead><tr><th scope="col">示例模型</th><th scope="col">请求量</th><th scope="col">成功率</th><th scope="col">平均延迟</th><th scope="col">Token 用量</th><th scope="col">演练默认模型</th></tr></thead>
      <tbody>${models.map((model) => `<tr data-ops-model="${model.id}">
        <th scope="row">${model.title}</th>
        <td><div class="ops-count"><meter min="0" max="${total}" value="${model.count}" aria-label="请求量占比"></meter>${number(model.count)}</div></td>
        <td>${(model.success / model.count * 100).toFixed(1)}%</td>
        <td>${number(model.latency)} ms</td>
        <td>${number(model.tokens)}</td>
        <td>${preferred === model.id ? status3("演练默认", "ops-good") : button2("model", "设为演练默认", { value: model.id, type: "quiet" }, ctx)}</td>
      </tr>`).join("")}</tbody>
    </table></div>
    <p class="ops-note">${icon2("shield", 15)}固定样例，仅更改后续 Bot 演练记录中的模型标注。DSH 配置、实际调用和计费均不受影响。</p>
  </section>`;
  }
  function renderOps(host, ctx) {
    if (!ctx.state.ops?.bots) ctx.state.ops = initialState();
    const ops = ctx.state.ops;
    const ui = ctx.ui.ops ??= {};
    const tab = Object.hasOwn(tabs2, ui.tab) ? ui.tab : "sessions";
    const bot = ops.bots.find((item2) => item2.id === ui.botId) || ops.bots[0];
    const cases = tab === "bots" ? listCases(ctx.state) : [];
    const { icon: icon2 } = ctx;
    host.innerHTML = `<div class="ops-root">
    <div class="ops-nav">
      ${Object.entries(tabs2).map(([key2, title]) => `<button type="button" data-ops-tab="${key2}" aria-pressed="${key2 === tab}">${title}</button>`).join("")}
      <button type="button" data-ops-action="dsh" class="pg-btn quiet">${icon2("chat", 15)}打开本地 DSH</button>
    </div>
    ${tab === "sessions" ? '<div class="ops-live"></div>' : tab === "team" ? '<div class="ops-team"></div>' : tab === "bots" ? botsPage(ctx, cases, bot) : modelPage(ctx)}
  </div>`;
    const root = host.querySelector(".ops-root");
    if (tab === "sessions") ctx.renderLive(root.querySelector(".ops-live"));
    if (tab === "team") renderTeam(root.querySelector(".ops-team"), ctx);
    const turns = root.querySelector(".ops-turns");
    if (turns) turns.scrollTop = turns.scrollHeight;
    function refresh(message, save = false) {
      if (save) ctx.save();
      ctx.render();
      if (message) ctx.toast(message);
    }
    function updateDraft2(value) {
      const draft = ui.draft;
      const key2 = fields[draft.step];
      if (!value.trim()) return ctx.toast("请先填写回答");
      draft.bot[key2] = value.trim();
      draft.result = null;
      draft.input = void 0;
      const next = fields.findIndex((field) => !draft.bot[field]);
      draft.step = next < 0 ? fields.length : next;
      refresh();
    }
    function ask(question) {
      if (!question.trim()) return ctx.toast("请输入问题");
      bot.messages.push({ ask: question.trim(), answer: reply(bot, question, cases, ui.offline) });
      bot.messages = bot.messages.slice(-20);
      if (ui.questions) delete ui.questions[bot.id];
      refresh("", true);
      host.querySelector('[data-ops-form="chat"] input')?.focus({ preventScroll: true });
    }
    function enable() {
      const draft = ui.draft;
      if (draft.result?.outcome !== "tested") return ctx.toast("请先试运行");
      const warning = problem(draft.bot, cases, ui.offline);
      if (warning) return ctx.toast(warning);
      const old = ops.bots.find((item2) => item2.id === draft.bot.id);
      const current = {
        ...draft.bot,
        status: "active",
        id: old?.id || "bot-" + (ops.bots.length + 1),
        runs: [draft.result, ...old?.runs || []],
        messages: old?.messages || [],
        versions: old ? [definition(old), ...old.versions] : []
      };
      if (old) ops.bots[ops.bots.indexOf(old)] = current;
      else ops.bots.push(current);
      Object.assign(ui, { botId: current.id, pane: "runs", draft: null });
      refresh("已启用演练版本 v" + current.version, true);
    }
    root.onclick = (event) => {
      const target = event.target.closest("button");
      if (!target || target.disabled || target.closest(".ops-live,.ops-team")) return;
      const { opsAction: action3, opsTab, opsBot, opsPane, opsValue: value } = target.dataset;
      if (opsTab) {
        ui.tab = opsTab;
        return refresh();
      }
      if (opsBot) {
        Object.assign(ui, { botId: opsBot, pane: "runs" });
        return refresh();
      }
      if (opsPane) {
        ui.pane = opsPane;
        return refresh();
      }
      switch (action3) {
        case "dsh":
          return ctx.openDsh();
        case "model":
          if (!models.some((model) => model.id === value)) return;
          ops.preferred = value;
          return refresh("已更改演练默认模型，DSH 配置保持不变", true);
        case "case":
          return ctx.go("cases", { tab: "library", id: bot.caseId });
        case "offline":
          ui.offline = !ui.offline;
          if (ui.draft?.bot.location === "local") ui.draft.result = null;
          return refresh();
        case "create":
          ui.draft = { bot: { version: 1 }, step: 0 };
          return refresh();
        case "revise": {
          const base = [bot, ...bot.versions][Number(value || 0)];
          ui.draft = { bot: { ...definition(base), id: bot.id, version: bot.version + 1 }, step: fields.length };
          return refresh();
        }
        case "cancel":
          ui.draft = null;
          return refresh();
        case "edit":
          Object.assign(ui.draft, { step: Number(value), input: void 0, result: null });
          return refresh();
        case "choose":
          return updateDraft2(value);
        case "trial":
          ui.draft.result = simulate(ui.draft.bot, "test", cases, ctx);
          return refresh();
        case "enable":
          return enable();
        case "test":
        case "run":
        case "request": {
          if (action3 !== "test" && bot.status !== "active") return;
          const result = simulate(bot, action3 === "request" ? "ask" : action3, cases, ctx);
          bot.runs.unshift(result);
          if (bot.status === "stopped") bot.retested = result.outcome === "tested";
          ui.pane = "runs";
          return refresh(outcomes[result.outcome] + " · 仅本机演练", true);
        }
        case "pause":
          bot.status = "paused";
          return refresh("已暂停演练", true);
        case "stop":
          bot.status = "stopped";
          bot.retested = false;
          return refresh("已停用演练，历史记录保留", true);
        case "resume":
          if (bot.status === "stopped" && !bot.retested || problem(bot, cases, ui.offline)) return;
          bot.status = "active";
          return refresh("已恢复演练", true);
        case "ask":
          return ask(value);
      }
    };
    root.oninput = (event) => {
      const form = event.target.form;
      const value = event.target.value;
      if (form?.dataset.opsForm === "builder") ui.draft.input = value;
      if (form?.dataset.opsForm === "chat") (ui.questions ??= {})[bot.id] = value;
      if (form?.dataset.opsForm === "reply") (ui.answers ??= {})[bot.id + ":" + form.dataset.opsNumber] = value;
    };
    root.onsubmit = (event) => {
      const { opsForm, opsNumber } = event.target.dataset;
      if (!opsForm) return;
      event.preventDefault();
      const text = event.target.querySelector("input").value.trim();
      if (!text) return ctx.toast("请先填写内容");
      if (opsForm === "builder") return updateDraft2(text);
      if (opsForm === "chat") return ask(text);
      if (opsForm === "reply") {
        const run = bot.runs[bot.runs.length - Number(opsNumber)];
        if (run?.outcome !== "pending") return;
        run.outcome = "replied";
        run.response = text;
        if (ui.answers) delete ui.answers[bot.id + ":" + opsNumber];
        refresh("回复已留在本机，没有发送消息", true);
      }
    };
  }

  // modules/studio.mjs
  var scenes = [
    { id: "idle", name: "未预约", label: "立即预约", rule: "点按后变为已预约，给出开服提醒。" },
    { id: "reserved", name: "已预约", label: "已预约", rule: "展示提醒信息，允许取消预约。" },
    { id: "released", name: "已上线", label: "立即下载", rule: "首发后展示下载入口，替换预约按钮。" }
  ];
  var people2 = {
    review: ["周岚 · 交互设计", "陆遥 · 产品经理"],
    delegate: ["陈屿 · 研发负责人", "沈青 · 研发负责人"]
  };
  var statusLabels = {
    pending: "等待回应",
    withdrawn: "已撤回",
    returned: "已退回",
    accepted: "已接收",
    reviewed: "已评审"
  };
  var starter = {
    title: "逐星山谷",
    blurb: "穿过极光，点亮沉睡的星图。",
    ...Object.fromEntries(scenes.map((scene) => [scene.id, scene.label]))
  };
  var fields2 = { title: "游戏名称", blurb: "推荐语", idle: "未预约按钮", reserved: "已预约按钮", released: "上线按钮" };
  var limits = { title: 12, blurb: 32, idle: 10, reserved: 10, released: 10 };
  function createProject() {
    return { bound: true, versions: [{ version: 1, copy: { ...starter } }], prds: {}, edits: [] };
  }
  function nextIssueId(items) {
    const ids2 = items.map((item2) => /^PG-(\d+)$/.exec(item2.id)).filter(Boolean).map((match2) => Number(match2[1]));
    let index = Math.max(250, ...ids2) + 1;
    while (items.some((item2) => item2.id === "PG-" + index)) index++;
    return "PG-" + index;
  }
  function createPrd(item2, revision) {
    const { copy, version: version2 } = revision;
    return {
      version: version2,
      title: item2.title,
      summary: item2.summary,
      game: copy.title,
      blurb: copy.blurb,
      states: scenes.map((scene) => ({ name: scene.name, button: copy[scene.id], rule: scene.rule })),
      criteria: item2.criteria?.length ? [...item2.criteria] : [
        "三种状态分别展示对应文案。",
        "预约和取消操作只生效一次。",
        "上线后不再出现预约入口。"
      ]
    };
  }
  function parseEdit(input2, mode) {
    const pattern = /^(?:请|麻烦)?(?:帮我)?(?:把|将)?\s*(游戏名称|游戏名|标题|推荐语|副标题|简介|描述|文案|未预约按钮|已预约按钮|预约按钮|下载按钮|上线按钮|按钮文字|按钮文案|按钮|主按钮|CTA)?\s*(?:的?文案|的?文字)?\s*(?:修改为|改成|改为|换成|换为|设为|写成|改一下为|[：:])\s*(.+)$/i;
    const match2 = pattern.exec(input2.trim());
    if (!match2) return null;
    const key2 = {
      游戏名称: "title",
      游戏名: "title",
      标题: "title",
      副标题: "blurb",
      简介: "blurb",
      描述: "blurb",
      推荐语: "blurb",
      文案: "blurb",
      未预约按钮: "idle",
      预约按钮: "idle",
      已预约按钮: "reserved",
      下载按钮: "released",
      上线按钮: "released"
    }[match2[1]] ?? mode;
    const quoted = /^[“「『"'](.+)[”」』"'][。！!]?$/u.exec(match2[2]);
    return { key: key2, value: (quoted?.[1] ?? match2[2]).trim() };
  }
  var artworkNumber = 0;
  function landscape() {
    const key2 = "std-sky-" + ++artworkNumber;
    return `<svg class="std-landscape" viewBox="0 0 280 224" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${key2}-sky" x2="0" y2="1">
        <stop stop-color="#111c48"/><stop offset=".38" stop-color="#354c89"/>
        <stop offset=".67" stop-color="#97cad4"/><stop offset=".84" stop-color="#f4bc94"/><stop offset="1" stop-color="#ed987d"/>
      </linearGradient>
      <radialGradient id="${key2}-light">
        <stop stop-color="#ffe297" stop-opacity=".8"/><stop offset="1" stop-color="#ffd197" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${key2}-water" x2=".08" y2="1">
        <stop stop-color="#ffc792"/><stop offset=".14" stop-color="#8ac2d4"/><stop offset="1" stop-color="#294378"/>
      </linearGradient>
      <linearGradient id="${key2}-trail" x2="1" y2="0">
        <stop stop-color="#d4fcff" stop-opacity="0"/><stop offset=".55" stop-color="#c0faf9" stop-opacity=".36"/><stop offset="1" stop-color="#dffaff"/>
      </linearGradient>
    </defs>
    <path fill="url(#${key2}-sky)" d="M0 0h280v224H0z"/>
    <circle cx="189" cy="146" r="100" fill="url(#${key2}-light)"/>
    <g fill="none" stroke="url(#${key2}-trail)">
      <path d="M-24 186Q41 24 227 27" stroke-width=".85"/>
      <path d="M-32 177Q67 -8 292 17" stroke-width=".5"/>
      <path d="M-44 204Q33 21 203 35" stroke-width="1.4"/>
      <path d="M-54 156Q4 32 169 -4" stroke-width=".5"/>
      <path d="M44 195Q97 61 297 65" stroke-width=".75"/>
      <path d="M69 181Q122 78 318 69" stroke-width=".55"/>
    </g>
    <g fill="#efffff">
      <path d="M204 29l1.7 4.6L212 35l-6.3 1.7L204 43l-1.6-6.3L196 35l6.4-1.4z"/>
      <path d="M69 58l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM222 94l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
      ${Array.from({ length: 74 }, (_, i) => `<circle cx="${(17 + i * 79) % 279}" cy="${(3 + i * i * 7 + i * 37) % 135}" r="${i % 7 === 0 ? 1 : 0.55}" opacity="${0.45 + i % 6 / 11}"/>`).join("")}
    </g>
    <circle cx="183" cy="118" r="31" fill="#ffe8b4" opacity=".19"/>
    <circle cx="183" cy="118" r="24.5" fill="#fff2c7"/>
    <path fill="#fff4d1" opacity=".75" d="M115 128q23-3 32-2l12-3 41 1-22 2-6 2zm78-16 17-2 17-3 30 1-23 2-17 2z"/>
    <path fill="#8387ab" d="M0 121l36-8 49 22 18-2 14 6 15-5 29 9 15-6 8 1 15-7 7 3 19-8 8-2 23-15 24 2v63H0z"/>
    <path fill="#446c94" d="M0 99l29 10 10 16 9 2 17 15 18 3 20 11 14-5 7 3 20-8 17 5 7-2 24 9 24-14 28-6 36-31v67H0z"/>
    <path fill="#284d72" d="M0 122l29 6 32 21 27 6 14 7 14-1 26 7H0zm280 2-30 18-20 7-8 9-8 1-24 9h90z"/>
    <path fill="url(#${key2}-water)" d="M0 168h280v56H0z"/>
    <path fill="#ffedc9" d="M160 169h41l-25 2 19 2-31 1 15 2-24 2h45l-11 2-25 1 23 1-18 2 17 2h-28l23 3-13 2 20 2-27 1 19 3-10 1 14 2-27 5 24-1-15 4 21 1-23 4 6 2-17 3 25 2-13 4h12l23-14-21-2 20-3-17-1 4-3-10-1 19-2-17-2 11-4-8-1 13-4-13-2 29-4-21-1 15-4-17-1z" opacity=".65"/>
    <path fill="#f6e2be" d="M118 175h31l-12 1zm-17 7h43l-19 1zm105-4h27l-7 1zm-87 20h21l-4 1zm76-7h27l-8 1z"/>
    <path fill="#1a3653" d="M0 128l26 5 14 24 9 1 8 10 27 2 15 9 18 2-24 7-47 3L0 202zm280 23-21 5-7 12-8 4-21 5-22 8 45-3 34 4z"/>
    <path fill="#101f40" d="M0 172l22 5 10 8 23 1 24-4 5 6 16 2 16 6 9 9 19 7 5 12H0zm280 8-31 7-9 7-13 2-15 8-7 9-27 11h102z"/>
    <g fill="#10203d">
      <path d="M68 190l4-31h8l4 31zm2-28v-3h13v3zm1-10 5-6 6 6zm2 1h7v5h-7z"/>
      <path d="M0 161l10 7 4-28 5 20 4-6 5 23 6-15 5 25H0zm280-17-5 33-4-7-4 20-6-32-8 37-5-12-3 24h35z"/>
    </g>
    <path fill="#ffda90" d="M73 153h7v5h-7zM75 168h2v5h-2z"/>
    <path fill="#ffebb1" opacity=".23" d="M80 154l65-10-5 12-60 1z"/>
  </svg>`;
  }
  function phone(copy, mode, downloaded, esc2, icon2) {
    const reserved = mode === "reserved";
    const released = mode === "released";
    const hint = reserved ? "开服时将提醒你" : released ? "今日已开服" : "12 月 28 日 10:00 开服";
    return `<div class="std-phone" data-std-screen="${mode}">
    <div class="std-display">
      <div class="std-system" aria-hidden="true"><span>9:41</span><i></i>
        <svg viewBox="0 0 57 12" width="53" height="12" fill="currentColor">
          <path d="M0 7h3v4H0zm4-2h3v6H4zm4-2h3v8H8zm4-2h3v10h-3zM19 4q7-7 14 0l-1.4 1.4q-5.6-5.6-11.2 0zm2.8 2.8q4.2-4.2 8.4 0l-1.4 1.4q-2.8-2.8-5.6 0zM24.6 9.6q1.4-1.4 2.8 0L26 11z"/>
          <rect x="37" y="1" width="17" height="10" rx="2" fill="none" stroke="currentColor"/><rect x="39" y="3" width="13" height="6" rx="1"/><path d="M55 4h2v4h-2z"/>
        </svg>
      </div>
      <div class="std-mobile-head">今日推荐 <span>游戏精选</span></div>
      <div class="std-feature">
        ${landscape()}
        <span class="std-first">${released ? "今日首发" : "首发预约"}</span>
        <div class="std-copy">
          <h3 data-std-copy="title">${esc2(copy.title)}</h3>
          <p data-std-copy="blurb">${esc2(copy.blurb)}</p>
          <div class="std-call">
            <div class="std-tagline">${icon2(reserved ? "check" : "clock", 13)}${hint}</div>
            <button type="button" class="std-cta" data-std="cta" ${downloaded && released ? "disabled" : ""}>
              ${reserved ? icon2("check", 14) : ""}<span data-std-copy="button">${downloaded && released ? "已模拟下载" : esc2(copy[mode])}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="std-mobile-pager" aria-hidden="true"><b></b><i></i><i></i></div>
      <div class="std-home" aria-hidden="true"></div>
    </div>
  </div>`;
  }
  function action2(key2, label, style = "", attrs2 = "") {
    return `<button type="button" class="pg-btn ${style}" data-std="${key2}" ${attrs2}>${label}</button>`;
  }
  function newIssue(esc2, ui) {
    return `<form class="std-create" data-std-form="create">
    <div><h3>新建产品需求</h3><p>创建后可在统一看板继续推进。</p></div>
    <label>需求名称<input class="pg-input" required autofocus name="title" maxlength="50" data-std="title" value="${esc2(ui.newTitle ?? "")}" placeholder="例如，首发游戏开服提醒"></label>
    <label>业务方向<input class="pg-input" name="business" maxlength="24" placeholder="游戏推荐" value="${esc2(ui.newBusiness ?? "")}"></label>
    <label>需求描述<textarea class="pg-input" name="summary" rows="3" maxlength="300" placeholder="希望为谁解决什么问题？">${esc2(ui.newSummary ?? "")}</textarea></label>
    <label class="std-tick"><input type="checkbox" name="template" ${ui.newTemplate ? "checked" : ""}>绑定「游戏首发卡片」原型模板</label>
    <div class="std-actions">${action2("cancel-new", "取消")}<button class="pg-btn primary" data-std="create" type="submit">创建并加入看板</button></div>
  </form>`;
  }
  function versionPicker(view) {
    const { esc: esc2, project, draft, revision, locked } = view;
    return `<label class="std-version">${view.icon("layers", 15)}
    <select data-std="version" aria-label="原型版本" ${locked ? "disabled" : ""}>
      ${project.draft ? `<option value="draft" ${draft ? "selected" : ""}>草稿</option>` : ""}
      ${project.versions.slice().reverse().map((entry2) => `<option value="${esc2(entry2.version)}" ${!draft && revision === entry2 ? "selected" : ""}>v${esc2(entry2.version)}</option>`).join("")}
    </select>
  </label>`;
  }
  function preview(view) {
    const { mode, copy, ui, esc: esc2, icon: icon2 } = view;
    const hint = mode === "released" ? ui.downloaded ? "已完成模拟下载，不会下载文件" : "点按按钮模拟下载" : mode === "reserved" ? "再次点按按钮可取消预约" : "点按手机内的按钮体验预约";
    return `<section class="std-bed" aria-label="原型预览">
    <div class="std-bed-top">
      <div class="std-modes" role="group" aria-label="卡片状态">
        ${scenes.map((scene) => action2("mode", scene.name, "std-mode", `data-value="${scene.id}" aria-pressed="${mode === scene.id}"`)).join("")}
      </div>
      ${versionPicker(view)}
    </div>
    <div class="std-device">${phone(copy, mode, ui.downloaded, esc2, icon2)}</div>
    <div class="std-hint" aria-live="polite">${icon2("phone", 14)}${hint}</div>
  </section>`;
  }
  function editor2(view) {
    const { ui, mode, copy, revision, project, draft, current, esc: esc2, icon: icon2 } = view;
    const lastEdit = project.edits.at(-1);
    const suggestion = copy.idle === "开服提醒我" ? "预约按钮改成「立即预约」" : "预约按钮改成「开服提醒我」";
    const readOnly = !draft && (revision !== current || project.draft);
    const version2 = esc2(revision.version);
    if (readOnly) {
      return `<div class="std-content">
      <div class="std-intro">${icon2("layers", 18)}<strong>已保存的原型 v${version2}</strong></div>
      <p>此版本只读。切换状态可检查当时的卡片文案。</p>
      <div class="std-diff">${Object.entries(fields2).map(([key2, title]) => `<div><span>${title}</span><b>${esc2(copy[key2])}</b></div>`).join("")}</div>
      <div class="std-actions">${action2("prd", "查看或生成 PRD")}${action2("latest", project.draft ? "继续编辑草稿" : "回到最新版本", "primary")}</div>
    </div>`;
    }
    return `<div class="std-content">
    <div class="std-intro">${icon2("spark", 17)}<strong>调整首发卡片</strong><span class="std-local">本地演练</span></div>
    <div class="std-exchange" aria-live="polite">
      ${lastEdit ? `<div class="std-speech">${esc2(lastEdit.request)}</div>
        <p>${esc2(lastEdit.reply)}</p>` : `<div class="std-speech">设计一张首发卡片，能预约，也能在上线后下载。</div>
        <p>已准备好三个状态。直接点按手机里的按钮，或在上方切换状态查看效果。</p>`}
      ${project.edits.length > 1 ? `<details class="std-past"><summary>之前的修改 · ${esc2(project.edits.length - 1)}</summary>
        ${project.edits.slice(0, -1).reverse().map((edit) => `<p>${esc2(edit.request)}<br>${esc2(edit.reply)}</p>`).join("")}</details>` : ""}
    </div>
    <div class="std-compose">
      <div class="std-suggestions">${action2("suggest", icon2("spark", 13) + suggestion, "std-suggest")}</div>
      <form data-std-form="prompt" class="std-prompt">
        <input data-std="prompt" name="prompt" aria-label="本地修改指令" maxlength="100" value="${esc2(ui.prompt ?? "")}" placeholder="例如，标题改成「飞越星河」" required>
        <button class="pg-btn primary" type="submit" aria-label="应用本地修改" data-std="apply">${icon2("send", 15)}</button>
      </form>
      ${ui.error ? `<p class="std-error" role="alert">${esc2(ui.error)}</p>` : ""}
      <details class="std-manual" ${ui.direct ? "open" : ""}>
        <summary>直接修改文案</summary>
        <form data-std-form="copy">
          ${["title", "blurb", mode].map((key2) => `<label>${fields2[key2]}<input class="pg-input" name="${key2}" required maxlength="${limits[key2]}" value="${esc2(copy[key2])}"></label>`).join("")}
          <button class="pg-btn" type="submit" data-std="apply-copy">应用到草稿</button>
        </form>
      </details>
    </div>
    <div class="std-bottom">
      <div class="std-footnote">${draft ? "草稿仅保存在本地" : `原型 v${version2} 已保存`}${draft ? action2("discard", "放弃修改", "quiet") : ""}</div>
      <div class="std-actions">
        ${action2("save", `保存 v${esc2(current.version + 1)}`, draft ? "primary" : "", draft ? "" : 'disabled title="修改后可以保存新版本"')}
        ${action2("prd", icon2("file", 15) + (project.prds[revision.version] && !draft ? "查看 PRD" : "生成 PRD"), draft ? "" : "primary", draft ? 'disabled title="请先保存原型"' : "")}
      </div>
    </div>
  </div>`;
  }
  function documentPane(view) {
    const { project, revision, draft, current, icon: icon2, esc: esc2, ui, card: card2 } = view;
    const prd = project.prds[revision.version];
    if (draft || !prd) {
      return `<div class="std-content"><div class="std-intro">${icon2("file", 17)}<strong>产品需求文档</strong></div>
      <p>${draft ? "还有修改未保存。保存后即可为新版生成文档。" : "将根据当前版本生成卡片文案、状态规则和验收标准。"}</p>
      <div class="std-actions">${draft ? action2("save", "保存 v" + esc2(current.version + 1), "primary") : action2("prd", "生成 PRD", "primary")}</div></div>`;
    }
    return `<article class="std-content std-prd" data-std-prd="${esc2(prd.version)}">
    <div class="std-intro"><strong>${esc2(prd.title)}</strong><span class="std-local">PRD v${esc2(prd.version)}</span></div>
    <p>${esc2(prd.summary)}</p>
    <section><h4>卡片文案</h4><p>${esc2(prd.game)}<br>${esc2(prd.blurb)}</p></section>
    <section><h4>状态与交互</h4>
      ${prd.states.map((row) => `<div class="std-rule"><strong>${esc2(row.name)} · ${esc2(row.button)}</strong><p>${esc2(row.rule)}</p></div>`).join("")}
    </section>
    <section><h4>验收标准</h4><ul>${prd.criteria.map((entry2) => `<li>${esc2(entry2)}</li>`).join("")}</ul></section>
    <div class="std-actions">${action2("details", "查看需求")}${ui.readingCard && card2 ? action2("return-card", "返回模拟私聊", "primary") : revision === current && !project.draft ? action2("start-handoff", "发起交接", "primary") : action2("latest", "回到最新版本", "primary")}</div>
  </article>`;
  }
  function handoffPicker(view) {
    const { ui, item: item2, current, icon: icon2, esc: esc2, cards: cards2, project } = view;
    if (project.draft) return `<div class="std-content">
    <div class="std-intro">${icon2("layers", 17)}<strong>先保存本次修改</strong></div>
    <p>交接卡会绑定一个固定版本，之后的修改不会改变附件。</p>
    <div class="std-actions">${action2("cancel-choice", "取消")}${action2("save", "保存 v" + esc2(current.version + 1), "primary")}</div>
  </div>`;
    if (ui.kind === "review" || ui.kind === "delegate") {
      const review = ui.kind === "review";
      const message = `${review ? "请评审" : "请接收开发任务"}「${item2.title}」原型 v${current.version}。${review ? "请核对交互和文案。" : "接收后将生成 SE 和 4 条 Story。"}`;
      return `<form data-std-form="send" class="std-content">
      <div class="std-intro"><strong>${review ? "邀请评审" : "委托任务"}</strong><span class="std-local">模拟私聊</span></div>
      <label>收件人<select class="pg-input" name="recipient" data-std="person">
        ${people2[ui.kind].map((person2) => `<option ${person2 === ui.person ? "selected" : ""}>${esc2(person2)}</option>`).join("")}
      </select></label>
      <label>私聊内容<textarea class="pg-input" required name="message" rows="4" maxlength="250">${esc2(ui.message ?? message)}</textarea></label>
      <div class="std-attachment">${icon2("file", 17)}原型 v${esc2(current.version)} 和 PRD v${esc2(current.version)}</div>
      <p>${project.prds[current.version] ? "" : "确认时会生成本地 PRD。"}仅生成模拟私聊，不会通知真实联系人。</p>
      <div class="std-actions">${action2("cancel", "取消")}<button class="pg-btn primary" data-std="confirm" type="submit">确认模拟发送</button></div>
    </form>`;
    }
    const assigned = cards2.some((card2) => card2.status === "accepted");
    return `<div class="std-content">
    <div class="std-intro"><strong>原型 v${esc2(current.version)} 已保存在本地</strong></div>
    <p>按需邀请其他人参与。每次发送前，你都能检查收件人和消息。</p>
    <div class="std-options">
      ${action2("only", icon2("check", 18) + "<span><strong>仅保存</strong><small>留在本地，稍后再交接</small></span>")}
      ${action2("review", icon2("chat", 18) + "<span><strong>邀请评审</strong><small>收集意见，保留当前负责人</small></span>")}
      ${action2("delegate", icon2("branch", 18) + "<span><strong>委托任务</strong><small>" + (assigned ? "这条需求已被接收" : "接收后模拟生成 SE 和 4 条 Story") + "</small></span>", "", assigned ? "disabled" : "")}
    </div>
    <div class="std-actions">${cards2.length ? action2("history", "查看交接记录") : ""}${action2("cancel-choice", "取消", "quiet")}</div>
  </div>`;
  }
  function handoffCard(view) {
    const { cards: cards2, card: card2, item: item2, ui, esc: esc2, icon: icon2, pending } = view;
    const receiver = ui.role === "receiver";
    const waiting = card2.status === "pending";
    const review = card2.kind === "review";
    const returnForm = ui.reply && waiting && receiver;
    const member = receiver ? card2.to : card2.from;
    return `<div class="std-content std-inbox">
    <div class="std-intro"><strong>模拟私聊</strong>
      <select class="std-record" data-std="record" aria-label="交接记录">
        ${cards2.map((row) => `<option value="${esc2(row.id)}" ${row === card2 ? "selected" : ""}>${esc2(row.id)} · ${esc2(statusLabels[row.status])}</option>`).join("")}
      </select>
    </div>
    <div class="std-roles" role="group" aria-label="演练角色">
      ${action2("sender", "发起人", "", `aria-pressed="${!receiver}"`)}
      ${action2("receiver", "受邀方", "", `aria-pressed="${receiver}"`)}
      <span>${esc2(member)}</span>
    </div>
    <div class="std-invitation" data-std-card="${esc2(card2.id)}" data-status="${esc2(card2.status)}">
      <div class="std-intro"><strong>${review ? "评审邀请" : "任务委托"} · ${esc2(item2.id)}</strong><span class="std-local">${esc2(statusLabels[card2.status])}</span></div>
      <p>${esc2(card2.from)} → ${esc2(card2.to)}</p>
      ${card2.status === "withdrawn" ? "" : `<div class="std-message">${esc2(card2.message)}</div>
      <div class="std-attachment">${icon2("phone", 15)} 原型 v${esc2(card2.version)}${action2("read-prd", "查看 PRD", "quiet")}</div>`}
    </div>
    ${card2.reason ? `<div><strong>${card2.status === "returned" ? "退回原因" : "评审意见"}</strong><p>${esc2(card2.reason)}</p></div>` : ""}
    ${card2.status === "withdrawn" ? "<p>该邀请已失效，无法再接收或退回。</p>" : ""}
    ${card2.status === "accepted" ? `<section class="std-result"><strong>${esc2(item2.se.id)} · 已在本地拆分</strong>
      <ul>${item2.stories.map((story) => `<li>${esc2(story.id)}　${esc2(story.title)}</li>`).join("")}</ul><div class="std-actions">${action2("details", "在需求中查看")}${receiver ? action2("execute", card2.receiverSessionId ? "接收方原会话" : "接收方核对交接", "primary") : ""}</div></section>` : ""}
    ${returnForm ? `<form class="std-reply" data-std-form="reply">
      <label>${ui.reply === "return" ? "退回原因" : "评审意见"}<textarea class="pg-input" rows="2" required maxlength="200" name="reason">${esc2(ui.reason ?? "")}</textarea></label>
      <div class="std-actions">${action2("cancel-reply", "取消")}<button class="pg-btn primary" type="submit" data-std="confirm-reply">${ui.reply === "return" ? "确认退回" : "提交意见"}</button></div>
    </form>` : ""}
    ${waiting && receiver && !returnForm ? `<p>${review ? "评审只记录反馈，不会转交任务。" : "接收会将这条需求转入开发，模拟生成 SE 和 4 条 Story。"}</p>
      <div class="std-actions">${action2("return", "退回")}${review ? action2("feedback", "填写评审意见", "primary") : action2("accept", "接收任务", "primary")}</div>` : ""}
    ${waiting && !receiver ? `<div class="std-actions">${action2("withdraw", "撤回邀请")}${action2("open-receiver", "切换到受邀方", "primary")}</div>` : ""}
    ${!waiting && !receiver ? `<div class="std-actions">${pending ? action2("history", "查看待处理邀请") : action2("choose", "发起新交接", "primary")}</div>` : ""}
  </div>`;
  }
  function workspace(view) {
    const { ui, item: item2, esc: esc2, icon: icon2, project, tab, pending, card: card2 } = view;
    const toolbar3 = `<div class="std-toolbar">
    <label class="std-requirement">${icon2("layers", 17)}
      <select data-std="project" aria-label="当前需求">
        ${view.items.map((row) => `<option value="${esc2(row.id)}" ${row === item2 ? "selected" : ""}>${esc2(row.id)}　${esc2(row.title)}</option>`).join("")}
      </select>
    </label>
    ${action2("issue", "需求详情", "quiet")}
    <div class="std-spacer"></div>
    ${action2("new", icon2("plus", 15) + "新建需求")}
    ${action2("chat", icon2("chat", 15) + (item2.sessionId ? "继续 DSH 会话" : "打开 DSH 会话"), "", 'title="前往此需求的官方会话，内容由你手动发送"')}
  </div>`;
    if (ui.creating) return newIssue(esc2, ui);
    if (!project?.bound) return `${toolbar3}<section class="std-empty">
    ${icon2("phone", 30)}<h3>此需求尚未绑定原型</h3>
    <p>可为这条需求单独创建一份游戏首发卡片，也可以先在 DSH 会话中继续讨论。</p>
    ${action2("bind", "绑定首发卡片模板", "primary")}</section>`;
    const pane = tab === "prd" ? documentPane(view) : tab === "handoff" ? card2 ? handoffCard(view) : handoffPicker(view) : editor2(view);
    return `${toolbar3}<div class="std-layout">
    ${tab === "handoff" && ui.role === "receiver" && card2?.status === "withdrawn" ? `<div class="std-empty">${icon2("file", 25)}<p>发起人已撤回这张卡片，附件不可用。</p></div>` : preview(view)}
    <section class="std-panel">
      <div class="std-tabs" role="group" aria-label="工坊工具">
        ${[["preview", "原型对话"], ["document", "需求文档"], ["handoff", "设计交接"]].map(([key2, title]) => action2(key2, title + (key2 === "handoff" && pending ? '<i aria-label="有待处理邀请"></i>' : ""), "quiet", `aria-pressed="${tab === (key2 === "document" ? "prd" : key2)}"`)).join("")}
      </div>
      ${pane}
    </section>
  </div>`;
  }
  function inspect(ctx) {
    const { state, icon: icon2 } = ctx;
    const esc2 = (value) => ctx.esc(String(value ?? ""));
    const ui = ctx.ui.studio ??= {};
    const data = state.studio ??= {};
    data.projects ??= {};
    data.cards ??= [];
    data.projects["PG-251"] ??= createProject();
    const items = state.items;
    const selectedId = ui.id ?? data.cards.find((row) => row.id === ui.cardId)?.issueId ?? "PG-251";
    const item2 = items.find((row) => row.id === selectedId);
    if (!item2) return { items, ui, esc: esc2 };
    const project = data.projects[item2.id];
    const tab = ["prd", "handoff"].includes(ui.tab) ? ui.tab : "preview";
    const cards2 = data.cards.filter((row) => row.issueId === item2.id).reverse();
    const pending = cards2.find((row) => row.status === "pending");
    const card2 = ui.choosing && !pending ? null : cards2.find((row) => row.id === ui.cardId) ?? pending ?? cards2[0];
    const locked = tab === "handoff" || Boolean(tab === "prd" && ui.readingCard && card2);
    const current = project?.versions.at(-1);
    const selected = locked ? card2?.version : ui.version;
    const revision = project?.versions.find((row) => row.version === Number(selected)) ?? current;
    const draft = Boolean(project?.draft && (!selected || selected === "draft"));
    const copy = draft ? project.draft : revision?.copy;
    const mode = scenes.some((scene) => scene.id === ui.mode) ? ui.mode : "idle";
    return { ui, data, item: item2, items, esc: esc2, icon: icon2, project, tab, cards: cards2, pending, card: card2, locked, current, revision, draft, copy, mode };
  }
  function acceptTask(view) {
    const { item: item2, card: card2 } = view;
    const number = item2.id.replace(/^PG-/, "");
    const titles = ["首发卡片展示", "预约与取消", "开服提醒及下载", "状态切换与验收"];
    const se = { id: "SE-" + number, title: item2.title };
    const stories2 = titles.map((title, index) => ({ id: "ST-" + number + "-" + (index + 1), title, stage: "build" }));
    Object.assign(item2, {
      stage: "build",
      owner: card2.to.split(" · ")[0],
      health: "active",
      se,
      stories: stories2,
      next: `本地演练已生成 ${se.id} 和 4 条 Story，待研发拆解确认`
    });
    card2.status = "accepted";
    card2.seId = se.id;
  }
  function updateDraft(ctx, view, edits, request2) {
    const { current, project, ui, draft, copy, revision } = view;
    if (revision !== current || project.draft && !draft) return ctx.toast("请先回到当前草稿");
    const changes = Object.entries(edits).filter(([key2, value]) => value !== copy[key2]);
    if (!changes.length) return ctx.toast("文案没有变化");
    for (const [key2, value] of changes) {
      if (!value || value.length > limits[key2]) return ctx.toast(`${fields2[key2]}请填写 1 到 ${limits[key2]} 个字符`);
      if (scenes.some((scene) => scene.id === key2)) ui.mode = key2;
    }
    const updated = { ...copy, ...edits };
    project.draft = Object.keys(fields2).some((key2) => updated[key2] !== current.copy[key2]) ? updated : null;
    const reply2 = changes.map(([key2, value]) => `${fields2[key2]}已改为「${value}」`).join("，") + "。";
    project.edits.push({ request: request2, reply: reply2 });
    Object.assign(ui, { prompt: "", error: "", direct: false, downloaded: false, version: project.draft ? "draft" : current.version });
    ctx.save();
    ctx.render();
  }
  function renderStudio(host, ctx) {
    const view = inspect(ctx);
    const { ui, data, project, item: item2, esc: esc2, tab, revision, current, draft, card: card2, mode, copy } = view;
    if (!item2) {
      host.innerHTML = '<div class="std-empty">找不到该需求，请从看板重新选择。</div>';
      return;
    }
    host.innerHTML = `<section class="std-root pg-card">${workspace(view)}</section>`;
    const root = host.firstElementChild;
    const active = () => host.firstElementChild === root && ctx.ui.studio === ui;
    const open = (changes = {}) => {
      Object.assign(ui, changes);
      ctx.render();
    };
    const persist = (changes, text) => {
      ctx.save();
      open(changes);
      if (text) ctx.toast(text);
    };
    const jump = (id) => {
      ctx.ui.studio = { id };
      ctx.render();
    };
    const latest2 = () => open({ tab: "preview", version: project.draft ? "draft" : current.version, downloaded: false });
    const resetInvite = { kind: "", person: "", message: void 0, reply: "", reason: "", role: "sender", readingCard: false };
    const waiting = () => data.cards.some((row) => row.issueId === item2.id && row.status === "pending");
    const assigned = () => item2.se || data.cards.some((row) => row.issueId === item2.id && row.status === "accepted");
    const validCard = (role) => tab === "handoff" && card2?.status === "pending" && data.cards.includes(card2) && card2.issueId === item2.id && (ui.role ?? "sender") === role;
    const attach = (entry2) => {
      project.prds[entry2.version] ??= createPrd(item2, entry2);
    };
    root.oninput = (event) => {
      const field = event.target;
      const form = field.form?.dataset.stdForm;
      if (form === "prompt") ui.prompt = field.value;
      if (form === "reply") ui.reason = field.value;
      if (form === "send") {
        if (field.name === "message") ui.message = field.value;
        else ui.person = field.value;
      }
      if (form === "create") {
        if (field.name === "template") ui.newTemplate = field.checked;
        if (field.name === "title") ui.newTitle = field.value;
        if (field.name === "business") ui.newBusiness = field.value;
        if (field.name === "summary") ui.newSummary = field.value;
      }
    };
    root.onchange = (event) => {
      if (!active()) return;
      const { dataset, value } = event.target;
      if (dataset.std === "project") return jump(value);
      if (dataset.std === "version" && !view.locked) {
        return open({ tab: tab === "handoff" ? "preview" : tab, version: value === "draft" ? value : Number(value), downloaded: false, error: "" });
      }
      if (dataset.std === "record") open({ cardId: value, reply: "", reason: "", downloaded: false });
    };
    root.onsubmit = (event) => {
      event.preventDefault();
      if (!active()) return;
      const form = event.target;
      const get = (name) => form.elements.namedItem(name).value.trim();
      switch (form.dataset.stdForm) {
        case "create": {
          const title = get("title");
          if (!title) return ctx.toast("请填写需求名称");
          const id = nextIssueId(view.items);
          const bound = form.elements.namedItem("template").checked;
          view.items.unshift({
            id,
            title,
            business: get("business") || "游戏推荐",
            version: "v1.0",
            stage: bound ? "design" : "discover",
            owner: "林然",
            summary: get("summary") || title,
            health: "active",
            next: bound ? "确认首发卡片原型" : "补充需求与验收标准",
            criteria: [],
            source: "本地",
            sessionId: ""
          });
          if (bound) data.projects[id] = createProject();
          ctx.save();
          jump(id);
          return ctx.toast(`${id} 已加入统一看板`);
        }
        case "prompt": {
          const request2 = get("prompt");
          const edit = parseEdit(request2, mode);
          if (!edit) return open({ error: "本地演练支持“标题改成…”“推荐语改成…”和“按钮改成…”。也可以直接修改文案。" });
          return updateDraft(ctx, view, { [edit.key]: edit.value }, request2);
        }
        case "copy": {
          const values = Object.fromEntries(["title", "blurb", mode].map((key2) => [key2, get(key2)]));
          return updateDraft(ctx, view, values, "直接编辑卡片文案");
        }
        case "send": {
          const to = get("recipient");
          const message = get("message");
          const kind = ui.kind;
          if (!people2[kind]?.includes(to) || !message) return ctx.toast("请选择受邀人并填写消息");
          if (waiting() || kind === "delegate" && assigned()) return ctx.toast("该需求已有待处理邀请或已委托");
          if (project.draft || project.versions.at(-1) !== current) return ctx.toast("原型已修改，请先确认最新版本");
          attach(current);
          const id = "H-" + (data.cards.length + 1);
          data.cards.push({ id, issueId: item2.id, version: current.version, from: item2.owner, to, kind, message, status: "pending" });
          return persist({ ...resetInvite, choosing: false, cardId: id, tab: "handoff" }, "已生成模拟私聊，仅本地可见");
        }
        case "reply": {
          if (!validCard("receiver") || !ui.reply) return ctx.toast("该邀请已失效");
          const reason = get("reason");
          if (!reason) return ctx.toast("请填写具体意见");
          card2.status = ui.reply === "return" ? "returned" : "reviewed";
          card2.reason = reason;
          return persist({ reply: "", reason: "" }, statusLabels[card2.status]);
        }
      }
    };
    root.onclick = (event) => {
      const button3 = event.target.closest("button[data-std]");
      if (!active() || !button3 || button3.disabled || button3.type === "submit") return;
      const { std, value } = button3.dataset;
      switch (std) {
        case "new":
          return open({ creating: true });
        case "cancel-new":
          return open({ creating: false, newTitle: "", newBusiness: "", newSummary: "", newTemplate: false });
        case "bind":
          if (project?.bound) return;
          data.projects[item2.id] = createProject();
          if (item2.stage === "discover") {
            item2.stage = "design";
            item2.next = "确认首发卡片原型";
          }
          return persist({ tab: "preview", mode: "idle", version: 1 }, "已独立绑定原型 v1");
        case "details":
        case "issue":
          return ctx.issue(item2.id);
        case "chat": {
          const context = copy ? `
首发卡片${draft ? "草稿" : " v" + revision.version}「${copy.title}」
${copy.blurb}
` + scenes.map((scene) => scene.name + "按钮为「" + copy[scene.id] + "」").join("，") : "";
          return ctx.chat(item2.id, `请和我一起完善需求 ${item2.id}「${item2.title}」。${context}${ui.prompt ? "\n" + ui.prompt : ""}`);
        }
        case "mode":
          return open({ mode: value, downloaded: false });
        case "cta":
          if (mode === "released") return open({ downloaded: true });
          return open({ mode: mode === "idle" ? "reserved" : "idle" });
        case "cancel-choice":
        case "preview":
          return open({ tab: "preview", ...resetInvite });
        case "latest":
          return latest2();
        case "suggest": {
          const value2 = copy.idle === "开服提醒我" ? "立即预约" : "开服提醒我";
          return updateDraft(ctx, view, { idle: value2 }, `预约按钮改成「${value2}」`);
        }
        case "discard":
          if (!draft) return;
          project.draft = null;
          project.edits.push({ request: "放弃草稿", reply: `已还原至原型 v${current.version}。` });
          return persist({ version: current.version, downloaded: false, error: "" });
        case "save": {
          if (!draft || !project.draft) return;
          const version2 = current.version + 1;
          project.versions.push({ version: version2, copy: { ...project.draft } });
          project.draft = null;
          return persist({ version: version2, downloaded: false, error: "" }, `已在本地保存原型 v${version2}`);
        }
        case "document":
          return open({ tab: "prd" });
        case "prd":
          if (draft) return ctx.toast("请先保存草稿");
          attach(revision);
          return persist({ tab: "prd", version: revision.version });
        case "read-prd":
          if (!card2 || card2.status === "withdrawn") return ctx.toast("该邀请已失效");
          return open({ tab: "prd", version: card2.version, readingCard: true });
        case "return-card":
          return open({ tab: "handoff", readingCard: false });
        case "start-handoff":
        case "handoff":
          return open({ tab: "handoff", choosing: false, ...resetInvite });
        case "only":
          return persist({ tab: "preview", version: current.version, downloaded: false }, "原型已保存在本地，未发送邀请");
        case "choose":
          return open({ ...resetInvite, choosing: true, version: current.version });
        case "cancel":
          return open({ ...resetInvite, choosing: true });
        case "history":
          return open({ ...resetInvite, choosing: false, cardId: void 0 });
        case "delegate":
        case "review":
          if (waiting() || std === "delegate" && assigned()) return ctx.toast("该需求已有待处理邀请或已委托");
          return open({ ...resetInvite, kind: std, choosing: true });
        case "open-receiver":
          return open({ role: "receiver", reply: "", reason: "" });
        case "execute":
          if (card2?.kind !== "delegate" || card2.status !== "accepted" || ui.role !== "receiver") return;
          if (card2.receiverSessionId) return ctx.openDsh(card2.receiverSessionId);
          return ctx.go("agent", { id: item2.id, assignment: card2.id, draft: "核对交接 " + item2.id });
        case "sender":
        case "receiver":
          return open({ role: std, reply: "", reason: "" });
        case "withdraw":
          if (!validCard("sender")) return ctx.toast("该邀请已失效");
          card2.status = "withdrawn";
          return persist({ reply: "" }, "已撤回，旧卡无法再接收");
        case "return":
        case "feedback":
          if (!validCard("receiver")) return ctx.toast("该邀请已失效");
          return open({ reply: std });
        case "cancel-reply":
          return open({ reply: "", reason: "" });
        case "accept":
          if (!validCard("receiver") || card2.kind !== "delegate" || assigned()) return ctx.toast("任务已处理或邀请已失效");
          acceptTask(view);
          return persist({ reply: "" }, "已接收，原需求已更新");
      }
    };
  }

  // modules/portals.mjs
  var entries = [
    ["issues", "DevOps", "checklist", "jade", "项目协作", "需求管理与评审"],
    ["repo", "代码仓", "branch", "indigo", "项目协作", "分支与合并请求"],
    ["bot", "Bot 助手", "bot", "violet", "项目协作", "协作与交接"],
    ["cases", "API 测试", "book", "blue", "质量验证", "测试用例与验收标准"],
    ["devices", "鸿蒙设备", "phone", "jade", "质量验证", "设备与系统版本"],
    ["events", "埋点分析", "chart", "ochre", "质量验证", "打点与事件序列"],
    ["logs", "日志查询", "log", "indigo", "运行观测", "HiLog 日志检索"],
    ["cloud", "云服务", "layers", "blue", "运行观测", "环境与部署记录"],
    ["db", "数据库", "server", "violet", "运行观测", "数据库工单与记录"],
    ["google", "Google", "search", "blue", "外部网站", "外部搜索 · 离线示例"],
    ["bilibili", "Bilibili", "play", "violet", "外部网站", "视频站点 · 离线示例"]
  ].map(([id, name, icon2, tone, type, hint]) => ({
    id,
    name,
    icon: icon2,
    tone,
    type,
    hint,
    address: `https://${id}.example.invalid/`
  }));
  var stages2 = { discover: "需求梳理", design: "方案设计", build: "开发中", verify: "测试验证", release: "发布" };
  var fields3 = ["title", "stage", "note"];
  function newTab(data, business = "") {
    const tab = {
      id: String(++data.next),
      portal: "",
      business,
      search: "",
      type: "",
      grouped: true,
      favoritesOnly: false,
      query: "",
      selected: "",
      drafts: {},
      history: [],
      revision: 0,
      manual: false,
      paused: false,
      offline: false,
      proposal: null
    };
    data.tabs.push(tab);
    data.active = tab.id;
    return tab;
  }
  function initialData() {
    const data = { next: 0, tabs: [], active: "", favorites: ["issues", "repo", "logs"], custom: [], records: {} };
    newTab(data);
    return data;
  }
  function matches(values, query) {
    return values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  }
  function log(tab, action3) {
    const time2 = (/* @__PURE__ */ new Date()).toTimeString().slice(0, 8);
    tab.history.unshift({ time: time2, action: action3 });
    tab.history.length = Math.min(40, tab.history.length);
  }
  function invalidate2(tab) {
    tab.revision++;
    delete tab.audit;
    if (tab.proposal) log(tab, "已取消旧建议，草稿未变");
    tab.proposal = null;
  }
  function takeover(tab, action3) {
    invalidate2(tab);
    if (!tab.manual) log(tab, action3);
    tab.manual = true;
  }
  function dirty(draft) {
    return fields3.some((key2) => draft[key2] !== draft.base[key2]);
  }
  function snapshot2(portal, item2) {
    switch (portal.id) {
      case "repo":
        return ["开发分支", `feature/${item2.id.toLowerCase()}`, "合并请求等待评审", "确认分支关联的需求与回归用例。"];
      case "bot":
        return ["交接事项", item2.owner, item2.next, "补充验收范围和下一位跟进人。"];
      case "cases":
        return ["验收用例", `${item2.criteria.length} 条标准`, item2.criteria.join(" · ") || item2.next, "逐项记录验收结果和未覆盖场景。"];
      case "devices":
        return ["演练设备", "HarmonyOS · 模拟手机", "合成设备 PG-DEV-03", "记录系统版本与设备日志的采集时段。"];
      case "events":
        return ["预期事件", "曝光 → 点击 → 结果", "尚未接入实际事件流", "核对实际事件顺序及缺失项。"];
      case "logs":
        return ["样例日志", "INFO  page_ready", `trace · demo-${item2.id}`, "标记页面出现异常的时间点与操作步骤。"];
      case "cloud":
        return ["部署环境", "预演环境", `${item2.version} · 等待验证`, "确认发布范围和回滚条件。"];
      case "db":
        return ["样例数据表", "demo_issues", `${item2.id} · ${item2.version}`, "核对需求编号与版本字段。"];
      default:
        return ["关联需求", item2.title, item2.next, "补充本轮验证结论和待办。"];
    }
  }
  function renderPortals(host, ctx) {
    const { state, ui, icon: icon2, esc: esc2 } = ctx;
    const data = state.portals ??= initialData();
    const view = ui.portals ??= { empty: {}, focus: {} };
    const all = [...entries, ...data.custom];
    const active = data.tabs.find((row) => row.id === data.active);
    const focusKey = active?.id || "empty";
    const panels = view.panels ??= {};
    const panel2 = panels[focusKey] ??= {};
    const tab = active || view.empty;
    const portal = all.find((row) => row.id === tab.portal);
    const businesses = [...new Set(state.items.map((item3) => item3.business))];
    const items = state.items.filter((item3) => !tab.business || tab.business === item3.business);
    const item2 = items.find((row) => row.id === tab.selected) || items[0];
    if (portal && item2) tab.selected = item2.id;
    const recordKey = portal && item2 ? `${portal.id}/${item2.id}` : "";
    const record2 = data.records[recordKey] || recordKey && {
      version: 0,
      title: item2.title,
      stage: item2.stage,
      note: portal.id === "issues" ? item2.summary : ""
    };
    const prior = recordKey && tab.drafts[recordKey];
    if (prior && prior.version !== record2.version && !dirty(prior)) {
      invalidate2(tab);
      delete tab.drafts[recordKey];
      log(tab, `已同步 ${item2.id} 的本地副本`);
    }
    const draft = recordKey && (tab.drafts[recordKey] ??= { ...record2, base: { ...record2 } });
    const conflict = draft && draft.version !== record2.version;
    const picker = (value, label, current2) => `<option value="${esc2(value)}"${current2 === value ? " selected" : ""}>${esc2(label)}</option>`;
    const businessOptions = (current2) => [picker("", "全部业务线", current2), ...businesses.map((b) => picker(b, b, current2))].join("");
    const favorite = (id) => data.favorites.includes(id);
    const address = (row) => row ? row.address : "local://portals";
    const symbol = (row, size = 20) => `<span class="ptl-symbol ptl-${esc2(row?.tone || "jade")}">${icon2(row?.icon || "grid", size)}</span>`;
    const tool2 = (action3, glyph, title, id = "", pressed) => `<button type="button" class="ptl-tool" data-ptl="${action3}" data-id="${esc2(id)}"
    title="${esc2(title)}" aria-label="${esc2(title)}"${pressed == null ? "" : ` aria-pressed="${pressed}"`}>${icon2(glyph, 15)}</button>`;
    const star = (row) => tool2("favorite", "star", `${favorite(row.id) ? "取消收藏" : "收藏"}${row.name}`, row.id, favorite(row.id));
    const button3 = (action3, glyph, title, style = "", disabled = false) => `<button type="button" class="pg-btn ${style}" data-ptl="${action3}"${disabled ? " disabled" : ""}>${glyph ? icon2(glyph, 14) : ""}${title}</button>`;
    const businessSelect = `<select class="pg-input" data-ptl-field="business" aria-label="业务线"${portal?.business ? " disabled" : ""}>${businessOptions(tab.business)}</select>`;
    const search2 = (field, label, value) => `<label class="ptl-search">${icon2("search", 15)}
    <input type="search" data-ptl-field="${field}" class="pg-input" aria-label="${label}" placeholder="${label}" maxlength="100" autocomplete="off" value="${esc2(value || "")}"></label>`;
    function tabs4() {
      return `<div class="ptl-strip">
      <div class="ptl-tabs" aria-label="工作台标签">${data.tabs.map((row) => {
        const site = all.find((p) => p.id === row.portal);
        const name = site?.name || "门户库";
        const unsaved = Object.values(row.drafts).some(dirty);
        return `<div class="ptl-tab${row === active ? " ptl-current" : ""}">
          <button type="button" data-ptl="switch" data-id="${esc2(row.id)}" aria-pressed="${row === active}" title="${esc2(name)}${unsaved ? " · 有未保存草稿" : ""}">
            ${symbol(site, 14)}<span class="ptl-truncate">${esc2(name)}</span>${unsaved ? '<i class="ptl-dot"></i>' : ""}</button>
          ${tool2("close", "close", `关闭${name}标签`, row.id)}</div>`;
      }).join("") || '<span class="ptl-no-tabs">没有打开的标签</span>'}</div>
      ${tool2("new", "plus", "新建标签")}
      <span class="ptl-spacer"></span>${portal ? button3("library", "grid", "门户库", "quiet") : '<span class="ptl-small">' + data.tabs.length + " 个标签</span>"}
    </div>
    <div class="ptl-address">
      ${icon2("shield", 15)}<span class="ptl-truncate" title="${esc2(address(portal))}">${esc2(address(portal))}</span>
      ${portal ? star(portal) : ""}
      <span class="ptl-local">本地演练</span>
    </div>`;
    }
    function editor3() {
      if (!panel2.editor) return "";
      const row = panel2.editor;
      return `<form class="ptl-editor" data-ptl-form="portal" autocomplete="off">
      <div class="ptl-row"><strong>${row.id ? "编辑" : "添加"}门户</strong><span class="ptl-spacer"></span>${tool2("cancel", "close", "取消编辑")}</div>
      <div class="ptl-edit-fields">
        <label>名称<input required maxlength="32" name="name" class="pg-input" placeholder="门户名称" value="${esc2(row.name)}"></label>
        <label>展示地址<input required maxlength="200" name="address" class="pg-input" placeholder="https://demo.example.invalid/" value="${esc2(row.address)}"></label>
        <label>可见范围<select name="business" class="pg-input">${businessOptions(row.business)}</select></label>
      </div>
      <div class="ptl-row"><span class="ptl-small">地址仅在本地显示。请勿填写凭据、参数或敏感信息。</span>
        <span class="ptl-spacer"></span>${row.id ? button3("remove", "trash", "删除门户", "quiet") : ""}
        <button type="submit" class="pg-btn primary" data-ptl-submit="portal">保存门户</button>
      </div><div class="ptl-error" role="alert"></div>
    </form>`;
    }
    function cards2() {
      const visible = all.filter((row) => (!tab.type || tab.type === row.type) && (!tab.favoritesOnly || favorite(row.id)) && (!tab.business || !row.business || row.business === tab.business) && matches([row.name, row.hint, row.type, row.address, row.business || ""], tab.search || ""));
      if (!visible.length) return `<div class="ptl-blank">没有符合条件的门户${button3("reset", "refresh", "清空筛选")}</div>`;
      const groups = tab.grouped === false ? [""] : [...new Set(visible.map((row) => row.type))];
      return groups.map((group) => {
        const rows = visible.filter((row) => !group || row.type === group);
        return `<section class="ptl-group"><h4>${esc2(group || "全部入口")} <span>${rows.length}</span></h4>
        <div class="ptl-grid">${rows.map((row) => `<div class="ptl-entry">
          <button type="button" data-ptl="open" data-id="${esc2(row.id)}" title="${esc2(row.address)}">${symbol(row)}
            <span class="ptl-desc"><strong class="ptl-truncate">${esc2(row.name)}</strong>
            <small class="ptl-truncate">${esc2(row.business || row.hint)}</small></span></button>
          ${row.custom ? tool2("edit", "settings", `编辑${row.name}`, row.id) : ""}${star(row)}
        </div>`).join("")}</div></section>`;
      }).join("");
    }
    function library2() {
      return `<div class="ptl-library">
      <div class="ptl-row ptl-title"><h3>常用站点</h3>${businessSelect}<span class="ptl-spacer"></span>
        ${button3("add", "plus", "添加门户", "primary")}</div>
      ${editor3()}
      <div class="ptl-row ptl-filters">
        ${search2("search", "搜索门户", tab.search)}
        <select class="pg-input" data-ptl-field="type" aria-label="门户类型">
          ${picker("", "全部类型", tab.type)}${[...new Set(all.map((p) => p.type))].map((type) => picker(type, type, tab.type)).join("")}
        </select><span class="ptl-spacer"></span>
        <button type="button" class="pg-btn" data-ptl="favorites" aria-pressed="${!!tab.favoritesOnly}">${icon2("star", 14)}仅看收藏</button>
        <button type="button" class="pg-btn" data-ptl="group" aria-pressed="${tab.grouped !== false}">${icon2("folder", 14)}分组</button>
      </div><div data-ptl-results>${cards2()}</div>
      <div class="ptl-note">${icon2("shield", 14)}所有入口均为合成页面，仅演练本地操作，不连接真实站点或设备。</div>
    </div>`;
    }
    function controls2() {
      const owner = tab.manual ? "你正在操作" : tab.paused ? "Agent 已暂停" : tab.offline ? "Agent 等待恢复" : "Agent 可操作";
      return `<div class="ptl-row ptl-control-row">
      <span class="ptl-owner" data-ptl-owner="${tab.manual ? "human" : "agent"}" role="status">${icon2(tab.manual ? "user" : "bot", 16)}${owner}</span>
      ${tab.manual ? button3("return", "bot", "交还给 Agent", "primary") : button3("takeover", "user", "我来接管", "primary")}
      ${tab.paused ? button3("resume", "play", "继续", "", tab.manual || tab.offline) : button3("pause", "pause", "暂停", "", tab.manual || tab.offline)}
      <span class="ptl-spacer"></span>
      ${button3("offline", "monitor", tab.offline ? "恢复在线" : "模拟离线", "quiet")}
    </div>
    ${tab.offline ? '<div class="ptl-warn">模拟离线中，可编辑本地草稿。恢复在线后再保存或使用 Agent。</div>' : ""}
    ${conflict ? `<div class="ptl-warn ptl-row">另一个标签已保存新版。当前草稿已保留，不能覆盖新版。
      ${button3("reload", "refresh", "放弃草稿并载入新版")}</div>` : ""}`;
    }
    function choices() {
      const title = (row) => data.records[`${portal.id}/${row.id}`]?.title || row.title;
      const rows = items.filter((row) => matches([row.id, title(row), row.owner, row.version], tab.query));
      return rows.map((row) => `<button type="button" data-ptl="select" data-id="${esc2(row.id)}" aria-pressed="${item2 === row}">
      <span class="ptl-issue-id">${esc2(row.id)}</span><span class="ptl-truncate">${esc2(title(row))}</span>
    </button>`).join("") || '<p class="ptl-small">没有匹配的需求</p>';
    }
    function agent2() {
      const unavailable = tab.manual || tab.paused || tab.offline || conflict || !draft;
      const connected = !!draft && !portal.custom && !["google", "bilibili"].includes(portal.id);
      const hint = tab.manual ? "Agent 已让出控制权，交还后可继续。" : tab.paused ? "已暂停，继续后可生成新建议。" : "按当前草稿生成建议，确认后追加到备注。";
      return `<div class="ptl-assist">
      <div class="ptl-row">${icon2("bot", 17)}<strong>Agent 演练</strong></div>
      <p>${tab.proposal ? esc2(tab.proposal.text) : hint}</p>
      <div class="ptl-actions">${tab.proposal ? button3("apply", "check", "追加到备注", "", unavailable) : button3("suggest", "spark", "本地建议", "", unavailable)}
      ${connected && !tab.proposal ? button3(tab.audit ? "receive-audit" : "audit", "agent", tab.audit ? "取回 DSH 回执" : "DSH 核对", "primary", unavailable) : ""}
      ${connected && tab.audit ? button3("audit", "refresh", "重新拟稿", "quiet", unavailable) : ""}</div>
      ${tab.audit ? "<p>请先在 SuperAgent 确认发送，再回到同一标签取回结果。接管、暂停或修改会使旧回执失效。</p>" : ""}
    </div>
    <div class="ptl-history"><strong>操作记录</strong>
      <ol>${tab.history.map((row) => `<li><time>${esc2(row.time)}</time><span>${esc2(row.action)}</span></li>`).join("")}</ol>
    </div>`;
    }
    function status5() {
      return `<span class="ptl-small" data-ptl-save-state>${dirty(draft) ? "草稿未保存" : draft.version ? `本地版本 ${draft.version}` : "合成样例"}</span>
      <span class="ptl-spacer"></span>${button3("save", "check", "保存到本地", "primary", !dirty(draft) || tab.offline || conflict)}`;
    }
    function workForm() {
      if (!draft) return '<div class="ptl-blank">所选业务线没有需求</div>';
      const [label, headline, summary] = snapshot2(portal, item2);
      return `<div class="ptl-form">
      <div class="ptl-row ptl-item">${esc2(item2.id)} · ${esc2(item2.owner)} · ${esc2(item2.version)}
        <span class="ptl-spacer"></span>${button3("issue", "file", "需求详情", "quiet")}</div>
      ${portal.id === "issues" ? `
        <label>需求标题<input class="pg-input" data-ptl-field="title" maxlength="120" autocomplete="off" value="${esc2(draft.title)}"></label>
        <label>当前阶段<select class="pg-input" data-ptl-field="stage">
          ${Object.entries(stages2).map(([id, title]) => picker(id, title, draft.stage)).join("")}</select></label>` : `<div class="ptl-snapshot"><span>${label}</span><strong>${esc2(headline)}</strong><p>${esc2(summary)}</p></div>`}
      <label>${portal.id === "issues" ? "需求备注" : "工作备注"}
        <textarea class="pg-input" data-ptl-field="note" maxlength="1600" rows="6" placeholder="输入时自动接管当前标签"></textarea></label>
      <div class="ptl-row" data-ptl-status>${status5()}</div>
    </div>`;
    }
    function workspace2() {
      return `<div class="ptl-row ptl-site">${symbol(portal)}<h3>${esc2(portal.name)}</h3>${businessSelect}
      <span class="ptl-spacer"></span>${["logs", "devices"].includes(portal.id) ? button3("hilog", "log", "打开 HiLog") : ""}
      ${portal.id === "devices" ? button3("device-view", "phone", "打开设备演练") : ""}
      ${["events", "cases"].includes(portal.id) && item2 ? button3("proof", "checklist", "核对证据") : ""}
      ${portal.id === "bot" ? button3("bots", "bot", "打开 Bot 平台") : ""}
      ${item2 ? button3("conversation", "chat", item2.sessionId ? "回到原会话" : "需求会话") : ""}</div>
      <div data-ptl-controls>${controls2()}</div>
      <div class="ptl-main">
        <div class="ptl-sidebar">${search2("query", "筛选需求", tab.query)}<div data-ptl-choices>${choices()}</div></div>
        ${workForm()}
        <div class="ptl-aside" data-ptl-agent>${agent2()}</div>
      </div>
      <div class="ptl-note">${icon2("shield", 14)}输入时自动接管。保存仅更新此门户的本地副本，演练不调用真实模型或服务。</div>`;
    }
    function confirmation() {
      if (!view.confirm) return "";
      const removing = view.confirm.action === "remove";
      return `<div class="ptl-row ptl-warn" role="alert">
      ${removing ? "删除该门户将同时关闭关联标签并清除本地副本。" : "关闭此标签将清除其中未保存的草稿。"}
      <span class="ptl-spacer"></span>${button3("dismiss", "", "取消")}${button3("confirm", "trash", removing ? "确认删除" : "关闭并清除草稿")}
    </div>`;
    }
    host.innerHTML = `<section class="ptl-desk pg-card" aria-label="本地浏览器工作台">
    ${tabs4()}${confirmation()}${portal ? workspace2() : library2()}
  </section>`;
    const root = host.firstElementChild;
    const find = (selector) => root.querySelector(selector);
    const fieldName = (field) => `[data-ptl-field="${field}"]`;
    if (draft) find(fieldName("note")).value = draft.note;
    const live = () => root.isConnected && root.parentNode === host && state.portals === data && tab === (data.tabs.find((row) => row.id === data.active) || view.empty);
    const redraw = () => {
      ctx.save();
      ctx.render();
    };
    const setActive = (id) => {
      if (!active) {
        delete panels.empty;
        delete view.focus.empty;
      }
      view.confirm = null;
      data.active = id;
    };
    const close = (id) => {
      const index = data.tabs.findIndex((row) => row.id === id);
      if (index === -1) return;
      data.tabs.splice(index, 1);
      delete view.focus[id];
      delete panels[id];
      if (id === data.active) setActive((data.tabs[index] || data.tabs[index - 1])?.id || "");
      if (!data.tabs.length) view.empty = {};
    };
    const remember = (field) => {
      const key2 = field.dataset.ptlField;
      if (key2 && ["query", "search", "note", "title"].includes(key2)) {
        view.focus[focusKey] = { key: key2, start: field.selectionStart, end: field.selectionEnd };
      }
    };
    const restore = view.focus[focusKey];
    const focused = restore && ["query", "search", "note", "title"].includes(restore.key) && find(fieldName(restore.key));
    if (focused && !view.confirm && !panel2.editor) {
      focused.focus({ preventScroll: true });
      focused.setSelectionRange(restore.start, restore.end);
    }
    const strip = find(".ptl-tabs");
    const current = find(".ptl-current");
    if (current && current.offsetLeft + current.offsetWidth > strip.clientWidth) {
      strip.scrollLeft = current.offsetLeft + current.offsetWidth - strip.clientWidth;
    }
    function refreshControls() {
      find("[data-ptl-controls]").innerHTML = controls2();
      find("[data-ptl-agent]").innerHTML = agent2();
      const footer = find("[data-ptl-status]");
      if (footer) footer.innerHTML = status5();
      const tabButton = find('.ptl-current [data-ptl="switch"]');
      if (tabButton) {
        const unsaved = Object.values(tab.drafts).some(dirty);
        tabButton.title = portal.name + (unsaved ? " · 有未保存草稿" : "");
        if (unsaved && !find(".ptl-current .ptl-dot")) tabButton.insertAdjacentHTML("beforeend", '<i class="ptl-dot"></i>');
        if (!unsaved) find(".ptl-current .ptl-dot")?.remove();
      }
    }
    root.onkeyup = root.onmouseup = (event) => {
      if (live()) remember(event.target);
    };
    root.oninput = (event) => {
      if (!live()) return;
      const field = event.target;
      const key2 = field.dataset.ptlField;
      if (field.form?.dataset.ptlForm === "portal" && panel2.editor && ["name", "address", "business"].includes(field.name)) {
        panel2.editor[field.name] = field.value;
        find(".ptl-error").textContent = "";
        return;
      }
      if (!["query", "search", "title", "note"].includes(key2)) return;
      remember(field);
      if (key2 === "search") {
        tab.search = field.value;
        find("[data-ptl-results]").innerHTML = cards2();
      } else {
        takeover(tab, "你输入了内容，自动接管");
        if (key2 === "query") {
          tab.query = field.value;
          find("[data-ptl-choices]").innerHTML = choices();
        } else {
          draft[key2] = field.value;
        }
        refreshControls();
      }
      ctx.save();
    };
    root.onchange = (event) => {
      if (!live()) return;
      const { value, dataset } = event.target;
      switch (dataset.ptlField) {
        case "business":
          if (portal?.business) return;
          tab.business = value;
          if (portal) {
            if (!state.items.some((row) => row.id === tab.selected && (!value || row.business === value))) tab.selected = "";
            invalidate2(tab);
            log(tab, `切换至${value || "全部业务线"}`);
          }
          break;
        case "type":
          tab.type = value;
          break;
        case "stage":
          takeover(tab, "你切换了阶段，自动接管");
          draft.stage = value;
          refreshControls();
          ctx.save();
          return;
        default:
          return;
      }
      delete view.focus[focusKey];
      redraw();
    };
    root.onsubmit = (event) => {
      event.preventDefault();
      if (!live() || !panel2.editor || event.target.dataset.ptlForm !== "portal") return;
      const { elements } = event.target;
      const name = elements.namedItem("name").value.trim();
      const raw = elements.namedItem("address").value.trim();
      const business = elements.namedItem("business").value;
      const error = find(".ptl-error");
      if (!name) {
        error.textContent = "请输入门户名称。";
        return;
      }
      if (!/^https?:\/\/[^/\s]+/i.test(raw) || /[?#@\s\\]/.test(raw) || !URL.canParse(raw)) {
        error.textContent = "请填写 HTTP 或 HTTPS 展示地址，移除凭据、参数和片段。";
        return;
      }
      const previous = data.custom.find((row2) => row2.id === panel2.editor.id);
      if (panel2.editor.id && (!previous || previous.revision !== panel2.editor.revision)) {
        error.textContent = "其他标签已更新此门户。请取消后重新编辑。";
        return;
      }
      const row = previous || { id: `local-${++data.next}`, type: "自定义", icon: "link", custom: true, tone: "blue" };
      Object.assign(row, { name, address: raw, business, hint: raw, revision: (row.revision || 0) + 1 });
      if (!previous) data.custom.push(row);
      for (const page of data.tabs.filter((p) => p.portal === row.id)) {
        invalidate2(page);
        if (business) page.business = business;
        log(page, "门户信息已更新");
      }
      panel2.editor = view.confirm = null;
      Object.assign(tab, { business, search: "", type: "", favoritesOnly: false });
      redraw();
    };
    root.onclick = async (event) => {
      const target = event.target.closest("[data-ptl]");
      if (!live() || !target || target.disabled) return;
      const { ptl: action3, id } = target.dataset;
      const selected = all.find((row) => row.id === id);
      if (action3 === "switch" && active?.id === id) return;
      if (action3 !== "confirm") view.confirm = null;
      switch (action3) {
        case "new":
          setActive(newTab(data).id);
          break;
        case "library":
          setActive(data.tabs.find((row) => !row.portal)?.id || newTab(data, tab.business).id);
          break;
        case "switch":
          setActive(id);
          break;
        case "close": {
          const page = data.tabs.find((row) => row.id === id);
          if (!page) return;
          if (Object.values(page.drafts).some(dirty) || panels[id]?.editor) view.confirm = { action: action3, id };
          else close(id);
          break;
        }
        case "confirm": {
          if (!view.confirm) return;
          const request2 = view.confirm;
          if (request2.action === "remove") {
            for (const page of data.tabs.filter((row) => row.portal === request2.id)) close(page.id);
            data.custom = data.custom.filter((row) => row.id !== request2.id);
            data.favorites = data.favorites.filter((key2) => key2 !== request2.id);
            for (const key2 of Object.keys(data.records)) if (key2.startsWith(request2.id + "/")) delete data.records[key2];
            if (!data.custom.length) {
              for (const page of [...data.tabs, view.empty]) if (page.type === "自定义") page.type = "";
            }
            for (const pane of Object.values(panels)) if (pane.editor?.id === request2.id) pane.editor = null;
          } else close(request2.id);
          view.confirm = null;
          break;
        }
        case "dismiss":
          break;
        case "open": {
          if (!selected) return;
          const page = active || newTab(data, tab.business);
          page.portal = id;
          page.business = selected.business || page.business;
          page.selected = state.items.find((row) => !page.business || page.business === row.business)?.id || "";
          log(page, `打开${selected.name}演练`);
          delete view.focus[focusKey];
          panel2.editor = null;
          setActive(page.id);
          break;
        }
        case "favorites":
          tab.favoritesOnly = !tab.favoritesOnly;
          break;
        case "group":
          tab.grouped = tab.grouped === false;
          break;
        case "favorite":
          data.favorites = favorite(id) ? data.favorites.filter((key2) => key2 !== id) : [...data.favorites, id];
          break;
        case "reset":
          Object.assign(tab, { type: "", business: "", search: "", favoritesOnly: false });
          break;
        case "add":
          panel2.editor = { name: "", address: "", business: tab.business || "" };
          break;
        case "edit":
          if (!selected?.custom) return;
          panel2.editor = { ...selected };
          break;
        case "remove":
          if (!panel2.editor?.id) return;
          if (data.custom.find((row) => row.id === panel2.editor.id)?.revision !== panel2.editor.revision) {
            find(".ptl-error").textContent = "其他标签已更新此门户。请取消后重新编辑。";
            return;
          }
          view.confirm = { action: action3, id: panel2.editor.id };
          break;
        case "cancel":
          panel2.editor = null;
          break;
        case "select":
          if (!items.some((row) => row.id === id) || item2?.id === id) return;
          invalidate2(tab);
          tab.selected = id;
          delete view.focus[focusKey];
          log(tab, `查看 ${id}`);
          break;
        case "takeover":
          takeover(tab, "你主动接管了标签");
          break;
        case "return":
          invalidate2(tab);
          tab.manual = false;
          log(tab, "你已交还给 Agent");
          break;
        case "pause":
        case "resume":
          if (tab.manual || tab.offline) return;
          invalidate2(tab);
          tab.paused = action3 === "pause";
          log(tab, tab.paused ? "暂停 Agent" : "继续 Agent 演练");
          break;
        case "offline":
          invalidate2(tab);
          tab.offline = !tab.offline;
          log(tab, tab.offline ? "模拟离线，保留本地草稿" : "已恢复演练连接");
          break;
        case "audit": {
          if (!item2 || portal.custom || ["google", "bilibili"].includes(portal.id) || tab.manual || tab.paused || tab.offline || conflict) return;
          invalidate2(tab);
          const rev = tab.revision;
          tab.audit = { revision: rev, item: item2.id };
          log(tab, "等待在 DSH 中确认只读核对");
          refreshControls();
          if (!await ctx.save()) return ctx.toast("本地状态未保存，未发起核对");
          if (!live() || !tab.audit || tab.revision !== rev) return;
          return ctx.chat(item2.id, "核对门户 " + item2.id);
        }
        case "receive-audit": {
          if (!tab.audit || tab.manual || tab.paused || tab.offline || conflict) return;
          if (!item2?.sessionId) return ctx.toast("尚未发送核对任务，请先查看会话");
          const revision = tab.revision;
          let rows;
          try {
            rows = (await ctx.getTrace(item2.sessionId)).trace;
          } catch (error) {
            return ctx.toast("未能读取回执，当前草稿未改变");
          }
          if (!live() || !tab.audit || tab.revision !== revision || tab.audit.item !== item2.id) return;
          const receipt2 = matchPortal(rows, item2.sessionId, tab, item2.id);
          if (!receipt2) return ctx.toast("没有匹配本标签和版本的回执，请核对原会话");
          tab.proposal = { key: recordKey, revision, text: `${item2.id} · DSH 已核对当前标签。${snapshot2(portal, item2)[3]}` };
          delete tab.audit;
          log(tab, "已匹配工具回执 #" + receipt2.id + "，待本人追加");
          break;
        }
        case "suggest":
        case "apply": {
          if (!draft || tab.manual || tab.paused || tab.offline || conflict) return;
          if ((data.records[recordKey]?.version || 0) !== draft.version) {
            invalidate2(tab);
            log(tab, "发现新版本，停止演练");
          } else if (action3 === "suggest") {
            const suggestion = snapshot2(portal, item2)[3];
            tab.proposal = { key: recordKey, revision: tab.revision, text: `${item2.id} · ${stages2[draft.stage]}：${suggestion}` };
            log(tab, "Agent 已生成本地建议");
          } else if (tab.proposal?.revision === tab.revision && tab.proposal.key === recordKey) {
            const note = [draft.note, tab.proposal.text].filter(Boolean).join("\n");
            if (note.length > 1600) return ctx.toast("备注过长，请先精简内容。");
            draft.note = note;
            tab.proposal = null;
            tab.revision++;
            log(tab, "Agent 已将建议追加到备注");
          }
          break;
        }
        case "save":
          if (!draft || tab.offline || !dirty(draft)) return;
          if (!draft.title.trim()) {
            find(fieldName("title"))?.focus();
            return ctx.toast("需求标题不能为空。");
          }
          invalidate2(tab);
          if ((data.records[recordKey]?.version || 0) !== draft.version) {
            log(tab, "检测到版本冲突，保留草稿");
            break;
          }
          draft.version++;
          draft.base = { version: draft.version, title: draft.title, stage: draft.stage, note: draft.note };
          data.records[recordKey] = { ...draft.base };
          log(tab, `你保存了 ${item2.id} 的本地副本`);
          break;
        case "reload":
          invalidate2(tab);
          delete tab.drafts[recordKey];
          log(tab, "你已载入最新的本地副本");
          break;
        case "issue":
          return ctx.issue(item2.id);
        case "hilog":
          return ctx.go("hilog");
        case "device-view":
          ui.portalSection = "devices";
          return ctx.render();
        case "proof":
          return item2 && ctx.issue(item2.id, "evidence");
        case "bots":
          return ctx.go("ops", { tab: "bots" });
        case "conversation":
          return item2 && ctx.chat(item2.id);
        default:
          return;
      }
      redraw();
    };
  }
  function matchPortal(events, sid, tab, id) {
    if (!sid || tab.manual || tab.paused || tab.offline || tab.selected !== id || tab.audit?.revision !== tab.revision || tab.audit.item !== id) return;
    const calls = events.filter((r) => r.session === sid && r.tool === "paymentgo_portal" && r.type === "tool/call" && r.correlation);
    const last = calls.sort((a, b) => b.seq - a.seq)[0];
    if (!last) return;
    const matching = events.filter((e) => e.type === "tool/result" && e.session === sid && e.correlation === last.correlation && e.seq > last.seq);
    if (matching.length !== 1) return;
    const result = matching[0];
    if (result.status === "returned" && result.tool === last.tool && result.issueId === id && result.portalId === tab.portal && result.revision === tab.revision && result.tabId === tab.id) return result;
  }

  // ui/monitor.mjs
  var format2 = (t) => new Date(t).toLocaleTimeString("zh-CN", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  var questionList = ["我现在有多少个需求在跑？", "哪些任务已经卡了半个小时？", "哪些问题需要我确认？", "有哪些待处理的审批？"];
  var link = (name, what, val, symbol) => `<button type="button" class="pg-btn quiet" data-pg-action="${name}" data-val="${esc(val || "")}">${symbol ? icon(symbol, 15) : ""}${esc(what)}</button>`;
  function snapshot3(state, live, now = Date.now()) {
    const relay = getRelaySummary(state), mine = state.items.filter((t) => t.health === "attention");
    const waiting = state.items.filter((t) => t.health === "waiting");
    const stalled = [], unmeasured = [];
    for (const x of waiting) {
      const start = Date.parse(x.waitingSince);
      if (!Number.isFinite(start) || start > now) unmeasured.push(x);
      else if (now - start >= 30 * 6e4) stalled.push(x);
    }
    const byId = new Map(live.sessions.map((s) => [s.id, s]));
    const approvals = live.pending.map((p) => ({ ...p, info: byId.get(p.session) }));
    const lastBySession = /* @__PURE__ */ new Map();
    for (const e of live.trace) {
      if (!["turn/end", "agent/error", "tool/result", "turn/start", "approval/asked", "approval/decided"].includes(e.type) || lastBySession.has(e.session)) continue;
      const s = byId.get(e.session);
      if (s) lastBySession.set(e.session, { e, s });
    }
    const running = live.sessions.filter((s) => s.running);
    return { mine, waiting, relay, stalled, unmeasured, running, approvals, recent: [...lastBySession.values()].slice(0, 5) };
  }
  function entry(e) {
    if (e.type === "approval/decided") return e.status === "allowed-once" ? "已允许一次" : e.status === "rejected" ? "已拒绝" : "审批已关闭";
    if (e.type === "approval/asked") return "收到审批请求";
    if (e.type === "agent/error") return "本轮有异常";
    if (e.type === "tool/result") return e.status === "returned" ? "工具有回执" : "工具需核对";
    if (e.type === "turn/start") return "本轮开始";
    return e.status === "completed" ? "本轮结束" : "已停止或中断";
  }
  function updateSignal(host, ctx) {
    const live = ctx.live();
    for (const b of host.querySelectorAll("[data-signal]")) {
      const n = live.pending.length, running = live.sessions.filter((s) => s.running).length;
      b.textContent = !live.connected ? "本机重连中" : n ? n + " 项审批待核对" : running ? running + " 个会话运行中" : "向我汇报";
      b.parentElement.classList.toggle("pg-flag", !!n);
    }
    const area = host.querySelector("[data-pg-report]");
    if (area && !area.contains(document.activeElement)) area.innerHTML = brief(ctx);
  }
  function brief(ctx) {
    const data = ctx.live(), stat = data.overview, snap = snapshot3(ctx.state, data);
    const metrics = [["需求推进中", ctx.state.items.filter((x) => x.health === "active").length], ["待我判断", snap.mine.length], ["等协作", snap.waiting.length], ["会话运行中", snap.running.length]];
    const recent = snap.recent.map(({ s, e }) => `<button type="button" class="pg-feed-row" data-pg-action="openSession" data-val="${esc(s.id)}">
    <span class="pg-code">${format2(e.at)}</span><b>${esc(s.bound || "独立会话")}${s.receiver ? " · 接收方" : ""}　${esc(s.title)}</b>
    <span>${entry(e)}</span>${icon("right", 14)}
 </button>`).join("");
    return `<div class="pg-sub">${data.connected ? "本机 DSH · 更新于 " + format2(data.at || Date.now()) : "连接中断 · 暂时保留上次快照"}　仅向本人展示</div>
  <section class="pg-brief-numbers">${metrics.map(([label, count2]) => `<div><b>${count2}</b><span>${label}</span></div>`).join("")}</section>
  ${snap.approvals.map((x) => `<div class="pg-signal-box">${icon("alert", 15)}<b>${esc(x.info?.bound || "本机会话")}</b><span>${x.info?.running ? "等待审批" : "审批没有对应回执，需核对"} · ${esc(x.tool)}</span>${x.info ? link("openSession", "查看原会话", x.session, "right") : ""}</div>`).join("")}
  <div class="pg-brief-list"><h3>需要关注</h3>
  ${snap.mine.map((x) => `<button type="button" class="pg-feed-row" data-issue="${esc(x.id)}"><span class="pg-code">${esc(x.id)}</span><b>${esc(x.title)}</b><span>${esc(x.next)}</span>${icon("right", 14)}</button>`).join("") || '<p class="pg-sub">没有待决定事项</p>'}
  ${snap.stalled.map((x) => `<button type="button" class="pg-feed-row" data-issue="${esc(x.id)}"><span class="pg-code">${esc(x.id)}</span><b>${esc(x.title)}</b><span>等待已超过半小时</span>${icon("right", 14)}</button>`).join("")}
  ${snap.relay.pending ? `<div class="pg-row">${link("relay", snap.relay.pending + " 条私聊事项需核对", "", "chat")}</div>` : ""}
  ${snap.unmeasured.length ? `<p class="pg-sub">${snap.unmeasured.length} 条等待事项缺少起始时间，无法判断是否超时。</p>` : ""}
  </div>
  <div class="pg-brief-list"><div class="pg-row"><h3>本机执行</h3><span class="pg-grow"></span>${link("runs", "全部轨迹", "", "ops")}</div>
  ${recent || '<p class="pg-sub">还没有已记录的对话。从 SuperAgent 发起一次提问即可查看。</p>'}
  ${stat ? `<div class="pg-brief-foot">保留记录中有 ${stat.turns} 个结束回合、${stat.calls} 次工具调用。审批已允许 ${stat.allowed} 次、拒绝 ${stat.rejected} 次。回合结束不代表验收通过。</div>` : ""}
  </div>
  <div class="pg-brief-list"><h3>问问 SuperAgent</h3><div class="pg-row pg-wrap">${questionList.map((q) => link("askReport", q, q, "agent")).join("")}</div></div>`;
  }
  function services(ctx) {
    const list = ctx.ui.capabilities;
    if (!list) return '<div class="pg-empty">正在读取本机插件</div>';
    if (!list.rows) return `<div class="pg-empty">连接状态暂不可用${link("connections", "重试", "", "refresh")}</div>`;
    const title = { local: "本机已接通", rehearsal: "本地演练", unavailable: "未接入" };
    return `<p class="pg-sub">此设备运行本地评审版。连接能力来自当前 DSH 插件，不使用企业身份或个人浏览器资料。</p><div class="pg-service-list">${list.rows.map((it) => `<div class="pg-service" data-service="${esc(it.id)}"><div class="pg-row"><b>${esc(it.label)}</b><span class="pg-pill">${esc(title[it.mode] || "待核对")}</span><span class="pg-grow"></span><small class="pg-code">${esc(it.provider)}</small></div><p>${esc(it.description)}</p></div>`).join("")}</div><div class="pg-row pg-wrap"><span class="pg-sub">能力接口 v${esc(list.version)} · 仅当前工作台</span><div class="pg-grow"></div>${link("connections", "刷新状态", "", "refresh")}</div>`;
  }
  function reportDialog(ctx) {
    const specs = ctx.ui.layer === "connections";
    return `<div class="pg-shade" data-pg-action="dismiss"></div><section class="pg-modal pg-brief" role="dialog" aria-label="${specs ? "插件连接" : "专属汇报"}">
   <header class="pg-row">${icon(specs ? "shield" : "agent", 21)}<h2>${specs ? "插件连接" : "专属汇报"}</h2><span class="pg-grow"></span>
   <button type="button" class="pg-btn quiet pg-ico" data-pg-action="dismiss" aria-label="关闭">${icon("close")}</button></header>
   ${specs ? services(ctx) : "<div data-pg-report>" + brief(ctx) + "</div>"}
 </section>`;
  }

  // modules/devices.mjs
  var devices = {
    tablet: { title: "平板", icon: "monitor", size: "2560 × 1600" },
    phone: { title: "手机", icon: "phone", size: "1080 × 2400" }
  };
  var modes = { duplicate: "重报与漏报", order: "顺序颠倒", window: "缺采集窗口", match: "逐项匹配" };
  var tabs3 = { replay: "打点回放", tree: "控件树", history: "执行记录" };
  var outcomes2 = { ALERT: "序列告警", MATCH: "样例匹配", UNVERIFIED: "无法核验" };
  var historyLimit = 24;
  var controls = {
    game: ["PG-251", 2, "首发卡片", "GameCard", "game.featured"],
    reserve: ["PG-251", 5, "立即预约", "Button", "game.reserve"],
    service: ["PG-252", 1, "通勤助手", "ServiceCard", "transit.entry"],
    retry: ["PG-252", 5, "失败重试", "Button", "transit.retry"],
    "slot-a": ["PG-253", 2, "资讯卡位 A", "NewsCard", "news.slotA"],
    "slot-b": ["PG-253", 3, "资讯卡位 B", "NewsCard", "news.slotB"]
  };
  var plans = {
    "PG-251": {
      title: "游戏推荐",
      mode: "match",
      step: 2,
      note: "从首发卡片预约游戏，返回后核对卡片状态。",
      steps: [
        ["进入推荐页", "home", "game"],
        ["首发卡曝光", "show_card", "game"],
        ["点击首发卡", "tap_card", "game"],
        ["进入详情页", "detail", "game"],
        ["点击预约", "reserve", "reserve"],
        ["预约成功", "booked", "reserve"],
        ["返回推荐页", "back", "game"],
        ["卡片已预约", "reserved", "reserve"]
      ]
    },
    "PG-252": {
      title: "元服务",
      mode: "order",
      step: 5,
      note: "首次请求超时，点击重试后核对兜底页和原任务。",
      steps: [
        ["打开元服务", "open", "service"],
        ["发起请求", "request", "service"],
        ["请求超时", "timeout", "service"],
        ["显示兜底页", "fallback", "retry"],
        ["点击重试", "retry", "retry"],
        ["重试成功", "success", "retry"],
        ["收起兜底页", "close", "retry"],
        ["恢复原任务", "resume", "service"]
      ]
    },
    "PG-253": {
      title: "内容分发",
      mode: "duplicate",
      step: 3,
      note: "同一内容分放 A、B 两个卡位。按卡位和可见区间分别计数。",
      steps: [
        ["进入推荐页", "home", "slot-a"],
        ["曝光 A · 区间 1", "show_A1", "slot-a"],
        ["曝光 B · 区间 1", "show_B1", "slot-b"],
        ["点击卡片 A", "tap_A", "slot-a"],
        ["进入详情页", "detail", "slot-a"],
        ["返回推荐页", "back", "slot-a"],
        ["曝光 A · 区间 2", "show_A2", "slot-a"],
        ["退出推荐页", "exit", "slot-a"]
      ]
    }
  };
  var reports = {
    "PG-251": {
      duplicate: "home show_card show_card detail reserve booked back reserved",
      order: "home show_card tap_card detail reserve booked reserved back",
      match: "home show_card tap_card detail reserve booked back reserved"
    },
    "PG-252": {
      duplicate: "open request request fallback retry success close resume",
      order: "open request timeout fallback retry success resume close",
      match: "open request timeout fallback retry success close resume"
    },
    "PG-253": {
      duplicate: "home show_A1 show_A1 tap_A detail back show_A2 exit",
      order: "home show_A1 show_B1 tap_A detail back exit show_A2",
      match: "home show_A1 show_B1 tap_A detail back show_A2 exit"
    }
  };
  function predictDeviceSteps(issueId) {
    if (!Object.hasOwn(plans, issueId)) throw new RangeError("此需求没有离线设备样例");
    return plans[issueId].steps.map(([action3, event, control2]) => ({ action: action3, event, control: control2 }));
  }
  function compareDeviceEvents(expected, capture) {
    if (!expected.length || !capture || capture.complete !== true || capture.ordered !== true || !Array.isArray(capture.events) || !capture.events.every((id) => typeof id === "string" && id.length)) {
      return { code: "UNVERIFIED", first: null };
    }
    const actual = capture.events;
    const differences = /* @__PURE__ */ new Map();
    for (const id of expected) differences.set(id, (differences.get(id) ?? 0) + 1);
    for (const id of actual) differences.set(id, (differences.get(id) ?? 0) - 1);
    const missing = [], duplicate = [], extra = [];
    for (const [id, count2] of differences) {
      const dest = count2 > 0 ? missing : expected.includes(id) ? duplicate : extra;
      for (let n = 0; n < Math.abs(count2); n++) dest.push(id);
    }
    const mismatch = expected.findIndex((event, index) => event !== actual[index]);
    const first = mismatch !== -1 ? mismatch + 1 : actual.length === expected.length ? null : expected.length + 1;
    return { code: first === null ? "MATCH" : "ALERT", first, missing, duplicate, extra };
  }
  function verdict(run) {
    return compareDeviceEvents(run.steps.map((step) => step.event), run.capture);
  }
  function recordDeviceReplay(data, { issueId, device: device2, mode }, at) {
    if (!Object.hasOwn(devices, device2) || !Object.hasOwn(modes, mode)) throw new RangeError("未知的合成设备或场景");
    const steps = predictDeviceSteps(issueId);
    const capture = mode === "window" ? null : {
      ordered: true,
      complete: true,
      events: reports[issueId][mode].split(" ")
    };
    const serial = (data?.serial ?? 0) + 1;
    const run = { id: "SIM-" + String(serial).padStart(4, "0"), synthetic: true, at, device: device2, issueId, mode, steps, capture };
    return { serial, runs: [run, ...data?.runs ?? []].slice(0, historyLimit) };
  }
  function artwork(scene) {
    const game = scene === "game";
    return `<svg class="pgd-art" viewBox="0 0 180 94" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="180" height="94" fill="${game ? "#244b75" : "#efcfa9"}"/>
    <circle cx="${game ? 127 : 108}" cy="34" r="${game ? 21 : 14}" fill="${game ? "#fbe0aa" : "#ed8359"}"/>
    ${game ? `<g stroke="#d0e7ee" fill="none"><ellipse cx="127" cy="34" rx="37" ry="6" transform="rotate(-24 127 34)"/>
      <path d="M80 9v9m-4.5-4.5h9M86 35v6m-3-3h6M159 8v6m-3-3h6"/></g>
      <path fill="#477ba0" d="M0 49 26 24 64 56 86 45 129 72 180 30V94H0Z"/>
      <path fill="#76aeab" d="M0 71 50 57 95 76 122 59 180 48V94H0Z"/>
      <path fill="#163453" d="M0 45 32 66 60 68 93 86 156 70 180 61V94H0Z"/> ` : `<path fill="#457c89" d="M0 53Q46 48 83 54T180 50V94H0Z"/>
      <path fill="#234157" d="M0 76 37 66 68 58 102 73 128 86 180 80V94H0Z"/>
      <g transform="translate(8 0)"><path fill="#fff1df" d="M55 62 62 25H73L79 62Z"/><path fill="#b44940" d="M56 24 67 14 80 24ZM58 43 76 37 77 46 57 52Z"/></g>
      <path stroke="#c8dfde" stroke-width="2" d="M121 65h33m-16 6h28"/> `}
  </svg>`;
  }
  function screen(view) {
    const { icon: icon2, device: device2, selected } = view;
    const deviceInfo = devices[device2];
    const hit = (id, body) => `<button type="button" data-dev-hit="${id}" aria-pressed="${selected.control === id}"
    aria-label="定位控件 · ${controls[id][2]}" title="查看控件 · ${controls[id][2]}">${body}</button>`;
    return `<section class="pgd-canvas" aria-label="负一屏合成画面">
    <div class="pgd-between pgd-hint"><span>${icon2("layers", 14)} 合成画面</span><span>${deviceInfo.title}样例　${deviceInfo.size}</span></div>
    <div class="pgd-stage">
      <div class="pgd-frame" data-dev-screen="${device2}">
        <div class="pgd-glass">
          <div class="pgd-mast"><strong>负一屏</strong><span>今日推荐</span></div>
          <div class="pgd-feed">
            <div class="pgd-game">
              ${hit("game", artwork("game") + "<span>新游首发</span><b>逐星山谷</b>")}
              ${hit("reserve", "立即预约")}
            </div>
            <div class="pgd-transit">
              ${hit("service", icon2("pin", 17) + "<b>通勤助手</b><small>元服务暂不可用</small>")}
              ${hit("retry", "重试")}
            </div>
            ${["a", "b"].map((letter) => hit("slot-" + letter, `${artwork("news")}<span>资讯 · ${letter.toUpperCase()} 位</span><b>海边的灯塔</b>`)).join("")}
          </div>
          <i class="pgd-gesture" aria-hidden="true"></i>
        </div>
      </div>
    </div>
    <div class="pgd-between pgd-current">
      <span>${icon2("focus", 15)} ${controls[selected.control][2]}</span>
      <code data-dev-locator>${controls[selected.control][4]}</code>
    </div>
  </section>`;
  }
  function chooseLabel(id, items) {
    return items.find((item2) => item2.id === id)?.title || plans[id].title;
  }
  function toolbar(view) {
    const { icon: icon2, device: device2, issueId, esc: esc2, items } = view;
    return `<header class="pgd-bar">
    <div class="pg-seg" role="group" aria-label="合成设备类型">
      ${Object.entries(devices).map(([key2, option]) => `<button type="button" data-dev-device="${key2}" aria-pressed="${device2 === key2}">
        ${icon2(option.icon, 15)}${option.title}</button>`).join("")}
    </div>
    <select class="pg-input" data-dev-issue aria-label="回放需求">
      ${Object.keys(plans).map((id) => `<option value="${id}" ${id === issueId ? "selected" : ""}>${id}　${esc2(chooseLabel(id, items))}</option>`).join("")}
    </select>
    <span class="pg-grow"></span>
    <button type="button" class="pg-btn" data-dev-action="evidence">${icon2("checklist", 15)}需求验收</button>
    <button type="button" class="pg-btn" data-dev-action="hilog" title="打开独立日志工作台，不导入合成记录">${icon2("log", 15)}HiLog 工作台</button>
  </header>`;
  }
  function verdictLabel(code2, icon2) {
    const shape = code2 === "ALERT" ? "alert" : code2 === "MATCH" ? "check" : "clock";
    return `<strong class="pgd-verdict" data-dev-verdict="${code2}">${icon2(shape, 15)}${outcomes2[code2]}</strong>`;
  }
  function finding(view) {
    const { run, issueId, icon: icon2, esc: esc2, steps } = view;
    if (!run) return `<div class="pgd-note" data-dev-verdict="READY"><b>预期 ${steps.length} 条</b>　${plans[issueId].note}</div>`;
    const result = verdict(run);
    const lead = `${verdictLabel(result.code, icon2)}<span>预期 ${steps.length}　实报 ${run.capture?.events.length ?? "未知"}</span>`;
    let text;
    if (result.code === "MATCH") text = "事件与顺序均匹配。真机表现和实际入库情况仍待核对。";
    else if (result.code === "UNVERIFIED") text = "缺少采集窗口，无法判断是否漏报或错序。";
    else {
      const parts = [["重报", result.duplicate], ["漏报", result.missing], ["额外", result.extra]].filter(([, ids2]) => ids2.length).map(([label, ids2]) => label + " " + ids2.join("、"));
      text = "第 " + result.first + " 条出现差异，" + (parts.length ? parts.join("，") : "事件顺序颠倒") + "。";
    }
    return `<div class="pgd-note" role="status"><div class="pgd-between">${lead}<code>${esc2(run.id)}</code></div>${esc2(text)}</div>`;
  }
  function replay(view) {
    const { run, steps, mode, step, icon: icon2, esc: esc2 } = view;
    const actual = run?.capture?.events;
    return `<section>
    <div class="pgd-play">
      <select class="pg-input" data-dev-mode aria-label="合成实报场景">
        ${Object.entries(modes).map(([key2, name]) => `<option value="${key2}" ${key2 === mode ? "selected" : ""}>${name}</option>`).join("")}
      </select>
      <button type="button" class="pg-btn primary" data-dev-action="replay">${icon2("play", 14)}回放样例</button>
    </div>
    ${finding(view)}
    <div class="pgd-events" aria-label="操作预期与独立合成实报">
      <div class="pgd-line pgd-legend"><span>序</span><span>操作</span><span>预期事件</span><span>合成实报</span></div>
      ${steps.map((row, i) => {
      const difference = actual && actual[i] !== row.event;
      return `<button type="button" class="pgd-line" data-dev-step="${i + 1}" aria-pressed="${step === i + 1}"
          ${difference ? "data-dev-mismatch" : ""} title="定位画面中的${controls[row.control][2]}">
          <span>${i + 1}</span><span>${esc2(row.action)}</span><code>${esc2(row.event)}</code>
          <code>${difference ? icon2("alert", 12) : ""}${actual ? esc2(actual[i]) : run ? "未知" : "—"}</code>
        </button>`;
    }).join("")}
    </div>
  </section>`;
  }
  function tree(view) {
    const { icon: icon2, selected, esc: esc2, step } = view;
    const [, , name, type, selector] = controls[selected.control];
    return `<section class="pgd-tree">
    <div class="pgd-branch">${icon2("branch", 15)}<b>负一屏</b><small>合成控件树</small></div>
    ${Object.entries(plans).map(([id, plan]) => `
      <div class="pgd-group"><div>${plan.title}<small>${id}</small></div>
      ${Object.entries(controls).filter(([, control2]) => control2[0] === id).map(([key2, control2]) => `
        <button type="button" data-dev-node="${key2}" aria-pressed="${key2 === selected.control}">
          <span>${control2[2]}</span><code>${control2[4]}</code>
        </button>`).join("")}</div>`).join("")}
    <div class="pgd-detail">
      <div class="pgd-between"><b>${name}</b><code>${type} · ${selector}</code></div>
      <button type="button" class="pg-btn quiet" data-dev-action="locate">查看第 ${step} 步的预期事件 ${esc2(selected.event)}${icon2("right", 13)}</button>
    </div>
  </section>`;
  }
  function history2(view) {
    const { runs, run, icon: icon2, esc: esc2 } = view;
    if (!runs.length) return `<div class="pgd-empty">
    ${icon2("clock", 26)}<b>还没有本地回放记录</b>
    <p>回放样例后，可在这里重新查看当时的设备、预期和实报。</p>
    <button type="button" class="pg-btn" data-dev-action="locate">查看打点预期</button>
  </div>`;
    return `<section class="pgd-history"><p>仅保留最近 ${historyLimit} 次合成回放。选中记录可查看当次比对。</p>
    <div class="pgd-runs">${runs.map((row) => {
      const date = new Date(row.at);
      return `<button type="button" data-dev-run="${esc2(row.id)}" aria-pressed="${run?.id === row.id}">
        <div class="pgd-between"><b>${esc2(row.issueId)}　${devices[row.device].title} · ${modes[row.mode]}</b>
          ${verdictLabel(verdict(row).code, icon2)}</div>
        <div class="pgd-between"><code>${esc2(row.id)}</code><time datetime="${esc2(row.at)}">${esc2(date.toLocaleString("zh-CN", { hour12: false }))}</time></div>
      </button>`;
    }).join("")}</div>
  </section>`;
  }
  function validHistory(data) {
    if (!data) return true;
    return Number.isSafeInteger(data.serial) && data.serial >= 0 && Array.isArray(data.runs) && data.runs.length <= historyLimit && data.runs.every((row) => row?.synthetic === true && typeof row.id === "string" && /^SIM-\d+$/.test(row.id) && Number.isFinite(Date.parse(row.at)) && Object.hasOwn(devices, row.device) && Object.hasOwn(plans, row.issueId) && Object.hasOwn(modes, row.mode) && Array.isArray(row.steps) && row.steps.length && row.steps.every((step) => typeof step?.action === "string" && typeof step.event === "string" && Object.hasOwn(controls, step.control) && controls[step.control][0] === row.issueId) && (row.mode === "window" ? row.capture === null : row.capture?.ordered === true && row.capture.complete === true && Array.isArray(row.capture.events) && row.capture.events.length === row.steps.length && row.capture.events.every((event) => typeof event === "string" && event)));
  }
  function inspect2(ctx, ui) {
    const { items, devices: saved } = ctx.state;
    const device2 = Object.hasOwn(devices, ui.device) ? ui.device : "tablet";
    const issueId = Object.hasOwn(plans, ui.issueId) ? ui.issueId : "PG-253";
    const mode = Object.hasOwn(modes, ui.mode) ? ui.mode : plans[issueId].mode;
    const panel2 = Object.hasOwn(tabs3, ui.panel) ? ui.panel : "replay";
    const runs = saved?.runs ?? [];
    const run = runs.find((row) => row.id === ui.runId && row.device === device2 && row.issueId === issueId && row.mode === mode);
    const steps = run?.steps ?? predictDeviceSteps(issueId);
    const step = Number.isInteger(ui.step) && steps[ui.step - 1] ? ui.step : plans[issueId].step;
    return { device: device2, issueId, mode, panel: panel2, run, runs, steps, step, selected: steps[step - 1], items, esc: ctx.esc, icon: ctx.icon };
  }
  function renderDevices(host, ctx) {
    const ui = ctx.ui.devices ??= {};
    if (!validHistory(ctx.state.devices)) {
      host.innerHTML = '<p class="pgd-warning" role="alert">本地合成记录格式异常，已暂停回放并保留原始记录。请重新载入工作台。</p>';
      return;
    }
    const view = inspect2(ctx, ui);
    const { issueId, mode, device: device2, panel: panel2, runs, steps, icon: icon2 } = view;
    host.innerHTML = `<div class="pgd-root" role="region" aria-label="鸿蒙设备与自动化">
    ${toolbar(view)}
    <div class="pgd-split">
      ${screen(view)}
      <section class="pgd-inspector" aria-label="合成设备调试">
        <nav class="pgd-tabs" aria-label="设备调试视图">${Object.entries(tabs3).map(
      ([key2, label]) => `<button type="button" data-dev-tab="${key2}" aria-pressed="${panel2 === key2}">${label}${key2 === "history" && runs.length ? " (" + runs.length + ")" : ""}</button>`
    ).join("")}</nav>
        ${panel2 === "tree" ? tree(view) : panel2 === "history" ? history2(view) : replay(view)}
      </section>
    </div>
    <div class="pgd-footer">${icon2("shield", 15)}<span>离线演练。HDC、Hypium 和投屏均未接入。回放只比对合成事件，不操作真机或写入验收结果。</span></div>
  </div>`;
    const root = host.firstElementChild;
    const active = () => root === host.firstElementChild && ctx.ui.devices === ui;
    function show2(next, focus) {
      Object.assign(ui, next);
      renderDevices(host, ctx);
      host.querySelector(focus)?.focus({ preventScroll: true });
    }
    function switchIssue(id, focus, extras = {}) {
      if (!Object.hasOwn(plans, id)) return;
      const selection2 = issueId === id ? {} : { issueId: id, mode: plans[id].mode, step: plans[id].step, runId: null };
      show2({ ...selection2, ...extras }, focus);
    }
    function restore(run) {
      const step = verdict(run).first ?? plans[run.issueId].step;
      show2(
        { device: run.device, issueId: run.issueId, mode: run.mode, runId: run.id, step, panel: "replay" },
        `[data-dev-step="${step}"]`
      );
    }
    root.onchange = (event) => {
      if (!active()) return;
      const { target } = event;
      if (target.hasAttribute("data-dev-issue")) {
        return switchIssue(target.value, "[data-dev-issue]", { panel: "replay" });
      }
      if (target.hasAttribute("data-dev-mode") && Object.hasOwn(modes, target.value)) {
        show2({ mode: target.value, runId: null }, "[data-dev-mode]");
      }
    };
    root.onclick = (event) => {
      const button3 = event.target.closest("button");
      if (!active() || !button3 || !root.contains(button3)) return;
      const { devDevice, devTab, devStep, devHit, devNode, devRun, devAction } = button3.dataset;
      if (Object.hasOwn(devices, devDevice)) {
        if (devDevice === device2) return;
        return show2({ device: devDevice, runId: null, panel: panel2 === "history" ? "replay" : panel2 }, `[data-dev-device="${devDevice}"]`);
      }
      if (Object.hasOwn(tabs3, devTab)) return show2({ panel: devTab }, `[data-dev-tab="${devTab}"]`);
      if (devStep && steps[Number(devStep) - 1]) return show2({ step: Number(devStep) }, `[data-dev-step="${Number(devStep)}"]`);
      const node = devHit || devNode;
      if (Object.hasOwn(controls, node)) {
        const [id, step] = controls[node];
        return switchIssue(id, `[data-dev-${devHit ? "hit" : "node"}="${node}"]`, { step, panel: "tree" });
      }
      if (devRun) {
        const row = runs.find((entry2) => entry2.id === devRun);
        if (row) restore(row);
        return;
      }
      switch (devAction) {
        case "locate":
          return show2({ panel: "replay" }, `[data-dev-step="${view.step}"]`);
        case "evidence":
          return ctx.issue(issueId, "evidence", mode);
        case "hilog":
          return ctx.go("hilog");
        case "replay": {
          const updated = recordDeviceReplay(ctx.state.devices, view, (/* @__PURE__ */ new Date()).toISOString());
          ctx.state.devices = updated;
          ctx.save();
          return restore(updated.runs[0]);
        }
      }
    };
  }

  // modules/designer.mjs
  var presets = {
    "PG-251": {
      template: "game",
      name: "游戏推荐",
      badge: "12 月 28 日 10:00 首发",
      title: "逐星山谷",
      subtitle: "穿越星环，开启首发之旅",
      button: "预约首发",
      layout: "cover",
      palette: "indigo",
      motion: "rise",
      example: "标题改成「星海奇旅」",
      states: [
        { name: "预告", next: 1 },
        { name: "已预约", button: "取消预约", subtitle: "开服时将提醒你", next: 0 },
        { name: "已开服", badge: "新游首发", button: "进入游戏", subtitle: "首发已开放，准备出发", next: 3 },
        { name: "已到达", badge: "新游首发", button: "返回卡片", subtitle: "已模拟进入游戏", next: 2 }
      ]
    },
    "PG-252": {
      template: "service",
      name: "元服务",
      badge: "免安装直达",
      title: "滨河骑行",
      subtitle: "沿江公园站，步行约三分钟",
      button: "查看站点",
      layout: "split",
      palette: "pine",
      motion: "zoom",
      example: "按钮改成「打开骑行」",
      states: [
        { name: "待打开", next: 1 },
        { name: "已到达", button: "返回入口", subtitle: "已模拟到达站点详情", next: 0 },
        { name: "加载失败", button: "重新尝试", subtitle: "连接中断，可以重新尝试", next: 1 }
      ]
    },
    "PG-253": {
      template: "article",
      name: "内容分发",
      badge: "自然志",
      title: "白鹭回到芦苇湾",
      subtitle: "一份湿地观鸟手记，约五分钟",
      button: "开始阅读",
      layout: "cover",
      palette: "clay",
      motion: "fade",
      example: "副标题改成「听见河岸的春天」",
      states: [
        { name: "未读", next: 1 },
        { name: "阅读中", button: "读完返回", subtitle: "晨雾散去，第一只白鹭落在岸边", next: 2 },
        { name: "已读", button: "再次阅读", subtitle: "已读完本篇手记", next: 1 }
      ]
    }
  };
  var labels4 = {
    layout: { cover: "大图", split: "左右图文", compact: "紧凑" },
    palette: { indigo: "靛蓝", pine: "松绿", clay: "陶红" },
    motion: { rise: "上浮", fade: "渐显", zoom: "缩放", none: "无动效" },
    radius: { 12: "12 px", 20: "20 px", 28: "28 px" },
    duration: { 200: "200 ms", 400: "400 ms", 650: "650 ms" }
  };
  var fieldNames = {
    title: "标题",
    subtitle: "副标题",
    button: "按钮",
    layout: "布局",
    palette: "配色",
    motion: "动效",
    radius: "圆角",
    duration: "时长"
  };
  var maxText = { title: 16, subtitle: 30, button: 8 };
  var fields4 = Object.keys(fieldNames);
  var required = ["schema", "template", ...fields4];
  var ids = Object.keys(presets);
  var maxJson = 4096;
  function presetFor(id) {
    if (!Object.hasOwn(presets, id)) throw new Error("请选择支持卡片设计的需求。");
    return presets[id];
  }
  function initialCard(id) {
    const { template, title, subtitle: subtitle2, button: button3, layout, palette, motion } = presetFor(id);
    return { schema: 1, template, title, subtitle: subtitle2, button: button3, layout, palette, motion, radius: 20, duration: 400 };
  }
  function plainText(key2, value) {
    const name = fieldNames[key2];
    if (typeof value !== "string" || !value.trim() || value.length > maxText[key2]) {
      throw new Error(`${name}需要 1 到 ${maxText[key2]} 个字符。`);
    }
    const text = value.trim();
    if (/[^\p{Script=Han}a-zA-Z0-9 ，。！？、·「」《》—-]/u.test(value) || /(?:script|on(?:load|error|click|focus|input)|eval|fetch|websocket|xmlhttprequest|https?|www|。(?=[a-z0-9]))/i.test(text.replaceAll(" ", ""))) {
      throw new Error(`${name}只允许中英文、数字和常用中文标点，不能包含代码或地址。`);
    }
    return text;
  }
  function validateCard(id, card2) {
    const preset = presetFor(id);
    if (!card2 || typeof card2 !== "object" || Array.isArray(card2) || Object.keys(card2).length !== required.length || !required.every((key2) => Object.hasOwn(card2, key2))) {
      throw new Error("字段必须与模板一致，不支持新增、缺失或嵌套字段。");
    }
    if (card2.schema !== 1 || card2.template !== preset.template) {
      throw new Error(`此需求只能使用 schema 1 的 ${preset.template} 模板。`);
    }
    const clean2 = { schema: 1, template: preset.template };
    for (const key2 of fields4) {
      const value = card2[key2];
      if (Object.hasOwn(maxText, key2)) {
        clean2[key2] = plainText(key2, value);
        continue;
      }
      const numeric = key2 === "radius" || key2 === "duration";
      if (typeof value !== (numeric ? "number" : "string") || !Object.hasOwn(labels4[key2], value)) {
        throw new Error(`${fieldNames[key2]}只支持 ${Object.keys(labels4[key2]).join("、")}${numeric ? "，请使用数字" : ""}。`);
      }
      clean2[key2] = value;
    }
    return clean2;
  }
  function parseCardDsl(id, source) {
    if (typeof source !== "string" || source.length > maxJson) throw new Error("请提供 4096 字符以内的 JSON。");
    let data;
    try {
      data = JSON.parse(source);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new Error("JSON 格式有误，请检查引号、逗号和括号。");
    }
    const card2 = validateCard(id, data);
    const keyCount = [...source.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?/g)].filter((match2) => match2[0].endsWith(":")).length;
    if (keyCount !== required.length) throw new Error("字段名不能重复。");
    return card2;
  }
  function editCard(id, input2, command) {
    const current = validateCard(id, input2);
    const edit = /^(?:请)?(?:帮我)?(?:把|将)?\s*(副标题|标题|按钮|描述|文案|布局|配色|动效|圆角|时长)\s*(?:文字|文案)?\s*(?:改成|改为|设为|换成|切换为|切换到|[：:])\s*(.+)$/.exec(command.trim());
    if (!edit) throw new Error("请按“标题改成…”或“动效改成渐显”的格式输入一条指令。");
    const key2 = ["描述", "文案"].includes(edit[1]) ? "subtitle" : fields4.find((field) => fieldNames[field] === edit[1]);
    let value = (/^[「“"](.+)[」”"][。！]?$/.exec(edit[2])?.[1] ?? edit[2]).trim();
    if (Object.hasOwn(labels4, key2)) {
      const options2 = labels4[key2];
      const unit = key2 === "radius" ? /\s*(?:px|像素)$/i : /\s*(?:ms|毫秒)$/i;
      const choice = Object.keys(options2).find((entry2) => [entry2, options2[entry2]].includes(value));
      if (key2 === "radius" || key2 === "duration") {
        const digits = choice ?? value.replace(unit, "");
        value = /^\d+$/.test(digits) ? Number(digits) : NaN;
      } else value = choice ?? value;
    }
    return validateCard(id, { ...current, [key2]: value });
  }
  function appendCardVersion(id, versions2, input2) {
    const dsl = validateCard(id, input2);
    const previous = versions2.at(-1);
    if (previous && JSON.stringify(validateCard(id, previous.dsl)) === JSON.stringify(dsl)) return versions2;
    return [...versions2, { version: (previous?.version ?? 0) + 1, dsl }];
  }
  function cardFrame(id, input2, index) {
    const card2 = validateCard(id, input2);
    const states = presetFor(id).states;
    if (!Number.isInteger(index) || index < 0 || index >= states.length) throw new Error("卡片状态不受支持。");
    const state = states[index];
    return { ...card2, badge: state.badge ?? presets[id].badge, button: state.button ?? card2.button, subtitle: state.subtitle ?? card2.subtitle, next: state.next, name: state.name };
  }
  var illustrations = {
    game: `<path fill="var(--dc-deep)" d="M0 0h360v180H0z"/>
    <path fill="var(--dc-base)" opacity=".42" d="M0 0h360v16Q195 13 0 153z"/>
    <g fill="none" stroke="var(--dc-lite)" stroke-width=".6" opacity=".44">
      <path d="M-20 151Q103 10 398 12M-20 160Q81 41 320-2M22 195Q202 58 375 67"/>
      <ellipse cx="184" cy="87" rx="171" ry="41" transform="rotate(-20 184 87)"/>
    </g>
    <g fill="#fff5d5">
      ${Array.from({ length: 50 }, (_, i) => `<circle cx="${(31 + i * 67) % 359}" cy="${(12 + i * 43 + i * i * 3) % 173}" r="${i % 8 === 0 ? 1.8 : 0.85}" opacity="${i % 4 === 0 ? 0.6 : 1}"/>`).join("")}
      <path d="M97 22l2 8 8 2-8 2-2 8-2-8-8-2 8-2zm173 94 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM41 69l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>
    </g>
    <g transform="rotate(-20 180 90)">
      <ellipse cx="180" cy="90" rx="106" ry="19" fill="none" stroke="#ffb885" stroke-width="7"/>
      <circle cx="180" cy="90" r="59" fill="var(--dc-lite)"/>
      <path fill="var(--dc-base)" d="M138 49c11 8 42 16 89 5a59 59 0 0 1-103 54c-8-23-1-45 14-59Z"/>
      <path fill="var(--dc-deep)" opacity=".55" d="M130 75c17-9 36 4 60 3 29-1 29-14 43-14a59 59 0 0 1-101 60c65 9 50-14 21-16-17-1-23-15 9-16s57-4 62-13c-17 8-57 6-94-4Z"/>
      <path fill="var(--dc-lite)" opacity=".72" d="M127 64c39 22 76-4 105-1-45-12-61 12-104-1zM148 118c15-5 58 2 82-11-9 11-63 13-82 11Z"/>
      <path d="M74 90c0 25 212 25 212 0" fill="none" stroke="#ffb885" stroke-width="7"/>
      <path d="M71 89c0 32 218 32 218 0" fill="none" stroke="#ffefd3" stroke-width="1.3"/>
      <circle cx="85" cy="99" r="6" fill="#fff6d6"/>
    </g>
    <circle cx="293" cy="41" r="11" fill="#ffba8c"/><path d="M288 31a11 11 0 0 1 9 20c4-9-1-17-9-20" fill="#e78663"/>
    <path d="M270 102l31-16-22 18-3 8-3-7-8-2z" fill="#fff4db"/>`,
    service: `<path fill="var(--dc-lite)" d="M0 0h360v180H0z"/>
    <path d="M0 2h67l23 49-38 7 7 31-59 9zm140-2h91l-16 42-43 8-3 20-49 12zm127 28 77-4 16 42-55 7zM14 133l53-15 29 62H32zm256-15 71-14 19 66-46 10z" fill="var(--dc-base)" opacity=".21"/>
    <path d="M-8 148Q48 107 89 130t99 9c55-14 64-146 183-110" fill="none" stroke="#91cddc" stroke-width="27"/>
    <g stroke="#fffcf2" fill="none" stroke-linejoin="round">
      <path d="M20-8l46 120 23 82M-5 56l171-31 70 24 139-17M83-8l21 59 34 150M208-5 173 84l-3 108M242-8l-16 73 42 130M282-5l43 130 29 61M-4 170l113-36 121-9 145-47" stroke-width="5"/>
      <path d="M-7 108l74-16 73-20 98 13 142-26M136-6l16 51 6 53 61 7 17 79" stroke-width="9"/>
    </g>
    <path d="M55 126l28-9 20-36 44-12 39 8 29 54 59-21 24-46" fill="none" stroke="var(--dc-base)" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>
    <g stroke="var(--dc-base)" fill="white" stroke-width="3"><circle cx="55" cy="126" r="6"/><circle cx="298" cy="64" r="6"/></g>
    <ellipse cx="180" cy="130" rx="22" ry="6" fill="var(--dc-deep)" opacity=".2"/>
    <path d="M180 132c-2-6-41-34-41-66a41 41 0 1 1 82 0c0 32-39 60-41 66Z" fill="var(--dc-base)" stroke="#fffdf5" stroke-width="4"/>
    <g stroke="#fffdf5" stroke-width="3.2" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="163" cy="72" r="10"/><circle cx="197" cy="72" r="10"/>
      <path d="M163 72l9-15h18l-9 15h-18zm18 0-12-21h-4m3 0h7m22 21-11-26h8v4"/>
    </g>
    <g fill="#ffaf5d" stroke="#fff" stroke-width="1.5"><circle cx="97" cy="44" r="5"/><circle cx="235" cy="108" r="5"/><circle cx="245" cy="77" r="4"/></g>`,
    article: `<path fill="var(--dc-lite)" d="M0 0h360v180H0z"/>
    <circle cx="205" cy="66" r="45" fill="#f69b61"/>
    <path d="M0 95Q46 65 88 77t80 9 110-18q44-16 82-3v65H0Z" fill="var(--dc-base)" opacity=".32"/>
    <path d="M0 79Q26 94 49 89t69 8 89 2q48-12 86-13t67 7v44H0Z" fill="var(--dc-base)" opacity=".64"/>
    <path fill="#487a74" d="M0 102h360v78H0z"/>
    <path fill="#85a699" d="M0 107h182l-96 4 49 3 104-2-61 4 88 3-78 7 38 4-81 1 61 6-101 2 69 6-174 6z"/>
    <path fill="#ebbe85" d="M175 103h73l-59 3 69 3-76 3 47 2-38 5 33 1-44 4 50 3-38 3 23 4-46 2 29 5-59 2 51-13 16-13-39-2 33-6z"/>
    <path stroke="#293f41" stroke-width="2.4" fill="none" d="M182 103l-1 27 9 18m-20-45 1 24-7 17"/>
    <path fill="#fff9e9" d="M123 110c19-8 23-24 52-23 7 0 17-3 19-11 4-11-11-15-9-30 1-10 12-15 22-8 6 5 2 12-3 12s-10-4-12 0c-2 5 19 15 17 35-4 30-30 33-53 26z"/>
    <path fill="#dbe3cf" d="M120 112q29-23 64-22-18 13-64 22m14-1 53-14q-22 20-53 14"/>
    <path fill="#e4a449" d="M208 42l35 4-35 2z"/><circle cx="204" cy="42" r="1.9" fill="#223b40"/>
    <path fill="none" stroke="#344f4a" stroke-width="1.7" d="M78 36q6-4 14 3 2-8 11-10m-45 21q3-3 9 0 4-8 14-7m180-7q8-5 14 3 3-9 14-9"/>
    <path fill="#214d49" d="M0 123q52 3 85 36l-2-36 9 35 19-29-7 32 31-16-17 20 73 15H0zm360-4q-39-3-71 24l-5-34-4 35-9-18-2 21-31-14 18 18-50 20-14 9h168z"/>
    <g stroke="#214d49" stroke-width="2" fill="none"><path d="M45 149 29 86m22 60-1-51m247 54 15-70m-9 69 28-47"/></g>
    <path d="M28 85l-3-11m24 21-1-10m264-6 4-13m15 35 6-12" stroke="#79553c" stroke-width="5" stroke-linecap="round"/>`
  };
  function artwork2(template) {
    return `<svg class="dsn-art" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${illustrations[template]}</svg>`;
  }
  function pretty(card2) {
    return JSON.stringify(card2, null, 2);
  }
  function control(action3, html, attrs2 = "", classes = "") {
    return `<button type="button" data-des="${action3}" class="${classes}" ${attrs2}>${html}</button>`;
  }
  function samples4(id) {
    return `<div class="dsn-samples" role="group" aria-label="选择业务卡片">${ids.map((key2) => {
      const preset = presets[key2];
      return control("sample", `<span class="dsn-mini" data-palette="${preset.palette}">${artwork2(preset.template)}</span>
      <span>${preset.name}<small>${key2}</small></span>`, `aria-pressed="${key2 === id}" data-value="${key2}"`);
    }).join("")}</div>`;
  }
  function livePreview(id, card2, phase, esc2, icon2, animate = true) {
    const preset = presetFor(id);
    const frame = cardFrame(id, card2, phase);
    const stateButtons = preset.states.map((state, index) => control("state", state.name, `data-value="${index}" aria-pressed="${phase === index}"`)).join("");
    return `<div class="dsn-preview-bar"><div class="pg-seg" role="group" aria-label="预览状态">${stateButtons}</div>
      ${control("replay", icon2("refresh", 15), 'aria-label="重播动效" title="重播动效"', "pg-btn pg-ico")}
    </div>
    <div class="dsn-stage">
      <article class="dsn-card" data-template="${frame.template}" data-layout="${frame.layout}" data-palette="${frame.palette}" data-motion="${animate ? frame.motion : "none"}" data-radius="${frame.radius}" data-duration="${frame.duration}">
        <div class="dsn-image">${artwork2(frame.template)}</div>
        <div class="dsn-copy">
          <div class="dsn-caption">${esc2(frame.badge)}</div>
          <h3>${esc2(frame.title)}</h3><p>${esc2(frame.subtitle)}</p>
          ${control("tap", esc2(frame.button) + icon2("chevron", 14), "", "dsn-cta")}
        </div>
      </article>
    </div>
    <p class="dsn-hint">${icon2("phone", 14)} 负一屏预览 · 点按按钮模拟「${preset.states[frame.next].name}」</p>`;
  }
  function selection(key2, card2) {
    return `<label class="dsn-field">${fieldNames[key2]}
    <select class="pg-input" data-des="${key2}">${Object.entries(labels4[key2]).map(([value, label]) => `<option value="${value}" ${String(card2[key2]) === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>`;
  }
  function propertyControls(view) {
    const { id, doc, card: card2, historical, esc: esc2, icon: icon2 } = view;
    const template = presetFor(id);
    const request2 = editCard(id, card2, template.example);
    const suggestion = pretty(request2) === pretty(card2) ? "配色改成" + (card2.palette === "pine" ? "靛蓝" : "松绿") : template.example;
    return `<fieldset class="dsn-fields" ${historical ? "disabled" : ""}>
    <div class="dsn-line"><span>布局</span>
      <div class="pg-seg" role="group" aria-label="卡片布局">
        ${Object.entries(labels4.layout).map(([value, label]) => control("layout", label, `data-value="${value}" aria-pressed="${card2.layout === value}"`)).join("")}
      </div>
    </div>
    <div class="dsn-line"><span>配色</span>
      <div class="dsn-swatches" role="group" aria-label="卡片配色">
        ${Object.entries(labels4.palette).map(([value, label]) => control("palette", `<i data-palette="${value}"></i>${label}`, `data-value="${value}" aria-pressed="${card2.palette === value}"`)).join("")}
      </div>
    </div>
    ${Object.keys(maxText).map((key2) => `<label class="dsn-line">
      <span>${fieldNames[key2]}</span><input class="pg-input" data-des="${key2}" autocomplete="off" maxlength="${maxText[key2]}" value="${esc2(!historical && doc.invalidText?.[key2] !== void 0 ? doc.invalidText[key2] : card2[key2])}">
    </label>`).join("")}
    <div class="dsn-grid">${selection("radius", card2)}${selection("motion", card2)}${selection("duration", card2)}</div>
  </fieldset>
  ${historical ? "" : `<form class="dsn-command" data-des-form="instruction">
    <div class="dsn-label">${icon2("spark", 15)}<strong>本地指令</strong><span>按规则替换，未调用 AI 模型</span></div>
    <div class="dsn-command-row"><input class="pg-input" data-des="prompt" name="prompt" required maxlength="100" autocomplete="off" aria-label="本地修改指令" placeholder="例如，动效改成渐显" value="${esc2(doc.prompt ?? "")}">
      <button type="submit" class="pg-btn" data-des="run">应用</button></div>
    ${control("suggest", suggestion, "", "dsn-suggest")}
  </form>`}`;
  }
  function jsonControls(view, exporting) {
    const { historical, doc, card: card2, esc: esc2, icon: icon2 } = view;
    const readOnly = historical || exporting;
    return `<div class="dsn-json">
    <p>${exporting ? "只读 JSON，可全选后复制到本地。" : historical ? "已保存版本只读。切回草稿后可以编辑。" : "修改固定字段后校验并应用。模板、图片和交互均由本地提供。"}</p>
    <textarea spellcheck="false" autocomplete="off" data-des="${exporting ? "output" : "source"}" aria-label="${exporting ? "导出数据" : "卡片 JSON DSL"}" ${readOnly ? "readonly" : ""}>${esc2(readOnly ? pretty(card2) : doc.source ?? pretty(card2))}</textarea>
    <div class="pg-row pg-wrap">
      ${readOnly ? control("select", icon2("copy", 14) + "全选 JSON", "", "pg-btn") : control("reset", "还原", "", "pg-btn quiet") + '<span class="pg-grow"></span>' + control("validate", "校验", "", "pg-btn") + control("apply", "应用到卡片", "", "pg-btn primary")}
    </div>
  </div>`;
  }
  function panel(view) {
    const { doc, historical, card: card2 } = view;
    const pane = doc.pane;
    return `<aside class="dsn-panel">
    <div class="dsn-tabs" role="group" aria-label="卡片编辑方式">
      ${[["attributes", "属性"], ["dsl", "JSON DSL"], ["export", "导出"]].map(([key2, title]) => control(key2, title, `aria-pressed="${pane === key2}"`)).join("")}
    </div>
    ${historical ? `<div class="dsn-history"><strong>正在查看 v${doc.version}</strong>${control("back", "返回编辑", "", "pg-btn quiet")}
      ${pretty(card2) !== pretty(doc.card) ? control("restore", "用此版替换草稿", "", "pg-btn") : ""}</div>` : ""}
    ${pane === "attributes" ? propertyControls(view) : jsonControls(view, pane === "export")}
    <div class="dsn-status" data-des-status role="status"></div>
  </aside>`;
  }
  function readView(ctx, ui) {
    const id = ui.id;
    const initial = initialCard(id);
    const all = ctx.state.designer ??= {};
    const project = all[id] ??= { versions: appendCardVersion(id, [], initial) };
    const { versions: versions2 } = project;
    if (!Array.isArray(versions2) || !versions2.length || versions2.some((entry2, i) => entry2?.version !== i + 1)) {
      throw new Error("本地卡片版本有缺失，已停止编辑并保留原记录。");
    }
    const current = validateCard(id, versions2.at(-1).dsl);
    const drafts = ui.drafts ??= {};
    const doc = drafts[id] ??= { card: current, phase: 0, pane: "attributes" };
    const historical = Boolean(doc.version);
    const card2 = historical ? validateCard(id, versions2[doc.version - 1]?.dsl) : validateCard(id, doc.card);
    return { id, project, versions: versions2, doc, current, historical, card: card2, icon: ctx.icon, esc: (value) => ctx.esc(String(value)) };
  }
  function toolbar2(view, items) {
    const { id, versions: versions2, historical, doc, icon: icon2, esc: esc2 } = view;
    return `<div class="dsn-toolbar">
    <label class="dsn-current">${icon2("layers", 17)}
      <select data-des="issue" aria-label="选择需求">${ids.map((key2) => {
      const name = items.find((item2) => item2.id === key2)?.title ?? presets[key2].name;
      return `<option value="${key2}" ${id === key2 ? "selected" : ""}>${key2}　${esc2(name)}</option>`;
    }).join("")}</select>
    </label>
    <select class="pg-input" data-des="version" aria-label="卡片版本">
      <option value="draft" ${historical ? "" : "selected"}>当前设计</option>
      ${versions2.slice().reverse().map((entry2) => `<option value="${entry2.version}" ${doc.version === entry2.version ? "selected" : ""}>v${entry2.version} · 已保存</option>`).join("")}
    </select>
    ${control("chat", icon2("chat", 15) + "交给 DSH 起草", 'title="只准备草稿，由你决定是否发送"', "pg-btn")}
    ${control("save", icon2("check", 15) + "保存 v" + (versions2.length + 1), "", "pg-btn primary")}
  </div>`;
  }
  function renderDesigner(host, ctx) {
    const ui = ctx.ui.designer ??= {};
    ui.id ??= "PG-251";
    const choose = (id2) => {
      if (!ids.includes(id2)) return;
      ui.id = id2;
      ctx.render();
    };
    let view;
    try {
      view = readView(ctx, ui);
    } catch (error) {
      host.innerHTML = `<div class="pg-card dsn-root"><div class="dsn-error" role="alert">${ctx.esc(error.message)}</div>${samples4(ui.id)}</div>`;
      host.firstElementChild.onclick = (event) => choose(event.target.closest('[data-des="sample"]')?.dataset.value);
      return;
    }
    const { id, doc, historical, project, versions: versions2, esc: esc2, icon: icon2 } = view;
    const template = presetFor(id);
    host.innerHTML = `<section class="pg-card dsn-root" aria-label="AI 卡片设计">
    ${toolbar2(view, ctx.state.items)}
    <div class="dsn-work">
      <div class="dsn-canvas">
        <div class="dsn-preview" data-des-preview>${livePreview(id, view.card, doc.phase, esc2, icon2)}</div>
        ${samples4(id)}
      </div>
      ${panel(view)}
    </div>
  </section>`;
    const root = host.firstElementChild;
    const find = (action3) => root.querySelector(`[data-des="${action3}"]`);
    const active = () => root.isConnected !== false && host.firstElementChild === root && ui.id === id && ctx.ui.designer === ui;
    const pending = () => Boolean(doc.invalidText) || doc.source !== void 0;
    const dirty2 = () => pretty(doc.card) !== pretty(view.current);
    const renderPreview = (animate = true) => {
      root.querySelector("[data-des-preview]").innerHTML = livePreview(id, view.card, doc.phase, esc2, icon2, animate);
    };
    const sync = () => {
      find("save").disabled = historical || pending() || !dirty2();
      find("version").disabled = pending();
      find("chat").disabled = pending();
      find("version").options[0].textContent = dirty2() ? "未保存草稿" : "当前设计 · v" + versions2.length;
      for (const name of ["attributes", "dsl", "export"]) find(name).disabled = pending() && doc.pane !== name;
      if (doc.pane === "attributes" && !historical) {
        for (const button3 of root.querySelectorAll('[data-des="layout"],[data-des="palette"],[data-des="radius"],[data-des="duration"],[data-des="motion"],[data-des="suggest"],[data-des="run"]')) {
          button3.disabled = Boolean(doc.invalidText);
        }
      }
      const status5 = root.querySelector("[data-des-status]");
      status5.dataset.kind = doc.error ? "error" : "normal";
      status5.textContent = doc.error || doc.notice || (pending() ? "JSON 已改动，应用或还原后可保存和导出。" : historical ? "查看历史版本不会改动当前草稿。" : dirty2() ? "当前修改尚未保存。" : "版本仅保存在本地工作区。");
    };
    const clearNotice = () => {
      doc.error = "";
      doc.notice = "";
    };
    const acceptEdit = (card2, notice = "") => {
      doc.card = card2;
      doc.phase = 0;
      delete doc.source;
      delete doc.invalidText;
      doc.error = "";
      doc.notice = notice;
      ctx.render();
    };
    const runCommand = (command) => {
      if (historical || pending()) return;
      let card2;
      try {
        card2 = editCard(id, doc.card, command);
      } catch (error) {
        doc.error = error.message;
        sync();
        return;
      }
      doc.prompt = "";
      acceptEdit(card2, "已按本地规则更新卡片。");
    };
    const applySource = (apply) => {
      if (historical || doc.pane !== "dsl") return;
      let next;
      try {
        next = parseCardDsl(id, find("source").value);
      } catch (error) {
        doc.error = error.message;
        sync();
        return;
      }
      if (apply) {
        doc.pane = "attributes";
        acceptEdit(next, "已校验并应用 JSON。");
      } else {
        doc.error = "";
        doc.notice = pending() ? "校验通过。应用后更新预览。" : "校验通过，内容与当前卡片一致。";
        sync();
      }
    };
    sync();
    root.oninput = (event) => {
      if (!active() || historical) return;
      const { value, dataset } = event.target;
      const key2 = dataset.des;
      if (key2 === "prompt") {
        doc.prompt = value;
        return;
      }
      if (key2 === "source") {
        clearNotice();
        if (value === pretty(doc.card)) delete doc.source;
        else doc.source = value;
        sync();
        return;
      }
      if (!Object.hasOwn(maxText, key2)) return;
      clearNotice();
      const text = Object.fromEntries(Object.keys(maxText).map((field) => [field, find(field).value]));
      let next;
      try {
        next = validateCard(id, { ...doc.card, ...text });
      } catch (error) {
        doc.invalidText = text;
        doc.error = error.message;
        sync();
        return;
      }
      delete doc.invalidText;
      view.card = doc.card = next;
      doc.phase = 0;
      renderPreview(false);
      sync();
    };
    root.onchange = (event) => {
      if (!active()) return;
      const { value, dataset } = event.target;
      const key2 = dataset.des;
      if (key2 === "issue") return choose(value);
      if (pending()) return;
      if (key2 === "version") {
        clearNotice();
        doc.version = value === "draft" ? void 0 : Number(value);
        doc.phase = 0;
        ctx.render();
      } else if (!historical && ["radius", "duration", "motion"].includes(key2)) {
        acceptEdit(validateCard(id, { ...doc.card, [key2]: key2 === "motion" ? value : Number(value) }));
      }
    };
    root.onsubmit = (event) => {
      event.preventDefault();
      if (active() && event.target.dataset.desForm === "instruction") runCommand(find("prompt").value);
    };
    root.onclick = (event) => {
      const button3 = event.target.closest("button[data-des]");
      if (!active() || !button3 || button3.disabled || button3.type === "submit") return;
      const { des, value } = button3.dataset;
      if (des === "sample") return choose(value);
      if (des === "state" || des === "tap" || des === "replay") {
        if (des === "state") doc.phase = Number(value);
        if (des === "tap") doc.phase = template.states[doc.phase].next;
        renderPreview();
        return;
      }
      if (des === "validate" || des === "apply") return applySource(des === "apply");
      if (des === "reset") {
        delete doc.source;
        clearNotice();
        ctx.render();
        return;
      }
      if (pending()) return;
      switch (des) {
        case "attributes":
        case "dsl":
        case "export":
          doc.pane = des;
          clearNotice();
          return ctx.render();
        case "select": {
          const output = find("output") ?? find("source");
          output.focus();
          output.select();
          return;
        }
        case "chat":
          return ctx.chat(id, `请为 ${id} 的负一屏${template.name}卡片起草设计建议，核对版式、文案、交互状态与减弱动态效果。以下为本地卡片数据。
${pretty(view.card)}`);
        case "back":
          doc.version = void 0;
          doc.phase = 0;
          clearNotice();
          return ctx.render();
        case "restore":
          doc.version = void 0;
          doc.pane = "attributes";
          return acceptEdit({ ...view.card }, "已将历史版本载入草稿，原版本仍然保留。");
      }
      if (historical) return;
      switch (des) {
        case "suggest":
          return runCommand(button3.textContent);
        case "layout":
        case "palette":
          return acceptEdit(validateCard(id, { ...doc.card, [des]: value }));
        case "save": {
          const next = appendCardVersion(id, project.versions, doc.card);
          if (next === project.versions) return;
          project.versions = next;
          clearNotice();
          ctx.save();
          ctx.render();
          ctx.toast(`${id} 卡片 v${next.length} 已保存在本地`);
          return;
        }
      }
    };
  }

  // modules/transfer.mjs
  var sample = structuredClone(seed().items.find((row) => row.id === "PG-251"));
  var stories = ["首发卡片展示", "预约与取消", "开服提醒及下载", "状态切换与验收"];
  var pair = /^[0-9a-f]{8}-[0-9a-f]{4}$/;
  var ticket = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  var day = 24 * 60 * 60 * 1e3;
  var errors = {
    format: "格式不正确。这里只接受完整的 PGX1 固定样本码。",
    pair: "请输入对端显示的 13 位配对码。",
    self: "不能向本机发起委托，也不能接收自己生成的码。",
    target: "目标配对码与本机不一致。",
    time: "交接码已过期或时间异常，请核对两端时钟。有效期为 24 小时。",
    unknown: "没有找到发给该端的对应委托。",
    duplicate: "这份交接已登记，未重复处理。",
    conflict: "本机已有同名需求、修改中的原型或其他委托。为保留现有工作，已停止接收。",
    review: "内容已变更，请重新预览并确认。",
    trace: "尚未看到本次接收会话中匹配的工具调用和成功返回。请先手动发送核对请求，再检查记录。",
    save: "本机保存失败，请刷新并核对记录。暂时不要传递任何码。"
  };
  var actions = {
    issue: "生成委托码，等待手工转交",
    accept: "本人已接收，生成 SE-251 和 4 条 Story",
    receipt: "本机工具已返回，生成合成回执码",
    received: "本人已登记对端自报，未自动更新需求"
  };
  function makeTransfer() {
    return { installation: crypto.randomUUID(), offers: [], accepted: null, history: [] };
  }
  function pairingCode(data) {
    return data.installation.slice(0, 13);
  }
  function newTicket(now) {
    const ms = now.toString(16).padStart(12, "0");
    return ms.slice(0, 8) + "-" + ms.slice(8) + "-7" + crypto.randomUUID().slice(15);
  }
  function validTime(id, now) {
    const issued = parseInt(id.slice(0, 13).replace("-", ""), 16);
    return issued <= now && now < issued + day;
  }
  function code(kind, from, to, id) {
    if (!["H", "R"].includes(kind) || !pair.test(from) || !pair.test(to) || !ticket.test(id)) return "";
    return ["PGX1", kind, sample.id, from, to, id].join(".");
  }
  function update(state, change2, kind, id, now, extra = {}) {
    const history3 = [{ kind, id, at: now }, ...state.transfer.history];
    return { patch: { ...extra, transfer: { ...state.transfer, ...change2, history: history3 } } };
  }
  function issueTransfer(state, to, now = Date.now()) {
    const data = state.transfer;
    if (typeof to !== "string" || !pair.test(to)) return { error: "pair" };
    if (to === pairingCode(data)) return { error: "self" };
    const previous = data.offers.find((row2) => row2.to === to && validTime(row2.id, now));
    if (previous) return { existing: previous.id };
    const row = { id: newTicket(now), to };
    return update(state, { offers: [row, ...data.offers] }, "issue", row.id, now);
  }
  function sameValue(left, right) {
    if (left === right) return true;
    if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
    return Array.isArray(left) === Array.isArray(right) && Object.keys(left).length === Object.keys(right).length && Object.keys(left).every((key2) => Object.hasOwn(right, key2) && sameValue(left[key2], right[key2]));
  }
  function available(state) {
    const rows = state.items.filter((item3) => item3.id === sample.id || item3.title === sample.title);
    if (rows.length > 1 || state.transfer.accepted) return false;
    if (state.studio?.cards?.some((card2) => card2.issueId === sample.id && (card2.status === "accepted" || card2.status === "pending" || card2.receiverSessionId))) return false;
    const project = state.studio?.projects?.[sample.id];
    if (project && (project.draft || project.edits?.length || project.versions?.length !== 1 || !sameValue(project.versions[0], { version: 1, copy: {
      title: "逐星山谷",
      blurb: "穿过极光，点亮沉睡的星图。",
      idle: "立即预约",
      reserved: "已预约",
      released: "立即下载"
    } }))) return false;
    if (!rows.length) return true;
    const item2 = rows[0];
    const expected = { ...sample, sessionId: item2.sessionId };
    if (typeof item2.sessionId !== "string") return false;
    if (item2.sessionId && item2.notes?.length === 1 && Number.isFinite(Date.parse(item2.modified))) {
      expected.modified = item2.modified;
      expected.notes = [{ at: item2.modified, note: "已绑定独立的本机会话" }];
    }
    return sameValue(item2, expected);
  }
  function inspectTransfer(state, raw, now = Date.now()) {
    if (typeof raw !== "string" || raw.length !== 78) return { error: "format" };
    const [, kind, , from, to, id] = raw.split(".");
    if (code(kind, from, to, id) !== raw) return { error: "format" };
    const data = state.transfer;
    const local = pairingCode(data);
    if (from === local || from === to) return { error: "self" };
    if (to !== local) return { error: "target" };
    if (!validTime(id, now)) return { error: "time" };
    if (kind === "H") {
      if (data.accepted?.id === id && data.accepted.from === from) return { error: "duplicate" };
      if (!available(state)) return { error: "conflict" };
    } else {
      const offer = data.offers.find((row) => row.id === id && row.to === from);
      if (!offer) return { error: "unknown" };
      if (offer.received) return { error: "duplicate" };
    }
    return { kind, from, to, id };
  }
  function acceptTransfer(state, raw, preview2, live, now = Date.now()) {
    if (!preview2 || raw !== preview2) return { error: "review" };
    const decoded = inspectTransfer(state, raw, now);
    if (decoded.error) return decoded;
    const { id, from, kind } = decoded;
    if (kind === "R") {
      const offers = state.transfer.offers.map((row) => row.id === id ? { ...row, received: true } : row);
      return update(state, { offers }, "received", id, now);
    }
    const card2 = {
      id: "H-" + crypto.randomUUID(),
      issueId: sample.id,
      kind: "delegate",
      status: "accepted",
      version: 1,
      from: "联调发起方",
      to: "本机接收方 · 研发负责人",
      message: "核对首发卡片固定样本。仅本地演练。",
      seId: "SE-251",
      receiverSessionId: ""
    };
    const original = state.items.find((row) => row.id === sample.id) || sample;
    const item2 = {
      ...original,
      notes: [...original.notes],
      criteria: [...original.criteria],
      owner: "本机接收方",
      stage: "build",
      health: "active",
      se: { id: card2.seId, title: sample.title },
      next: "已生成合成方案和 4 条 Story，待本人核对交接",
      stories: stories.map((title, index) => ({ id: "ST-251-" + (index + 1), title, stage: "build" }))
    };
    const items = state.items.includes(original) ? state.items.map((row) => row === original ? item2 : row) : [item2, ...state.items];
    const studio = { ...state.studio, cards: [...state.studio?.cards || [], card2] };
    const board2 = { items, studio, activities: [...state.activities || []] };
    addNote(board2, item2, "本人已确认接收双端演练样本，独立接收会话待创建");
    const after = Math.max(0, ...(live?.trace || []).map((event) => event.id).filter(Number.isSafeInteger));
    return update(state, { accepted: { id, from, cardId: card2.id, after } }, "accept", id, now, board2);
  }
  function localCard(state) {
    const accepted2 = state.transfer.accepted;
    const cards2 = state.studio?.cards?.filter((row) => row.id === accepted2?.cardId);
    const card2 = cards2?.length === 1 && cards2[0];
    return card2?.kind === "delegate" && card2.status === "accepted" && card2.issueId === sample.id ? card2 : null;
  }
  function transferEvidence(state, live) {
    const card2 = localCard(state);
    const sid = card2?.receiverSessionId;
    if (typeof sid !== "string" || !sid.trim() || live?.connected === false || !Array.isArray(live?.trace) || sid === state.personal || state.items.some((item2) => item2.sessionId === sid) || state.studio.cards.some((row) => row !== card2 && row.receiverSessionId === sid)) return null;
    const rows = live.trace.filter((row) => row.session === sid && Number.isSafeInteger(row.id) && row.id > state.transfer.accepted.after && (row.type === "tool/call" || row.type === "tool/result"));
    const call = rows.filter((row) => row.type === "tool/call" && row.tool === "paymentgo_handoff").sort((a, b) => b.id - a.id)[0];
    if (typeof call?.correlation !== "string" || !call.correlation.trim()) return null;
    const related = rows.filter((row) => row.correlation === call.correlation);
    const result = related.find((row) => row.type === "tool/result");
    if (related.length !== 2 || result?.status !== "returned" || result.id <= call.id || result.tool && result.tool !== call.tool || result.seq <= call.seq) return null;
    return { call: call.id, result: result.id };
  }
  function draftReceipt(state, live, now = Date.now()) {
    const accepted2 = state.transfer.accepted;
    const evidence3 = transferEvidence(state, live);
    if (!accepted2 || !evidence3) return { error: "trace" };
    if (!validTime(accepted2.id, now)) return { error: "time" };
    if (sameValue(evidence3, accepted2.evidence)) return { existing: accepted2.id };
    return update(state, { accepted: { ...accepted2, evidence: evidence3 } }, "receipt", accepted2.id, now);
  }
  function renderTransfer(host, ctx) {
    const { state, esc: esc2, icon: icon2 } = ctx;
    const ui = ctx.ui.transfer ??= {};
    const failure = () => {
      ui.failed = true;
      ui.error = "save";
      ctx.render();
    };
    if (!state.transfer) {
      state.transfer = makeTransfer();
      Promise.resolve(ctx.save()).then((ok) => {
        if (ok === false) failure();
      }, failure);
    }
    const data = state.transfer;
    const local = pairingCode(data);
    const accepted2 = data.accepted;
    const card2 = localCard(state);
    const live = ctx.live();
    const evidence3 = transferEvidence(state, live);
    const offer = data.offers.find((row) => row.id === ui.offer) || data.offers[0];
    const preview2 = ui.preview ? inspectTransfer(state, ui.preview) : null;
    const ready2 = accepted2?.evidence && evidence3 && sameValue(accepted2.evidence, evidence3);
    const lastReceived = data.offers.find((row) => row.received);
    const button3 = (key2, title, primary = false) => `<button type="button" data-xfer="${key2}"
    class="pg-btn ${primary ? "primary" : ""}" ${ui.failed ? "disabled" : ""}>${title}</button>`;
    const output = (key2, title, value) => `<label class="xfer-code">${title}
    <textarea class="pg-input" data-xfer="${key2}" readonly rows="3" spellcheck="false">${esc2(value)}</textarea></label>`;
    const history3 = data.history.map((entry2) => `<li>
    <time>${esc2(new Date(entry2.at).toLocaleString("zh-CN", { hour12: false }))}</time>
    <span>${esc2(actions[entry2.kind])}</span><code>${esc2(entry2.id.slice(-8))}</code>
  </li>`).join("");
    host.innerHTML = `<section class="xfer-root">
    <div class="xfer-intro">
      <div><h3>${icon2("shield", 18)} 固定样本 · PG-251</h3>
        <p>两个独立工作台手工传码。配对码只用于区分安装，不能证明身份或授权。</p>
        <p>只交换首发卡片演练编号，24 小时有效。内容不可信，须本人核对。</p>
      </div>
      <label class="xfer-pair">本机配对码
        <input class="pg-input" data-xfer="pair" value="${ui.failed ? "" : esc2(local)}" readonly>
      </label>
    </div>
    ${ui.error ? `<p class="xfer-error" role="alert">${esc2(errors[ui.error])}</p>` : ""}
    <div class="xfer-grid">
      <section class="pg-card xfer-box">
        <h3>${icon2("send")} 发起委托</h3>
        <p>向接收方索取配对码。只生成样本码，不传输文档、会话或个人信息。</p>
        <label>对端配对码
          <input class="pg-input" data-xfer="target" autocomplete="off" spellcheck="false" maxlength="64"
            placeholder="输入接收方的 13 位配对码" value="${esc2(ui.target || offer?.to || "")}">
        </label>
        <div class="xfer-line">${button3("issue", "生成委托码", !offer)}</div>
        ${offer && !ui.failed ? validTime(offer.id, Date.now()) ? output("outgoing", "委托码 · 交给 " + esc2(offer.to), code("H", local, offer.to, offer.id)) : "<p>上一份委托已过期，请重新生成。</p>" : ""}
        ${lastReceived && !ui.failed ? `<div class="xfer-note" data-xfer="received">
          <strong>已登记合成回执 · ${esc2(lastReceived.to)}</strong>
          <p>对端自报 SE-251 和 4 条 Story 已核对。来源未经验证，未变更需求或审批状态。</p>
        </div>` : ""}
      </section>
      <section class="pg-card xfer-box">
        <h3>${icon2("file")} 收到委托或回执</h3>
        <p>请使用本页生成的完整演练码。只有确认后才会在本机登记。</p>
        <label>收到的码
          <textarea class="pg-input" data-xfer="incoming" autocomplete="off" spellcheck="false" maxlength="768"
            rows="3" placeholder="输入以 PGX1 开头的码">${esc2(ui.preview || "")}</textarea>
        </label>
        <div class="xfer-line">${button3("preview", "预览来码")}</div>
        ${preview2 && !preview2.error ? `<div class="xfer-note" data-xfer-review>
          <strong>${preview2.kind === "H" ? "接收首发卡片样本" : "登记合成回执"} · PG-251</strong>
          <p>${esc2(preview2.from)} → ${esc2(local)}</p>
          <p>${preview2.kind === "H" ? "将在本机把默认样本转入开发，创建委托卡、SE-251 和 4 条 Story。核对时另建接收会话。" : "对端自报已核对样本。确认只登记这份声明，无法证明对端实际执行。"}</p>
          <div class="xfer-line">${button3("accept", "本人确认接收", true)}${button3("cancel", "取消")}</div>
        </div>` : ""}
      </section>
    </div>
    ${accepted2 && card2 && !ui.failed ? `<section class="pg-card xfer-box xfer-verify">
      <div class="xfer-line"><h3>${icon2("checklist")} 本机接收方 · PG-251</h3>
        <span class="pg-pill" data-xfer="accepted">已接收</span></div>
      <p>SE-251 · 首发卡片展示、预约与取消、开服提醒及下载、状态切换与验收。</p>
      <p>${evidence3 ? '<strong data-xfer="verified">本机接收会话已记录对应的工具调用和成功返回。</strong>' : "在 SuperAgent 手动发送「核对交接 PG-251」，完成后回到这里检查本机工具记录。"}</p>
      <div class="xfer-line">${button3("verify", "在本机核对", !evidence3)}
        ${button3("receipt", "检查记录并生成回执码", !!evidence3)}</div>
      ${ready2 && validTime(accepted2.id, Date.now()) ? output("reply", "合成回执码 · 交回 " + esc2(accepted2.from), code("R", local, accepted2.from, accepted2.id)) : ""}
    </section>` : ""}
    <section class="pg-card xfer-box xfer-history"><h3>${icon2("log")} 本机轨迹</h3>
      ${history3 ? "<ol>" + history3 + "</ol>" : "<p>生成或确认演练码后，此处按时间记录进度。不会自动发送或审批。</p>"}
    </section>
  </section>`;
    const root = host.firstElementChild;
    const field = (key2) => root.querySelector('[data-xfer="' + key2 + '"]');
    const redraw = (error, focus) => {
      ui.error = error;
      ui.focus = focus;
      ctx.render();
    };
    if (ui.focus) {
      field(ui.focus)?.focus();
      ui.focus = null;
    }
    root.oninput = (event) => {
      if (event.target.dataset.xfer === "incoming") {
        ui.preview = "";
        root.querySelector("[data-xfer-review]")?.remove();
      }
    };
    root.onclick = async (event) => {
      const target = event.target.closest("[data-xfer]");
      if (!target || ui.failed || ui.saving || root !== host.firstElementChild || data !== state.transfer) return;
      if (target.readOnly) return target.select();
      const action3 = target.dataset.xfer;
      const raw = field("incoming").value;
      let result;
      if (action3 === "issue") {
        const to = field("target").value;
        result = issueTransfer(state, to);
        if (!result.error) {
          ui.target = to;
          ui.offer = result.existing || result.patch.transfer.offers[0].id;
        }
      } else if (action3 === "preview") {
        const checked = inspectTransfer(state, raw);
        ui.preview = checked.error ? "" : raw;
        return redraw(checked.error, checked.error ? "incoming" : "accept");
      } else if (action3 === "cancel") {
        ui.preview = "";
        return redraw("", "incoming");
      } else if (action3 === "accept") {
        result = acceptTransfer(state, raw, ui.preview, ctx.live());
        ui.preview = "";
      } else if (action3 === "verify" && card2 && localCard(state) === card2) {
        return ctx.go("agent", { id: sample.id, assignment: card2.id, draft: "核对交接 PG-251" });
      } else if (action3 === "receipt") {
        result = draftReceipt(state, ctx.live());
      } else return;
      if (result.error) return redraw(result.error);
      if (result.patch) {
        ui.saving = true;
        const previous = new Map(Object.keys(result.patch).map((key2) => [key2, state[key2]]));
        Object.assign(state, result.patch);
        let saved;
        try {
          saved = await ctx.save();
        } catch (error) {
          saved = false;
        } finally {
          ui.saving = false;
        }
        if (saved === false) {
          for (const [key2, value] of previous) {
            if (state[key2] !== result.patch[key2]) continue;
            if (value === void 0) delete state[key2];
            else state[key2] = value;
          }
          return failure();
        }
      }
      redraw("", action3 === "issue" ? "outgoing" : action3 === "receipt" ? "reply" : "verify");
    };
  }

  // ui/views.mjs
  var attrs = (val) => 'data-val="' + esc(val) + '"';
  var subtitle = { agent: "本机对话 · 需求与案例路由", overview: "先处理需要你判断的事项，其他需求按阶段跟进。", todos: "本人汇报、协作回复与待决事项", portals: "门户库、原生流水线与真机演练", studio: "原型版本、产品需求与交接", cases: "已验证的方法与本地候选", ops: "DSH 会话、Bot 和模型用量" };
  var localTime = (t) => Number.isFinite(t) && t > 0 ? new Date(t).toLocaleTimeString("zh-CN", { hour12: false }) : "";
  var key = (id) => String(id || "").replace(/^session-/, "").slice(0, 8);
  var names2 = { "turn/start": "回合开始", "turn/end": "回合结束", "agent/inbox/spliced": "输入已接收", "tool/call": "请求工具", "tool/result": "工具回执", "agent/error": "运行异常", "user/message": "用户消息", "assistant/message": "助手回复", "approval/asked": "等待审批", "approval/decided": "审批决定", "step/start": "步骤开始", "step/end": "步骤结束", "session/title": "会话标题", "session/created": "创建会话" };
  var status4 = { failed: "失败", returned: "已返回", received: "收到记录", unknown: "结果待核实", cancelled: "已取消", completed: "已结束", interrupted: "已中断", ended: "结束", aborted: "已停止", ok: "完成" };
  names2["context/input"] = "上下文注入";
  Object.assign(status4, { "allowed-once": "允许一次", rejected: "拒绝", unavailable: "不可用", decided: "已决定" });
  function rowsFor(live, ctx) {
    return live.sessions.map((s) => ({ ...s, activity: live.trace.filter((e) => e.session === s.id) })).filter((s) => s.bound || s.id === ctx.state.personal || !s.blank || s.activity.length > 0);
  }
  function nativeDetail({ nativeProof: p }) {
    if (!p) return "";
    const source = { active: "可见原生页", retained: "保留的原生页", "fixture-api": "合成接口" }[p.source];
    const status5 = { success: "成功", failed: "失败", running: "运行中" }[p.status];
    return `<div class="np-trace"><strong>${esc(source)} · ${esc(p.issueId)}</strong>
   <span>${esc(p.pipelineId)} · ${esc(status5)}</span>
   ${p.instanceId ? `<span>页面 ${esc(p.instanceId.slice(0, 8))}</span>` : `<span>${esc(p.repository)} · ${esc(p.evidenceId)} ${esc(p.failureReason)}</span>`}
   <code>回合 ${esc(p.turnId)} · 本地回执 ${esc(p.localReceiptId.slice(0, 13))}</code></div>`;
  }
  function runHTML(ctx, limitTo) {
    const info3 = ctx.live();
    const rows = rowsFor(info3, ctx);
    const selected = limitTo ? limitTo.sessionId : ctx.ui.liveId;
    const current = limitTo ? rows.find((s) => s.id === selected) : rows.find((s) => s.id === selected) || rows.find((s) => s.running) || rows[0];
    const label = limitTo ? "这条需求还没有关联的本机会话" : "还没有运行记录";
    if (!current) return `<div class="pg-empty pg-card">${icon("log", 25)}<strong>${limitTo?.sessionId ? "已绑定的会话暂不可用" : label}</strong>
 <span class="pg-sub">从工作台进入对话后，此处记录真实 DSH 回合、工具和审批事件。</span>
 ${action(limitTo ? "chat" : "agent", limitTo ? "打开需求会话" : "打开 SuperAgent", "chat", "primary", attrs(limitTo?.id || ""))}</div>`;
    const older = ctx.ui.traceDetail?.id === current.id ? ctx.ui.traceDetail.rows : [];
    const all = [...new Map([...current.activity, ...older].map((row) => [row.id, row])).values()].sort((a, b) => b.id - a.id);
    const timeline = all.slice(0, 120);
    return `<div class="pg-run-grid ${limitTo ? "single" : ""}">
  ${limitTo ? "" : `<div class="pg-card pg-session-list"><div class="pg-row pg-run-hd">${icon("monitor")}本机 · ${rows.length} 个会话</div>
  ${rows.map((s) => `<button class="pg-run-option" data-pg-action="selectRun" data-val="${esc(s.id)}" aria-pressed="${s === current}"><div><b>${esc(s.title)}</b><span>${s.running ? "运行中" : "空闲"}</span></div><small>${esc(s.bound || "个人")}${s.receiver ? " · 接收方" : ""} · ${esc(key(s.id))}</small></button>`).join("")}</div>`}
  <section class="pg-card pg-run-info">
   <div class="pg-row pg-wrap"><span class="pg-pill">DSH 会话</span><span class="pg-code">${esc(current.id)}</span><span class="pg-grow"></span>${action("openSession", "回到对话", "chat", "", attrs(current.id))}</div>
   <h3>${esc(current.title)}</h3>
   <div class="pg-row pg-wrap pg-sub">${esc(current.bound || "个人工作区")}${current.receiver ? " · 接收方" : ""}　·　${current.running ? "运行中" : "空闲"}　·　最近 ${timeline.length} 条元数据
     <span class="pg-grow"></span>${action("refreshRun", "更新记录", "refresh", "quiet", attrs(current.id))}</div>
   <div class="pg-timeline">${timeline.length ? timeline.map((e) => `<div class="pg-evt"><time>${esc(localTime(e.at))}</time><b>${esc(names2[e.type] || e.type)}</b><span>${esc(e.tool || e.type)}</span><em>${esc(status4[e.status] || e.status || "")}</em></div>${nativeDetail(e)}`).join("") : '<p class="pg-sub">尚未收到会话事件。请从原对话发送第一条消息。</p>'}</div>
  </section></div>`;
  }
  function showRun(host, ctx, item2) {
    host.innerHTML = '<div class="pg-live-content" data-live-issue="' + esc(item2?.id || "") + '">' + runHTML(ctx, item2) + "</div>";
  }
  function renderRefresh(host, ctx) {
    updateSignal(host, ctx);
    refreshReplyRuns(host, ctx);
    const live = ctx.live();
    host.querySelectorAll("[data-session-count]").forEach((el) => el.textContent = live.sessions.filter((x) => x.running).length + " 个会话运行中");
    const panel2 = host.querySelector(".pg-live-content");
    if (panel2 && !panel2.contains(document.activeElement)) {
      const y = panel2.querySelector(".pg-timeline")?.scrollTop || 0;
      panel2.innerHTML = runHTML(ctx, ctx.get(panel2.dataset.liveIssue));
      const list = panel2.querySelector(".pg-timeline");
      if (list) list.scrollTop = y;
    }
  }
  function todos(host, ctx) {
    const { state, ui } = ctx;
    const tab = ui.todos?.tab || "pending";
    const summary = getRelaySummary(state);
    const list = state.items.filter((r) => r.health === "attention");
    const waits = state.items.filter((r) => r.health === "waiting");
    host.innerHTML = `<div class="pg-row pg-wrap pg-todo-bar">${seg([["pending", "待我处理 " + list.length, "todos"], ["waiting", "等待协作 " + waits.length, "clock"], ["relay", "私聊协作" + (summary.pending ? " " + summary.pending : ""), "chat"], ["history", "本地动态", "log"]], tab, "todo-tab")}</div><div data-todo-body></div>`;
    const sub = host.querySelector("[data-todo-body]");
    if (tab === "relay") return renderRelay(sub, ctx);
    if (tab === "history") {
      sub.innerHTML = state.activities.length ? state.activities.map((a) => `<button class="pg-activity" data-issue="${esc(a.id)}"><span>${esc(a.id)}</span><strong>${esc(a.title)}</strong><span>${esc(a.note)}</span></button>`).join("") : '<div class="pg-empty pg-card">还没有处理记录</div>';
      return;
    }
    const data = tab === "pending" ? list : waits;
    sub.innerHTML = `<section class="pg-card pg-todo-list"><h3>${tab === "pending" ? "需要你决定" : "等待同事或外部证据"}</h3>${data.map(line).join("") || '<div class="pg-empty">当前没有待办</div>'}</section>
 <div class="pg-card pg-collab"><div><h3>${icon("chat", 18)} 私聊协作</h3><p>${summary.pending ? summary.pending + " 条需要本人核对" : "两个需求发给同一位同事，模拟回复归属与去重。"} 对内汇报只显示在本机。</p></div>${action("relay", "打开演练", "arrow")}</div>`;
  }
  function agent(host, ctx) {
    const { state, ui } = ctx;
    const data = ui.agent ??= { id: "", draft: "" };
    const matched = ctx.get(data.id);
    const summary = getRelaySummary(state);
    const sessions = rowsFor(ctx.live(), ctx);
    const lists = state.items.filter((r) => r.health === "attention");
    host.innerHTML = `<div class="pg-agent-wrap">
 <div class="pg-agent-title">${icon("agent", 28)}<h2>今天，有 ${lists.length} 件事需要你判断</h2></div>
 <div class="pg-agent-summary">${state.items.filter((x) => x.health === "waiting").length} 项等待协作　·　<span data-session-count></span>　·　${summary.pending} 条私聊待处理</div>
 <div class="pg-compose">
  <textarea id="pg-ask" aria-label="向 SuperAgent 提问" placeholder="说说你想做什么，或输入需求编号…" maxlength="4000">${esc(data.draft || "")}</textarea>
  <div class="pg-composer-tools pg-row pg-wrap">
   <select class="pg-input" id="pg-target" aria-label="目标会话"><option value="">自动识别需求</option>
    <option value="personal" ${data.id === "personal" ? "selected" : ""}>个人工作区</option>
    ${state.items.map((r) => `<option value="${esc(r.id)}" ${matched === r ? "selected" : ""}>${esc(r.id)} · ${esc(r.title)}</option>`).join("")}
   </select>
   <span class="pg-grow"></span><span class="pg-sub">本地演练模型</span>
   ${data.resume ? action("exitReply", "取消续接") : data.pin ? action("cancelPortal", "取消核对") : ""}
   ${action("submit", data.resume ? "确认发送到原会话" : "发送", "send", "primary")}
  </div>
 </div>
 <div class="pg-route" data-route></div>
 <div class="pg-asks">${data.resume || data.pin ? "" : ["汇报进度", "读取演练", "写入演练", "长回复", "查询最近流水线 PG-252"].map((x) => action("example", x, null, "", attrs(x))).join("")}</div>
 <section class="pg-two">
   <div class="pg-card pg-small-panel"><div class="pg-row"><h3>需要我处理</h3><span class="pg-grow"></span>${action("todos", "全部", "right", "quiet")}</div>${lists.slice(0, 4).map((r) => `<button type="button" data-issue="${esc(r.id)}"><span class="pg-code">${r.id}</span><b>${esc(r.next)}</b>${icon("right", 13)}</button>`).join("") || "<p>本机没有待决项。</p>"}</div>
   <div class="pg-card pg-small-panel"><div class="pg-row"><h3>最近对话</h3><span class="pg-grow"></span>${action("ops", "运行中心", "right", "quiet")}</div>${sessions.slice(0, 4).map((s) => `<button data-pg-action="openSession" data-val="${esc(s.id)}"><span class="pg-code">${esc(s.bound || "个人")}</span><b>${esc(s.title)}</b>${icon("right", 13)}</button>`).join("") || "<p>发送后，回复与审批会在官方对话中显示。这里只列本机已有会话。</p>"}
   </div>
 </section>
 <p class="pg-sub pg-explain">发送只进入本机 DSH。回复由本地规则生成，读写演练使用内存计数器，不会发给同事。</p>
 </div>`;
    const sel = host.querySelector("#pg-target"), ask = host.querySelector("#pg-ask");
    if (data.pin) {
      sel.disabled = true;
      ask.readOnly = true;
    }
    if (data.resume) {
      sel.value = data.resume.issueId;
      sel.disabled = true;
      ask.readOnly = true;
    }
    const target = () => {
      if (data.resume) {
        const ref2 = data.resume;
        const item2 = ctx.get(ref2.issueId);
        return item2 && sel.value === ref2.issueId && item2.version === ref2.version && item2.sessionId === ref2.sessionId && ask.value === data.draft && !data.assignment ? item2 : false;
      }
      const ids2 = ask.value.toUpperCase().match(/\b(?:PG|AR|SR)[-_]?[A-Z\d]+(?:[-_][A-Z\d]+)*\b/g) || [];
      const resolved = ids2.length ? resolveTeamAlias(state, ask.value) : "";
      if (sel.value === "personal") return null;
      if (sel.value) return ids2.length && resolved !== sel.value ? false : ctx.get(sel.value);
      if (ids2.length) return resolved ? ctx.get(resolved) : false;
      const candidates = state.items.filter((r) => ask.value.length >= 4 && ask.value.includes(r.title));
      if (candidates.length === 1) return candidates[0];
      return null;
    };
    function route() {
      const r = target(), c = recommend(ask.value + " " + (r?.title || ""), state)[0];
      if (data.resume) {
        const ref2 = data.resume;
        host.querySelector("[data-route]").innerHTML = r === false ? '<span class="pg-bad">绑定已变更，请取消续接并核对原会话</span>' : '<span data-reply-draft class="pg-pill">仅续接原会话</span> ' + esc(ref2.issueId + " " + ref2.version + " · 原问题 " + ref2.questionId + " · 回复 " + ref2.messageId + " · 会话 " + key(ref2.sessionId));
        host.querySelector("[data-pg-action=submit]").disabled = r === false;
        return;
      }
      if (data.id !== sel.value) delete data.assignment;
      data.draft = ask.value;
      data.id = sel.value;
      host.querySelector("[data-route]").innerHTML = r === false ? `<span class="pg-bad">需求编号不唯一或不存在，请明确选择目标</span>` : `<div class="pg-row pg-wrap">${icon("branch", 14)} <b>${r ? esc(r.id + " · " + r.title) : "个人工作区"}</b><span>${(r ? r.sessionId : state.personal) ? "继续原会话" : "发送时创建独立会话"}</span>
   ${c ? action("case-ref", "参考 " + c.id, "book", "quiet", attrs(c.id)) : ""}</div>`;
      if (data.pin && r !== false) {
        host.querySelector("[data-route]").innerHTML = '<span class="pg-pill">仅核对原生标签</span> ' + esc(data.id + " · 实例 " + data.pin.instanceId.slice(0, 8)) + "　关闭或重开后请重新发起";
      }
      if (data.assignment && r !== false) {
        const card2 = state.studio?.cards?.find((c2) => c2.id === data.assignment);
        host.querySelector("[data-route]").innerHTML = '<span class="pg-pill">模拟接收方</span> ' + esc(sel.value) + " · " + (card2?.receiverSessionId ? "回到接收方原会话" : "发送时建立独立接收会话") + '　<button type="button" class="pg-btn quiet" data-pg-action="exitHandoff">退出接收方</button>';
      }
      host.querySelector("[data-pg-action=submit]").disabled = r === false || !ask.value.trim();
    }
    ask.oninput = sel.onchange = route;
    route();
    renderRefresh(host, ctx);
    host.querySelectorAll("[data-pg-action=example]").forEach((b) => b.onclick = () => {
      ask.value = b.dataset.val;
      route();
      ask.focus();
    });
    function send() {
      const r = target();
      if (r === false || !ask.value.trim()) return;
      void ctx.start(r?.id || "", ask.value.trim(), data.assignment, data.resume, data.pin);
    }
    host.querySelector("[data-pg-action=submit]").onclick = send;
    ask.onkeydown = (e) => {
      if (!data.resume && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send();
      }
    };
  }
  function sections(host, ctx, key2) {
    const tools = key2 === "studio";
    const tab = tools ? ctx.ui.studioSection || "prototype" : ctx.ui.portalSection || "library";
    const menu = tools ? [["prototype", "产品需求与交接", "studio"], ["designer", "AI 卡片设计", "layers"], ["transfer", "双端联调", "branch"]] : [["library", "门户库 · 多标签", "grid"], ["native", "原生门户", "monitor"], ["devices", "鸿蒙设备与自动化", "phone"]];
    host.innerHTML = `<div class="pg-subnav">${seg(menu, tab, tools ? "studioSection" : "portalSection")}</div><div data-section="${tab}"></div>`;
    const body = host.querySelector("[data-section]");
    const view = { prototype: renderStudio, designer: renderDesigner, library: renderPortals, native: ctx.nativePortals.mount, devices: renderDevices, transfer: renderTransfer }[tab];
    view(body, ctx);
  }
  function showPage(host, ctx, key2) {
    const { ui, state } = ctx;
    const busy = ui.issue || ui.layer;
    const actions2 = key2 === "overview" ? action("import", "导入需求", "download") + action("new-request", "新建需求", "plus", "primary") : key2 === "agent" ? action("openDsh", "原生对话", "chat") : key2 === "todos" ? action("create", "创建 Issue", "plus", "primary") : "";
    const n = state.items.length;
    host.innerHTML = `<div class="pg-shell" ${busy ? "inert" : ""}>
  <header class="pg-top"><div class="pg-brand">${icon("brand", 20)}</div><b>BotGo</b><span class="pg-slash">/</span><span>${esc(pages[key2])}</span><div class="pg-grow"></div>
   ${ctx.account ? '<div class="pg-account-tools">' : ""}
   <button class="pg-btn quiet pg-signal" data-pg-action="brief" title="专属汇报">${icon("agent", 15)}<span data-signal>向我汇报</span></button>
   <button type="button" class="pg-connect" data-pg-action="connections" title="查看插件连接" aria-label="查看插件连接"><i></i><span data-pg-live>本机启动中</span></button>
   ${ctx.account ? `<button type="button" class="pg-btn pg-account-button" data-pg-account="details" aria-haspopup="dialog" title="账号详情">${ctx.account.badge()}</button>` : ""}
   <span class="pg-pill pg-env">合成演练</span>${tool("help", "工作台说明", "help")}${ctx.account ? "</div>" : ""}</header>
  <div class="pg-content pg-surface-${key2}"><div class="pg-inner">
    <div class="pg-heading"><div><h1>${esc(pages[key2])}</h1><p>${esc(subtitle[key2])}</p></div>
    <div class="pg-grow"></div><div class="pg-row pg-wrap">${actions2}</div></div>
    <div class="pg-page"></div>
    <div class="pg-status"><span>${n} 条需求 · 独立工作区</span><span data-pg-save></span><span>${ctx.account ? "BotGo UAT 0.3.0　·　" : ""}DSH 0.4.0-alpha.1</span></div>
  </div></div>
 </div>${ui.issue ? drawer(ctx) : ["brief", "connections"].includes(ui.layer) ? reportDialog(ctx) : modal(ctx)}<div class="pg-toast" data-pg-toast hidden role="status"></div>`;
    if (ctx.account) host.querySelector('[data-pg-account="details"]').onclick = ctx.account.open;
    const page = host.querySelector(".pg-page");
    const mounts = { overview: board, agent, todos, portals: sections, studio: sections, cases: renderCases, ops: renderOps };
    mounts[key2](page, ctx, key2);
    fillDrawer(host, ctx);
    updateSignal(host, ctx);
    host.onclick = async (e) => {
      const n2 = e.target.closest("[data-pg-action],[data-issue]");
      if (!n2 || !host.contains(n2)) return;
      if (n2.dataset.issue) {
        ctx.issue(n2.dataset.issue);
        return;
      }
      const a = n2.dataset.pgAction, v = n2.dataset.val;
      if (["example", "submit"].includes(a)) return;
      if (a === "studioSection" || a === "portalSection") {
        ui[a] = v;
        ctx.render();
        host.querySelector(".pg-content").scrollTop = 0;
        return;
      }
      if (a === "brief") {
        ui.layer = "brief";
        ctx.render();
        void ctx.refresh();
        return;
      }
      if (a === "connections") {
        ui.capabilities = null;
        ui.layer = "connections";
        ctx.render();
        try {
          ui.capabilities = await ctx.connectors();
        } catch {
          ui.capabilities = { failed: true };
        }
        if (ui.layer === "connections") ctx.render();
        return;
      }
      if (a === "runs") {
        ctx.go("ops", { tab: "sessions" });
        return;
      }
      if (a === "askReport") {
        ctx.go("agent", { id: "personal", draft: v });
        return;
      }
      if (a === "designer") {
        ui.studioSection = "designer";
        ui.designer = { id: v };
        ctx.go("studio");
        return;
      }
      if (a === "team") {
        ui.team = { id: v };
        ctx.go("ops", { tab: "team" });
        return;
      }
      if (a === "tab") {
        ui.issueTab = v;
        ctx.render();
        const c = host.querySelector(".pg-drawer-scroll");
        if (c) c.scrollTop = 0;
        return;
      }
      if (a === "cancelPortal") {
        ui.agent = { id: ui.agent.id, draft: "" };
        ctx.render();
        return;
      }
      if (a === "exitReply") {
        ui.agent = { id: "", draft: "" };
        ctx.go("todos", { tab: "relay" });
        return;
      }
      if (a === "exitHandoff") {
        ui.agent = { id: ui.agent.id, draft: "" };
        ctx.render();
        return;
      }
      if (a === "view") {
        ui.view = v;
        ctx.render();
        return;
      }
      if (a === "clear") {
        ui.filter = {};
        ctx.render();
        return;
      }
      if (a === "wide") {
        ui.wide = !ui.wide;
        ctx.render();
        return;
      }
      if (a === "dismiss") {
        ui.issue = null;
        ui.layer = null;
        ctx.render();
        return;
      }
      if (a === "import" || a === "create" || a === "help") {
        ui.layer = a;
        ctx.render();
        host.querySelector(".pg-modal input")?.focus();
        return;
      }
      if (a === "new-request") {
        ctx.go("studio", { id: "PG-251", createRequested: true });
        return;
      }
      if (a === "todo-tab") {
        ctx.go("todos", { tab: v });
        return;
      }
      if (a === "relay") {
        ctx.go("todos", { tab: "relay" });
        return;
      }
      if (a === "resolve") {
        const r = ctx.get(v);
        if (r?.id !== "PG-247" || r.health !== "attention") return;
        r.health = "active";
        r.next = "券包折叠方案 · 等待端云排期";
        addNote(state, r, "选择券包折叠，保留优惠合计。");
        ctx.save();
        ctx.render();
        return;
      }
      if (a === "tree") {
        ctx.go("cases", { tab: "tree", issueId: v });
        return;
      }
      if (a === "case-ref") {
        ctx.go("cases", { tab: "library", id: v });
        return;
      }
      if (a === "to-studio") {
        ctx.go("studio", { id: v, tab: "preview" });
        return;
      }
      if (a === "openDsh") {
        ctx.openDsh();
        return;
      }
      if (a === "chat") {
        await ctx.chat(v);
        return;
      }
      if (a === "openSession") {
        ui.layer = null;
        ui.issue = null;
        ctx.openDsh(v);
        return;
      }
      if (a === "selectRun") {
        ui.liveId = v;
        ui.traceDetail = null;
        ctx.render();
        try {
          const rows = await ctx.getTrace(v);
          if (ui.liveId === v && host.isConnected && host.dataset.pgApp === key2) {
            ui.traceDetail = { id: v, rows: rows.trace };
            renderRefresh(host, ctx);
          }
        } catch {
          ctx.toast("详细回执暂不可用，保留已收到的事件");
        }
        return;
      }
      if (a === "refreshRun") {
        try {
          const rows = await ctx.getTrace(v);
          ui.traceDetail = { id: v, rows: rows.trace };
          ctx.render();
        } catch {
          ctx.toast("读取本机轨迹失败，已保留当前记录");
        }
        return;
      }
      if (pages[a]) ctx.go(a);
    };
    host.onsubmit = (e) => {
      if (!e.target.dataset.pgForm) return;
      e.preventDefault();
      submit(e.target, ctx);
    };
    if (key2 === "studio" && ui.studio?.createRequested) {
      delete ui.studio.createRequested;
      page.querySelector('[data-std="new"]')?.click();
    }
  }

  // ui/account/WindowSession.ts
  var commands = {
    read: "paymentgo.auth.read",
    login: "paymentgo.auth.login",
    refresh: "paymentgo.auth.refresh",
    cancel: "paymentgo.auth.cancel",
    logout: "paymentgo.auth.logout"
  };
  var fields5 = ["type", "revision", "phase", "accountId", "displayName", "reason"];
  var reasons = /* @__PURE__ */ new Set([
    "start_failed",
    "login_expired",
    "login_unconfirmed",
    "session_expired",
    "session_revoked",
    "account_changed",
    "refresh_unconfirmed",
    "revoke_unconfirmed"
  ]);
  function parseSnapshot(input2) {
    if (typeof input2 !== "object" || !input2 || Array.isArray(input2)) return null;
    const proto = Object.getPrototypeOf(input2);
    if (proto !== null && proto !== Object.prototype) return null;
    if (Reflect.ownKeys(input2).length !== fields5.length) return null;
    for (const name of fields5) {
      const descriptor = Object.getOwnPropertyDescriptor(input2, name);
      if (!descriptor || !("value" in descriptor)) return null;
    }
    const { type, revision, phase, accountId, displayName, reason: code2 } = input2;
    if (type !== "paymentgo.auth.snapshot" || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0 || code2 !== null && typeof code2 !== "string") return null;
    const reason = code2 === null || reasons.has(code2) ? code2 : "unknown";
    if (phase === "signedIn") {
      if (typeof accountId !== "string" || !accountId.trim() || accountId.length > 256 || typeof displayName !== "string" || !displayName.trim() || displayName.length > 256) return null;
      return Object.freeze({ type, revision, phase, accountId, displayName, reason });
    }
    if (phase !== "signedOut" && phase !== "waiting" && phase !== "exchanging" && phase !== "failed") return null;
    if (accountId !== null || displayName !== null) return null;
    return Object.freeze({ type, revision, phase, accountId, displayName, reason });
  }
  var windows = /* @__PURE__ */ new WeakMap();
  function windowSession(port) {
    const active = windows.get(port);
    if (active) return active;
    let snapshot4 = null;
    let lastRevision = -1;
    let pending = null;
    let waitingForSignOut = false;
    let disposed = false;
    let generation = new AbortController();
    const subscribers = /* @__PURE__ */ new Map();
    function publish(next) {
      const previous = generation;
      generation = new AbortController();
      snapshot4 = next;
      previous.abort();
      for (const notify of [...subscribers.keys()]) {
        if (subscribers.has(notify)) notify();
      }
    }
    const receive2 = (event) => {
      if (disposed) return;
      const next = parseSnapshot(event.data);
      if (!next || next.revision <= lastRevision) return;
      lastRevision = next.revision;
      if (waitingForSignOut && next.phase !== "signedOut") return;
      waitingForSignOut = false;
      pending = null;
      publish(next);
    };
    function request2(action3) {
      if (disposed || pending || waitingForSignOut) return false;
      if (action3 === "refresh" ? snapshot4?.phase !== "signedIn" : snapshot4?.phase !== "signedOut" && snapshot4?.phase !== "failed") return false;
      pending = action3;
      try {
        port.postMessage(commands[action3]);
      } catch (error) {
        pending = null;
        throw error;
      }
      return true;
    }
    function end(command) {
      if (disposed || waitingForSignOut) return false;
      if (command === commands.cancel) {
        if (snapshot4?.phase !== "waiting" && snapshot4?.phase !== "exchanging") return false;
      } else if (snapshot4?.phase !== "signedIn") return false;
      waitingForSignOut = true;
      pending = null;
      try {
        publish(null);
      } finally {
        port.postMessage(command);
      }
      return true;
    }
    const session = {
      getSnapshot: () => snapshot4,
      subscribe(notify) {
        if (disposed) throw new Error("session_disposed");
        subscribers.set(notify, (subscribers.get(notify) ?? 0) + 1);
        let subscribed = true;
        return () => {
          if (!subscribed) return;
          subscribed = false;
          const remaining = (subscribers.get(notify) ?? 0) - 1;
          if (remaining > 0) subscribers.set(notify, remaining);
          else subscribers.delete(notify);
        };
      },
      pending: () => pending,
      login: () => request2("login"),
      refresh: () => request2("refresh"),
      cancel: () => end(commands.cancel),
      logout: () => end(commands.logout),
      async run(load, commit, onError) {
        const current = snapshot4;
        if (disposed || current?.phase !== "signedIn") return "ignored";
        const { signal } = generation;
        const isCurrent = () => !disposed && !signal.aborted && snapshot4 === current;
        let data;
        try {
          data = await load({ accountId: current.accountId, revision: current.revision, signal });
        } catch (error) {
          if (!isCurrent()) return "ignored";
          if (!onError) throw error;
          onError(error);
          return "failed";
        }
        if (!isCurrent()) return "ignored";
        commit(data);
        return "applied";
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        pending = null;
        windows.delete(port);
        port.removeEventListener("message", receive2);
        publish(null);
        subscribers.clear();
      }
    };
    windows.set(port, session);
    try {
      port.addEventListener("message", receive2);
      port.postMessage(commands.read);
    } catch (error) {
      session.dispose();
      throw error;
    }
    return session;
  }

  // ui/account/desk.mjs
  var notices2 = {
    start_failed: "无法打开登录页，请重试",
    login_expired: "登录已超时，请重新登录",
    login_unconfirmed: "未能确认身份，请重新登录",
    session_expired: "登录已过期，请重新登录",
    session_revoked: "登录已失效，请重新登录",
    account_changed: "账号已变更，请重新登录",
    revoke_unconfirmed: "已在本机退出，服务端撤销待确认"
  };
  var disconnected = "连接中断，请重新加载窗口核实";
  function gate(session) {
    const snapshot4 = session?.getSnapshot();
    const waiting = snapshot4?.phase === "waiting" || snapshot4?.phase === "exchanging";
    const pending = session?.pending() === "login";
    let message = "正在核对会话…";
    if (!session) message = disconnected;
    else if (pending) message = "正在启动登录…";
    else if (waiting) message = snapshot4.phase === "waiting" ? "请在登录页完成验证" : "正在核验登录信息…";
    else if (snapshot4) message = notices2[snapshot4.reason] || (snapshot4.phase === "failed" ? "登录失败，请重试" : "请登录 BotGo");
    const action3 = waiting ? '<button class="pg-btn" data-pg-account="cancel">取消登录</button>' : snapshot4 && !pending ? '<button class="pg-btn primary" data-pg-account="login">登录</button>' : "";
    return `<div class="pg-account-gate">${icon("shield", 24)}<p role="status" data-pg-account-status>${message}</p>${action3}</div>`;
  }
  function identity(snapshot4) {
    const warning = snapshot4.reason !== null;
    return `${icon(warning ? "alert" : "shield", 16)}<bdi data-pg-account-name${warning ? " data-pg-account-warning" : ""}>${esc(snapshot4.displayName)}</bdi>${icon("down", 14)}`;
  }
  function drawDetails(dialog, session, confirm) {
    const snapshot4 = session.getSnapshot();
    const refreshing = session.pending() === "refresh";
    const warning = snapshot4.reason !== null;
    const status5 = refreshing ? "正在核验本人…" : warning ? "本次核验未完成，当前登录仍有效。请稍后重试" : "已核验本人";
    const actions2 = confirm ? `<button class="pg-btn" data-pg-account="cancel-logout">取消</button>
       <button class="pg-btn pg-account-confirm" data-pg-account="confirm-logout">确认退出</button>` : `<button class="pg-btn" data-pg-account="logout">退出登录</button>
       <button class="pg-btn primary" data-pg-account="refresh" ${refreshing ? "disabled" : ""}>${icon("refresh", 15)}核验本人</button>`;
    dialog.innerHTML = `<section>
    <div class="pg-row"><h2>${confirm ? "退出当前账号？" : "账号详情"}</h2><span class="pg-grow"></span>
      <button class="pg-btn quiet pg-ico" data-pg-account="close" aria-label="关闭账号详情" title="关闭">${icon("close")}</button></div>
    <dl><dt>姓名</dt><dd><bdi>${esc(snapshot4.displayName)}</bdi></dd>
      <dt>账号</dt><dd class="pg-code"><bdi data-pg-account-id>${esc(snapshot4.accountId)}</bdi></dd></dl>
    ${confirm ? '<p class="pg-sub">退出后将关闭当前工作台，正在运行的任务可能中断。请先保存更改。</p>' : `<p role="status" tabindex="-1" data-pg-account-status class="${warning ? "pg-account-warning" : ""}">${status5}</p>`}
    <div class="pg-row pg-wrap">${actions2}</div>
  </section>`;
    if (dialog.open) dialog.querySelector(confirm ? '[data-pg-account="cancel-logout"]' : refreshing ? "[data-pg-account-status]" : '[data-pg-account="refresh"]').focus();
  }
  function createWindowDesk(win, createDesk) {
    if (win.__paymentGoAccountRequired !== true) return createDesk();
    let session, unsubscribe, desk, subject, host, page, detach, dialog, confirming = false;
    if (win.top === win && win.chrome?.webview) {
      try {
        session = windowSession(win.chrome.webview);
      } catch (error) {
        session = null;
      }
    }
    function close() {
      dialog?.close();
      dialog?.remove();
      dialog = null;
      confirming = false;
    }
    function clearPage() {
      close();
      detach?.();
      detach = null;
      if (!host) return;
      host.onclick = host.onsubmit = null;
      host.replaceChildren();
      delete host.dataset.pgApp;
      delete host.dataset.pgAccountPhase;
      delete host.dataset.pgAccountRevision;
    }
    function disconnect() {
      unsubscribe?.();
      unsubscribe = null;
      session?.dispose();
      session = null;
    }
    function send(command) {
      try {
        session[command]();
      } catch (error) {
        disconnect();
      }
      sync();
    }
    function open() {
      if (!host || dialog || session?.getSnapshot()?.phase !== "signedIn") return;
      const current = host.ownerDocument.createElement("dialog");
      dialog = current;
      current.className = "pg-account-dialog";
      current.setAttribute("aria-label", "账号详情");
      current.setAttribute("aria-modal", "true");
      current.onclose = () => {
        if (dialog === current) close();
      };
      current.onclick = (event) => {
        if (dialog !== current) return;
        if (event.target === current) return close();
        switch (event.target.closest("[data-pg-account]")?.dataset.pgAccount) {
          case "close":
            return close();
          case "refresh":
            return send("refresh");
          case "confirm-logout":
            if (confirming) send("logout");
            return;
          case "logout":
            confirming = true;
            break;
          case "cancel-logout":
            confirming = false;
            break;
          default:
            return;
        }
        drawDetails(current, session, confirming);
      };
      host.append(current);
      drawDetails(current, session, false);
      current.showModal();
    }
    function sync() {
      const next = session?.getSnapshot();
      const signedIn = next?.phase === "signedIn";
      if (desk && (!signedIn || subject !== next.accountId)) {
        clearPage();
        desk.stop();
        desk = subject = null;
      }
      if (signedIn && !desk) {
        subject = next.accountId;
        desk = createDesk({ run: session.run, open, badge: () => identity(session.getSnapshot()) });
      }
      if (!host) return;
      host.dataset.pgAccountPhase = next?.phase ?? (session ? "checking" : "unavailable");
      if (next) host.dataset.pgAccountRevision = String(next.revision);
      else delete host.dataset.pgAccountRevision;
      if (!desk) {
        host.innerHTML = gate(session);
        host.onclick = (event) => {
          const action3 = event.target.closest("[data-pg-account]")?.dataset.pgAccount;
          if (action3 === "login" || action3 === "cancel") send(action3);
        };
        return;
      }
      if (!detach) {
        host.onclick = null;
        detach = desk.mount(host, page);
      } else {
        const badge = host.querySelector('[data-pg-account="details"]');
        if (badge) badge.innerHTML = identity(next);
        if (dialog) drawDetails(dialog, session, confirming);
      }
    }
    unsubscribe = session?.subscribe(sync);
    sync();
    return {
      mount(el, key2) {
        clearPage();
        host = el;
        page = key2;
        sync();
        return () => {
          if (host !== el) return;
          clearPage();
          host = null;
        };
      },
      stop() {
        clearPage();
        host = null;
        desk?.stop();
        desk = subject = null;
        disconnect();
      }
    };
  }

  // ui/account/account.css
  var account_default = ".pg-scope .pg-account-gate{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:safe center;gap:14px;padding:22px;overflow:auto;text-align:center}\n.pg-account-gate svg,.pg-account-dialog [role=status]{color:var(--teal)}\n.pg-top:has(.pg-account-button){height:auto;min-height:54px;row-gap:4px;flex-wrap:wrap;padding-block:6px}\n.pg-account-tools{display:flex;align-items:center;gap:inherit;margin-inline-start:auto;flex-wrap:wrap;justify-content:flex-end}\n.pg-scope .pg-top .pg-account-button{padding:0 8px;min-width:0;min-height:30px;background:var(--soft);border-color:transparent;color:var(--teal)}\n.pg-scope .pg-account-button:has([data-pg-account-warning]){background:var(--warnbg);color:var(--amber)}\n.pg-account-button bdi{min-width:0;max-width:clamp(4em,12cqi,12em);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}\n.pg-scope .pg-account-dialog{margin:auto;padding:0;max-height:calc(100dvh - 32px);width:min(372px,100vw - 32px);border-radius:14px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font:inherit;box-shadow:0 12px 48px #0002;overflow:auto}\n.pg-account-dialog::backdrop{background:#0b1d3559}\n.pg-account-dialog section{padding:20px;display:grid;gap:18px;grid-template-columns:minmax(0,1fr)}\n.pg-account-dialog h2{font-weight:500;font-size:18px;line-height:1.4}\n.pg-account-dialog dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 16px;margin:0;align-items:baseline}\n.pg-account-dialog dt,.pg-account-dialog p{font-size:13px}\n.pg-account-dialog dt{color:var(--sub)}\n.pg-account-dialog dd{overflow-wrap:anywhere;margin:0}\n.pg-account-dialog [role=status].pg-account-warning{color:var(--amber)}\n.pg-account-dialog .pg-row:last-child{justify-content:flex-end}\n.pg-scope .pg-account-dialog .pg-account-confirm{color:var(--paper);background:var(--red);border-color:var(--red)}\n@container pg (max-width:775px){\n .pg-account-tools .pg-connect span{display:none}\n}\n@container pg (max-width:645px){\n .pg-top:has(.pg-account-button){min-height:46px}\n}\n@container pg (max-width:560px){\n .pg-top:has(.pg-account-button) .pg-slash,.pg-top:has(.pg-account-button) .pg-slash+span{display:none}\n .pg-account-tools{gap:4px}\n}\n";

  // ui/base.css
  var base_default = `/* PaymentGo surfaces are mounted only in their registered global panel. */
.pg-scope{
 --ink:#192a40;--sub:#50667b;--muted:#657890;--teal:#0c6b81;--soft:#e3f1f5;--line:#dce3e6;--paper:#fff;--canvas:#f7f9fa;--amber:#935209;--red:#ae3c34;--green:#14765f;
 --rule:#edf0f1;--tint:#faf9f5;--warnbg:#fff8e9;--hotline:#edcf98;--cool:#fafcfe;
 --mono:'Cascadia Mono',Consolas,'SFMono-Regular',monospace;--serif:'Songti SC','STSong','SimSun','Noto Serif CJK SC',serif;
 width:100%;height:100%;min-width:0;min-height:0;position:relative;isolation:isolate;display:flex;flex:1;flex-direction:column;container:pg / inline-size;overflow:hidden;
 font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif;letter-spacing:0;color:var(--ink);text-align:left;background:var(--paper);color-scheme:light;
}
html[data-theme="dark"] .pg-scope, html.dark .pg-scope, .pg-scope[data-pg-tone=dark]{
 --ink:#e3e8f1;--sub:#c4cedb;--muted:#a4b2c0;--line:#374650;--paper:#202932;--tint:#242c33;--canvas:#192128;--teal:#7ecae1;--soft:#253f49;--green:#78d6bb;--amber:#f4c585;--red:#ffa6a1;--warnbg:#372f22;--hotline:#725737;--cool:#1e2931;--rule:#313e49;color-scheme:dark;
}
.pg-scope *{box-sizing:border-box}
.pg-scope :where(h1,h2,h3,h4,h5,p){margin:0;color:inherit}
.pg-scope :where(button,select,textarea,input){font:inherit;color:inherit;letter-spacing:inherit}
.pg-scope :where(button){cursor:pointer;background:transparent;border:0;padding:0;text-align:inherit;line-height:inherit}
.pg-scope input[type=checkbox]{width:15px;height:15px;accent-color:var(--teal)}
.pg-scope button:disabled{opacity:.5;cursor:not-allowed}
.pg-scope :where(button,summary,select,input,textarea,a):focus-visible{outline:2px solid var(--teal);outline-offset:2px}
.pg-scope svg{flex-shrink:0;display:inline-block;vertical-align:middle}
.pg-scope :where([hidden]){display:none!important}
.pg-scope *{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--sub) 26%,transparent) transparent}
.pg-shell{min-width:0;min-height:0;height:100%;width:100%;display:flex;flex-direction:column}
.pg-top,.pg-heading,.pg-row,.pg-line,.pg-controls,.pg-connect,.pg-status,.pg-foot,.pg-bottom,.pg-steps,.pg-criterion,.pg-tabs,.pg-asks{display:flex;align-items:center}
.pg-top{flex-shrink:0;height:54px;gap:10px;padding:0 22px;border-bottom:1px solid var(--line);font-size:13px;color:var(--sub);background:var(--paper)}
.pg-top b{font-size:15px;font-weight:650;color:var(--ink);letter-spacing:-.45px}
.pg-brand{height:25px;width:25px;background:#1e547d;color:#fff;display:grid;place-items:center;border-radius:8px}
.pg-brand svg{stroke-width:2.85}
.pg-slash{font:15px var(--mono);opacity:.45;padding:0 2px}
.pg-connect{gap:7px;color:var(--sub);font-size:12px;margin-right:3px}
.pg-connect i{width:7px;height:7px;background:var(--green);border-radius:50%}
.pg-connect:has(.pg-off) i{background:var(--amber)}
.pg-row{gap:8px;min-width:0}.pg-grow{flex:1}.pg-wrap{flex-wrap:wrap}
.pg-content{min-height:0;min-width:0;flex:1;overflow:auto;overscroll-behavior:contain;background:var(--canvas)}
.pg-surface-overview{background-color:var(--tint);background-image:linear-gradient(90deg,color-mix(in srgb,var(--sub) 4%,transparent) 1px,transparent 1px),linear-gradient(color-mix(in srgb,var(--sub) 4%,transparent) 1px,transparent 1px);background-size:28px 28px}
.pg-inner{max-width:1800px;margin-inline:auto;min-height:100%;display:flex;flex-direction:column;gap:19px;padding:24px clamp(17px,2.2cqi,38px) 16px}
.pg-heading{gap:12px;flex-wrap:wrap}
.pg-heading h1{font-family:var(--serif);font-size:30px;font-weight:680;line-height:1.26;letter-spacing:-.7px;margin:0}
.pg-heading p{font-size:13px;color:var(--sub);margin-top:6px;line-height:1.55}
.pg-heading h1.pg-title-en{font-family:inherit;letter-spacing:-1.1px;font-weight:620;font-size:26px}
.pg-page{flex:1;min-width:0}
.pg-status{justify-content:space-between;color:var(--muted);font-size:12px;gap:12px;flex-wrap:wrap}
.pg-status span.pg-bad,.pg-bad{color:var(--red)}
.pg-scope .pg-input,.pg-search{background:var(--paper);padding:0 11px;font-size:13px;height:36px;border:1px solid var(--line);border-radius:8px;min-width:0;max-width:100%}
.pg-scope .pg-input:focus,.pg-search:focus-within{outline:2px solid color-mix(in srgb,var(--teal) 34%,transparent);outline-offset:0;border-color:var(--teal)}
.pg-scope select{cursor:pointer}
.pg-scope textarea.pg-input{height:auto;min-height:95px;resize:vertical;line-height:1.6;padding:10px 12px}
.pg-scope .pg-btn{padding:0 12px;display:inline-flex;min-height:34px;justify-content:center;align-items:center;gap:6px;font-size:13px;font-weight:500;color:var(--ink);background:var(--paper);border-radius:8px;border:1px solid var(--line);line-height:1.35;text-align:center;white-space:normal;max-width:100%}
.pg-scope .pg-btn:not(:disabled):hover{background:var(--soft);border-color:color-mix(in srgb,var(--teal) 34%,var(--line));color:var(--teal)}
.pg-scope .pg-btn.primary{background:#126e87;border-color:#126e87;color:#fff}
.pg-scope .pg-btn.primary:not(:disabled):hover{background:#0a5367;border-color:#0a5367;color:white}
.pg-scope .pg-btn.quiet{background:none;border-color:transparent;padding:0 6px;color:var(--teal)}
.pg-scope .pg-btn.pg-ico{padding:0;min-width:30px;flex:none;min-height:30px;color:var(--sub)}
.pg-scope .pg-btn:not(:disabled):active{transform:translateY(1px)}
.pg-pill,.pg-count,.pg-small-label{display:inline-flex;align-items:center;justify-content:center;font-size:12px;line-height:1.5;font-weight:500;padding:3px 7px;background:var(--soft);color:var(--teal);border-radius:6px}
.pg-env{color:var(--sub);background:var(--canvas);font-size:11.5px}
.pg-sub{font-size:13px;line-height:1.55;color:var(--sub)}
.pg-code{font:500 12.5px/1.5 var(--mono);color:var(--sub);overflow-wrap:anywhere}
.pg-card{background:var(--paper);border:1px solid var(--line);border-radius:12px;min-width:0}
.pg-count{color:var(--sub);background:color-mix(in srgb,var(--ink) 6%,var(--paper));min-width:21px;line-height:1.3}
.pg-band{display:grid;grid-template-columns:minmax(180px,.95fr) repeat(3,minmax(0,1.3fr));background:var(--paper);border:1px solid color-mix(in srgb,var(--line) 62%,#b6aea3);border-radius:15px;box-shadow:0 3px 10px #29364104;overflow:hidden;margin-bottom:18px}
.pg-counter,.pg-decision,.pg-clear-state{min-height:113px;padding:17px clamp(14px,1.5cqi,24px);display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:7px}
.pg-counter{background:linear-gradient(122deg,var(--soft),color-mix(in srgb,var(--paper) 70%,var(--soft)));color:var(--ink)}
.pg-counter div{display:flex;align-items:baseline;gap:7px;font-weight:590;font-size:14px;white-space:nowrap}
.pg-counter strong{font-family:Georgia,var(--serif);font-variant-numeric:lining-nums;color:var(--teal);font-size:42px;line-height:1;font-weight:400}
.pg-counter span{font-size:12px;color:var(--sub)}
.pg-decision{border-left:1px solid var(--line)!important;min-width:0;border-radius:0!important}
.pg-scope button.pg-decision{padding:15px clamp(14px,1.5cqi,24px)}
.pg-decision:hover{background:var(--warnbg)}
.pg-decision .pg-row{justify-content:space-between;line-height:1.25}
.pg-decision small{font:12px var(--mono);color:var(--muted)}
.pg-decision .pg-row span{font-size:12px;color:var(--amber);display:flex;gap:5px;align-items:center}
.pg-decision b,.pg-decision p,.pg-ticket .pg-bottom>span:first-child,.pg-record>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg-decision b{font-size:14.5px;font-weight:620}
.pg-decision p{color:var(--sub);font-size:12.5px;margin:0}
.pg-clear-state{grid-column:2/-1;align-items:center;flex-direction:row;color:var(--green)}
.pg-controls{gap:9px;flex-wrap:wrap;margin-bottom:16px}
.pg-search{display:flex;align-items:center;gap:8px;flex:1;max-width:315px;min-width:174px;color:var(--muted)}
.pg-search input{border:none!important;box-shadow:none!important;outline:none!important;background:none;flex:1;min-width:40px;color:var(--ink);padding:0;font-size:13px}
.pg-search kbd{font:12px var(--mono);background:var(--tint);border:1px solid var(--line);border-radius:5px;padding:2px 6px}
.pg-check{display:inline-flex;align-items:center;font-size:12.5px;color:var(--sub);gap:5px;cursor:pointer;min-height:34px}
.pg-total{font-size:12px;color:var(--muted);margin-left:auto;font-variant-numeric:tabular-nums}
.pg-seg{display:inline-flex;align-items:stretch;flex-wrap:wrap;gap:2px;padding:3px;background:color-mix(in srgb,var(--ink) 5%,var(--paper));border-radius:9px}
.pg-seg button{font-size:13px;color:var(--sub);padding:0 10px;min-height:29px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:7px}
.pg-seg button:hover{color:var(--teal)}
.pg-seg button[aria-pressed=true]{background:var(--paper);color:var(--ink);font-weight:590;box-shadow:0 1px 3px #29354517}
.pg-columns{display:grid;gap:12px;grid-template-columns:repeat(var(--columns),minmax(174px,1fr));align-items:start;overflow-x:auto;padding:2px 1px 15px}
.pg-col{display:flex;flex-direction:column;gap:10px;min-width:0;--dot:#6582ae}
.pg-step1{--dot:#9573b2}.pg-step2{--dot:#327ea5}.pg-step3{--dot:#bf8226}.pg-step4{--dot:#2e8870}
.pg-col-head{display:flex;gap:8px;align-items:center;line-height:24px;font-weight:590;font-size:13px;padding:0 4px}
.pg-col-head i,.pg-bottom>span:first-child::before{content:"";display:inline-block;width:8px;height:8px;background:var(--dot);border-radius:50%;flex:none}
.pg-col-head .pg-count{margin-left:auto}
.pg-scope .pg-ticket{display:flex;min-width:0;flex-direction:column;gap:10px;padding:13px 13px 11px;border:1px solid var(--line);border-radius:12px;background:var(--paper);box-shadow:0 1px 3px #25344a07;transition:background .14s,border-color .14s,box-shadow .14s}
.pg-scope .pg-attention{--signal:var(--amber);--point:#c1842f}
.pg-scope .pg-waiting{--signal:var(--red);--point:#d16f5f}
.pg-scope .pg-done{--signal:var(--green);--point:#68b5a0}
.pg-scope .pg-active{--signal:var(--sub);--point:#7da1b5}
.pg-ticket.pg-attention,.pg-ticket.pg-waiting{border-color:color-mix(in srgb,var(--point) 44%,var(--line));box-shadow:inset 3px 0 var(--point)}
.pg-ticket.pg-attention{background:color-mix(in srgb,var(--warnbg) 42%,var(--paper))}
.pg-scope .pg-ticket:hover,.pg-scope .pg-record:hover{border-color:var(--teal);background:color-mix(in srgb,var(--soft) 46%,var(--paper));box-shadow:0 3px 12px #1129340d}
.pg-line{width:100%;gap:6px;font-size:11px;color:var(--muted);min-height:18px}
.pg-line b{font:570 12px var(--mono);color:var(--sub);margin-right:auto}
.pg-line>span:not(.pg-av){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pg-ticket-title{height:43px;font-size:14px;line-height:1.5;font-weight:600;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pg-mini em,.pg-mini span:first-child{background:color-mix(in srgb,var(--ink) 4%,var(--paper));padding:1px 5px;font:11px var(--mono);line-height:1.45;border-radius:5px;border:1px solid var(--line);color:var(--sub);flex:none}
.pg-mini em{font-family:inherit;color:var(--teal);background:var(--soft);border-color:transparent}
.pg-av{background:#377967;color:white!important;width:21px;height:21px;display:inline-grid;place-items:center;border-radius:50%;font-size:11px;flex:none}
.pg-av.c1{background:#52669e}.pg-av.c2{background:#2e7192}.pg-av.c3{background:#8b5663}.pg-av.c4{background:#8b6a46}.pg-av.c5{background:#715a99}.pg-av.c6{background:#536275}
.pg-mini small{font-size:11px;white-space:nowrap}
.pg-bottom{width:100%;gap:7px;border-top:1px dashed var(--line);padding-top:9px;justify-content:space-between;color:var(--signal);font-size:11.5px}
.pg-bottom>span:first-child::before{background:var(--point);width:6px;height:6px;margin-right:5px;vertical-align:2px}
.pg-bars{display:flex;gap:2px;flex:none}
.pg-bars i{width:4px;height:10px;border-radius:2px;background:color-mix(in srgb,var(--line) 90%,var(--paper))}
.pg-bars i.lit{background:var(--point)}
.pg-placeholder{border:1px dashed var(--line);padding:26px 5px;text-align:center;font-size:13px;color:var(--muted);border-radius:10px}
.pg-records,.pg-group,.pg-small-panel,.pg-todo-list{padding:12px 18px;background:var(--paper);border:1px solid var(--line);border-radius:12px}
.pg-scope .pg-record{display:grid;grid-template-columns:75px 1fr 80px 85px minmax(120px,1fr) 20px;align-items:center;gap:12px;width:100%;text-align:left;padding:13px 10px;color:var(--sub);border:1px solid transparent;border-bottom-color:var(--rule);font-size:13px}
.pg-record .pg-state{color:var(--signal)}
.pg-record .pg-rec-title{font-weight:600;color:var(--ink)}
.pg-group+.pg-group,.pg-collab{margin-top:16px}
.pg-group h3,.pg-small-panel h3,.pg-todo-list h3,.pg-collab h3,.pg-run-info h3,.pg-section h3{font-size:15px;font-weight:600;margin:7px 0}
.pg-todo-bar{margin-bottom:15px}
.pg-collab,.pg-activity{padding:12px 19px 17px;display:flex;align-items:center;gap:12px;justify-content:space-between}
.pg-collab p{font-size:13px;color:var(--sub);margin:0}
.pg-scope .pg-activity{width:100%;text-align:left;background:var(--paper);padding:14px 18px;font-size:13px;border-bottom:1px solid var(--rule)}
.pg-activity strong{margin-right:auto}
.pg-activity span{color:var(--sub);max-width:45%;overflow-wrap:anywhere}
.pg-scope .pg-activity:hover{background:var(--soft)}
.pg-empty{display:flex;align-items:center;justify-content:center;flex-direction:column;padding:46px 22px;text-align:center;gap:12px;color:var(--sub)}
.pg-empty strong{color:var(--ink);font-size:16px}
.pg-scope .pg-loading{width:25px;height:25px;border:2px solid var(--line);border-top-color:var(--teal);border-radius:50%;margin:auto;animation:pg-spin .75s linear infinite}
@keyframes pg-spin{to{transform:rotate(1turn)}}
.pg-shade{position:absolute;inset:0;background:#1122344f;z-index:9}
.pg-modal,.pg-drawer{position:absolute;background:var(--paper);box-shadow:0 10px 40px #19283825;z-index:10;overflow:auto}
.pg-modal{top:50%;left:50%;transform:translate(-50%,-50%);max-height:92%;width:min(540px,94%);border:1px solid var(--line);border-radius:16px;padding:21px 24px}
.pg-modal h2{font-size:19px;font-weight:600}
.pg-drawer{inset:0 0 0 auto;width:min(770px,88%);display:flex;flex-direction:column;border-left:1px solid var(--line)}
.pg-drawer.pg-wide{width:100%}
.pg-drawer-head{padding:18px 24px 10px}
.pg-drawer-head h2{font:620 25px/1.4 var(--serif);margin:9px 0 10px;overflow-wrap:anywhere}
.pg-drawer-head small{font-size:12px;color:var(--muted)}
.pg-drawer-scroll{flex:1;overflow:auto;min-height:0;padding:0 24px 26px}
.pg-steps{margin-top:14px}
.pg-steps div{position:relative;width:20%;font-size:12px;color:var(--muted);border-top:2px solid var(--line);padding-top:11px}
.pg-steps div i{position:absolute;top:-5px;left:0;width:9px;height:9px;border-radius:50%;background:var(--line)}
.pg-steps div.current{color:var(--ink);border-color:var(--teal);font-weight:650}
.pg-steps div.passed{border-color:#87ab9c}.pg-steps div.passed i{background:#87ab9c}
.pg-steps div.current i{background:var(--teal);box-shadow:0 0 0 4px var(--soft)}
.pg-intervene{background:var(--warnbg);border:1px solid var(--hotline);border-radius:12px;color:var(--amber);padding:15px 17px;font-size:14px;margin:9px 0 12px}
.pg-intervene>.pg-row+.pg-row{margin-top:9px}
.pg-tabs{gap:18px;border-bottom:1px solid var(--line);overflow-x:auto;margin:9px 0 17px}
.pg-tabs button{height:42px;color:var(--sub);font-size:13px;white-space:nowrap;border-bottom:2px solid transparent}
.pg-tabs button[aria-pressed=true]{border-color:var(--teal);color:var(--teal);font-weight:620}
.pg-feature,.pg-tool-card,.pg-section{border:1px solid var(--line);border-radius:13px;padding:17px 19px;margin-bottom:13px}
.pg-feature{display:flex;align-items:center;justify-content:space-between;gap:18px;background:linear-gradient(120deg,var(--paper),color-mix(in srgb,var(--soft) 72%,var(--paper)));border-color:color-mix(in srgb,var(--green) 37%,var(--line))}
.pg-feature h3{font:600 21px/1.4 var(--serif);margin:7px 0}
.pg-feature p,.pg-tool-card p,.pg-info p{font-size:13px;color:var(--sub);line-height:1.7;margin:6px 0}
.pg-metric{min-width:102px;border-left:1px solid var(--line);display:grid;justify-items:center;padding-left:18px;color:var(--green);gap:2px}
.pg-metric b{font:400 22px/1.3 Georgia,var(--serif)}.pg-metric small{font-size:12px;color:var(--sub)}
.pg-tool-card{background:linear-gradient(145deg,color-mix(in srgb,var(--soft) 80%,var(--paper)),var(--paper))}
.pg-tool-card>.pg-row:first-child{color:var(--teal);font-size:15px}
.pg-tool-row{display:flex;gap:10px;padding:9px 12px;background:var(--paper);border:1px solid var(--line);border-radius:7px;font-size:13px;margin:6px 0}
.pg-tool-row b{min-width:75px;font-weight:560}
.pg-tool-row span{color:var(--sub)}
.pg-tool-card>.pg-row:last-child{margin-top:13px}
.pg-criterion{display:flex;align-items:baseline;gap:8px;padding:6px 0;font-size:13px;overflow-wrap:anywhere}
.pg-criterion svg{color:var(--muted)}
.pg-json{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.7 var(--mono);padding:15px;background:var(--canvas);border-radius:10px}
.pg-info p{margin:15px 0}
.pg-form{display:grid;gap:16px;margin-top:18px}
.pg-form label{display:grid;gap:6px;color:var(--sub);font-size:13px}
.pg-form .pg-input{width:100%}
.pg-cols2,.pg-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}
.pg-form .pg-import{display:flex;align-items:center;padding:10px;gap:12px;background:var(--canvas);border-radius:8px;cursor:pointer}
.pg-import b{font-size:14px;color:var(--ink)}
.pg-foot{justify-content:flex-end;gap:8px;flex-wrap:wrap}
.pg-toast{position:absolute;left:50%;bottom:32px;transform:translateX(-50%);max-width:88%;background:#192d3e;color:#fff;z-index:30;box-shadow:0 4px 22px #19283826;padding:9px 17px;font-size:13px;border-radius:9px}
.pg-agent-wrap{max-width:845px;margin:clamp(17px,7vh,95px) auto 20px}
.pg-agent-title{display:flex;align-items:center;justify-content:center;gap:12px;color:var(--teal)}
.pg-agent-title h2{font:600 28px/1.4 var(--serif);color:var(--ink)}
.pg-agent-summary{text-align:center;color:var(--sub);font-size:13px;margin:9px 0 24px}
.pg-compose{background:var(--paper);padding:15px 16px 12px;border:1px solid color-mix(in srgb,var(--teal) 30%,var(--line));box-shadow:0 5px 24px #2866720a;border-radius:17px}
.pg-compose:focus-within{border-color:var(--teal)}
.pg-compose textarea{min-width:0;width:100%;height:93px;line-height:1.65;font-size:16px;resize:vertical;outline:0;border:none;background:transparent;padding:4px}
.pg-compose select{max-width:46%!important;background:var(--canvas)!important}
.pg-route{margin:9px 3px;font-size:12px;color:var(--muted);min-height:35px}
.pg-route b{font-weight:600;color:var(--teal)}
.pg-asks{gap:8px;flex-wrap:wrap;margin:0 0 19px}
.pg-asks button.pg-btn{border-radius:15px;min-height:30px;font-size:12px;color:var(--sub)}
.pg-small-panel{padding:13px 16px}
.pg-small-panel>button{display:flex;gap:12px;width:100%;align-items:center;font-size:13px;padding:11px 0;border-top:1px solid var(--rule);text-align:left}
.pg-small-panel>button:hover{color:var(--teal)}
.pg-small-panel>button b{min-width:0;margin-right:auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:510}
.pg-small-panel .pg-code{flex:none}
.pg-small-panel p,.pg-explain{color:var(--muted);font-size:12.5px;margin:12px 0;line-height:1.65}
.pg-explain{text-align:center;margin-top:25px}
.pg-run-grid{display:grid;grid-template-columns:minmax(205px,30%) minmax(0,1fr);gap:12px}
.pg-run-grid.single{grid-template-columns:minmax(0,1fr)}
.pg-session-list{padding:7px}
.pg-run-hd{padding:9px 11px;font-weight:600}
.pg-session-list .pg-run-option{display:block;width:100%;background:var(--paper);border-radius:8px;padding:10px;text-align:left}
.pg-run-option div{display:flex;align-items:center;gap:6px;justify-content:space-between;font-size:13px}
.pg-run-option b{font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg-run-option span,.pg-run-option small{font-size:12px;color:var(--muted);flex:none}
.pg-session-list .pg-run-option[aria-pressed=true],.pg-session-list .pg-run-option:hover{background:var(--soft);color:var(--teal)}
.pg-run-info{padding:15px 16px}
.pg-timeline{max-height:485px;overflow:auto;margin-top:10px;border-top:1px solid var(--line)}
.pg-evt{display:grid;align-items:baseline;grid-template-columns:70px 90px 1fr auto;gap:8px;font-size:12.5px;padding:10px 3px;border-bottom:1px solid var(--rule)}
.pg-evt time,.pg-evt span{font:12px/1.5 var(--mono);color:var(--muted);overflow-wrap:anywhere}
.pg-evt em{font-style:normal;color:var(--sub);overflow-wrap:anywhere;max-width:120px}
.pg-evt b{font-weight:550}
@container pg (max-width:1100px){
 .pg-columns{gap:9px}.pg-scope .pg-ticket{padding:11px 10px}
 .pg-mini{gap:4px}.pg-controls{gap:7px}.pg-scope .pg-seg button{padding:0 8px}
 .pg-search{max-width:none}.pg-decision b{font-size:13px}.pg-counter strong{font-size:37px}
 .pg-top{padding:0 17px}.pg-counter{padding:12px}.pg-scope .pg-decision{padding:12px}
}
@container pg (max-width:925px){
 .pg-columns{grid-template-columns:repeat(var(--columns),minmax(197px,1fr))}
 .pg-band{grid-template-columns:repeat(2,minmax(0,1fr))}
 .pg-counter,.pg-scope .pg-decision{min-height:87px;padding:11px 15px;gap:4px}
 .pg-decision:nth-child(n+3){border-top:1px solid var(--line)}
 .pg-counter strong{font-size:32px}
 .pg-scope .pg-record{grid-template-columns:66px 1fr minmax(90px,.7fr) 76px}
 .pg-record .pg-state,.pg-record>svg{display:none}
 .pg-heading h1{font-size:25px}.pg-inner{padding:18px 15px;gap:16px}
 .pg-run-grid{display:flex;flex-direction:column}.pg-session-list{max-height:216px;overflow:auto}
}
@container pg (max-width:645px){
 .pg-top{gap:6px;padding:0 10px;height:46px;font-size:12px}.pg-top b{font-size:14px}
 .pg-top .pg-env,.pg-heading p{display:none}
 .pg-heading h1,.pg-agent-title h2{font-size:21px}
 .pg-heading{gap:5px}.pg-heading .pg-row{gap:5px}.pg-heading .pg-btn{padding:0 8px}
 .pg-inner{padding:14px 10px}.pg-search{min-width:130px}
 .pg-band{display:flex;flex-direction:column}.pg-scope .pg-counter,.pg-scope .pg-decision{min-height:0;flex-direction:row;justify-content:space-between;align-items:center;border-left:0!important;border-top:1px solid var(--line);padding:11px 13px}
 .pg-decision .pg-row{order:2;flex:none}.pg-decision p,.pg-decision small{display:none}
 .pg-drawer{width:100%}.pg-drawer-head{padding:12px 14px 5px}.pg-drawer-head h2{font-size:21px}
 .pg-drawer-scroll{padding:0 12px 17px}.pg-drawer-head small{display:none}
 .pg-tabs{gap:14px}.pg-two,.pg-cols2{grid-template-columns:minmax(0,1fr)}
 .pg-scope .pg-btn{font-size:12px}
 .pg-scope .pg-record{grid-template-columns:60px 1fr 72px;padding:11px 0;gap:5px}.pg-record>span:nth-child(3){display:none}
 .pg-evt{grid-template-columns:60px 74px 1fr}.pg-evt em{grid-column:3}
 .pg-feature{display:block}.pg-metric{display:none}
 .pg-collab{flex-direction:column;align-items:flex-start}
 .pg-compose select{max-width:80%!important}.pg-composer-tools .pg-sub{display:none}
 .pg-agent-wrap{margin:10px auto}
 .pg-drawer .pg-step{font-size:11px}
}
@media(prefers-reduced-motion:reduce){.pg-scope *{transition:none!important;animation:none!important}}
.pg-subnav{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:17px}
.pg-subnav .pg-seg{background:var(--canvas);border:1px solid var(--line)}
.pg-subnav .pg-seg button{min-height:31px}
.pg-subnav .pg-seg button[aria-pressed=true]{color:var(--teal)}
.pg-subnav+.pg-empty{min-height:160px}
.pg-scope .pg-seg button:focus-visible{outline-color:var(--teal)}
.pg-scope :where(button,input,textarea,select){font-family:inherit}
.pg-scope .pg-search:focus-within{outline:2px solid var(--teal);outline-offset:2px}
.pg-brief+.pg-toast{z-index:15}
`;

  // modules/native-portal.mjs
  var channel = "paymentgo.native.v1";
  var random = () => crypto.randomUUID().replaceAll("-", "");
  var labels5 = {
    NOT_READY: "页面尚未就绪。请刷新标签列表，必要时关闭后重新打开。",
    CLOSED: "标签已关闭。刷新列表可查看其余标签。",
    STALE: "该区域已重新绑定，请刷新标签列表。",
    SCOPE_MISMATCH: "工作区已变更，请重新核对身份和需求。",
    TAB_LIMIT: "最多保留 6 个原生页。请先关闭不再需要的标签。",
    UNAVAILABLE: "暂时无法连接 Windows 桌面程序。请保留当前窗口，稍后刷新标签列表。"
  };
  function createPortalClient(port, invalidated = () => {
  }) {
    const pending = /* @__PURE__ */ new Map();
    let stopped = false;
    const receive2 = ({ data }) => {
      if (data?.channel !== channel) return;
      if (data.invalidated) invalidated(data);
      else pending.get(data.id)?.(data);
    };
    port?.addEventListener("message", receive2);
    function request2(action3, fields6 = {}) {
      const id = random();
      return new Promise((resolve) => {
        const finish = (data) => {
          clearTimeout(timer);
          pending.delete(id);
          resolve(data);
        };
        const fail = () => finish({ ok: false, code: "UNAVAILABLE" });
        const timer = setTimeout(fail, action3 === "open" ? 33e3 : 4500);
        if (!port || stopped || pending.size >= 32) return fail();
        pending.set(id, finish);
        try {
          port.postMessage({ ...fields6, channel, action: action3, id });
        } catch (error) {
          fail();
        }
      });
    }
    return { request: request2, stop() {
      stopped = true;
      port?.removeEventListener("message", receive2);
      for (const finish of pending.values()) finish({ ok: false, code: "UNAVAILABLE" });
    } };
  }
  function leasePane(send, identity2, observe, error) {
    let retired = false, detach, lease;
    const release = () => send("release", { ...identity2, lease });
    void send("bind", identity2).then((reply2) => {
      if (!reply2.ok) {
        if (!retired) error(reply2.code);
        return;
      }
      lease = reply2.lease;
      if (retired) {
        void release();
        return;
      }
      let last = "", busy = false, queued = false, rect;
      const update2 = async (next) => {
        if (retired) return;
        rect = next;
        if (busy) {
          queued = true;
          return;
        }
        const key2 = JSON.stringify(next);
        if (last === key2) return;
        last = key2;
        busy = true;
        const r = await send(next ? "layout" : "conceal", { ...identity2, lease, ...next });
        busy = false;
        if (retired) return;
        if (!r.ok && r.code !== "BOUNDS") error(r.code);
        if (!r.ok) last = "";
        if (queued) {
          queued = false;
          void update2(rect);
        }
      };
      detach = observe(update2);
    });
    return () => {
      if (retired) return;
      retired = true;
      detach?.();
      if (lease) void release();
    };
  }
  function watch(slot, update2) {
    const doc = slot.ownerDocument, win = doc.defaultView;
    const viewport = slot.closest(".pg-content");
    function measure() {
      if (!slot.isConnected || doc.hidden || slot.closest("[inert]") || doc.querySelector('[aria-modal="true"]'))
        return void update2(null);
      const box = slot.getBoundingClientRect(), clip = viewport.getBoundingClientRect();
      const x = Math.max(0, box.left, clip.left), y = Math.max(0, box.top, clip.top);
      const right = Math.min(win.innerWidth, box.right, clip.right), bottom = Math.min(win.innerHeight, box.bottom, clip.bottom);
      const covered = [...doc.querySelectorAll('.pg-toast:not([hidden]),[role="menu"],[role="dialog"],dialog[open]')].some((overlay) => {
        if (slot.contains(overlay) || overlay.contains(slot)) return false;
        const area = overlay.getBoundingClientRect();
        return area.width > 0 && area.height > 0 && area.right > x && area.left < right && area.bottom > y && area.top < bottom;
      });
      if (covered || right - x < 100 || bottom - y < 60 || ![[x + 2, y + 2], [right - 2, y + 2], [x + 2, bottom - 2], [right - 2, bottom - 2], [(x + right) / 2, (y + bottom) / 2]].every(([a, b]) => slot.contains(doc.elementFromPoint(a, b)))) return void update2(null);
      const ratio = win.devicePixelRatio || 1;
      const px = Math.ceil(x * ratio), py = Math.ceil(y * ratio);
      void update2({ x: px, y: py, width: Math.floor(right * ratio) - px, height: Math.floor(bottom * ratio) - py });
    }
    const resized = new ResizeObserver(measure);
    resized.observe(slot);
    resized.observe(viewport);
    const dialogs = new MutationObserver(measure);
    dialogs.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["inert", "aria-modal", "hidden", "open", "aria-hidden"] });
    const events = [[win, "scroll"], [win, "resize"], [doc, "visibilitychange"], [doc, "transitionend"]];
    for (const [target, event] of events) target.addEventListener(event, measure, true);
    measure();
    return () => {
      resized.disconnect();
      dialogs.disconnect();
      for (const [target, event] of events) target.removeEventListener(event, measure, true);
    };
  }
  function createNativePortals(port) {
    let detach, onInvalidated;
    const client = createPortalClient(port, (data) => onInvalidated?.(data));
    function unmount() {
      detach?.();
      detach = void 0;
    }
    function mount(host, ctx) {
      unmount();
      const { esc: esc2, icon: icon2 } = ctx;
      const button3 = (op, title, symbol, style = "", attr2 = "") => `<button type="button" class="pg-btn ${style}" data-native="${op}" ${attr2}>${icon2(symbol, 15)}${title}</button>`;
      const fixtures = ["PG-251", "PG-252", "PG-253"].map((id) => ctx.get(id)).filter(Boolean);
      if (!port) {
        host.innerHTML = '<div class="pg-empty pg-card"><b>请在 BotGo Windows 桌面版中使用原生门户</b><p>浏览器预览只提供多标签演练，不会启动 WebView2。</p></div>';
        return;
      }
      if (ctx.ui.issue || ctx.ui.layer) return;
      let active = true, busy = false, release, state;
      const usable = () => active && host.isConnected;
      const failed = (code2) => {
        if (!usable()) return;
        release?.();
        host.innerHTML = `<div class="pg-empty pg-card"><p>${esc2(labels5[code2] || labels5.UNAVAILABLE)}</p>${button3("list", "刷新列表", "refresh")}</div>`;
      };
      const identity2 = (t) => ({ tabId: t.tabId, instanceId: t.instanceId, scope: state.scope });
      const target = () => state.tabs.find((t) => t.tabId === state.selected);
      function draw() {
        release?.();
        const tab = target(), choice = fixtures.find((x) => x.id === ctx.ui.pipelineChoice) || fixtures[1] || fixtures[0];
        const tabs4 = state.tabs.map((t) => `<div class="np-tab" data-current="${t === tab}">
        <button type="button" data-native="select" data-tab="${esc2(t.tabId)}" aria-pressed="${t === tab}">${icon2("branch", 14)}${esc2(t.issueId)}</button>
        <button type="button" data-native="close" data-tab="${esc2(t.tabId)}" aria-label="关闭 ${esc2(t.issueId)} 原生门户">${icon2("close", 14)}</button>
      </div>`).join("");
        const intro = `<div class="np-intro">
        <span>${icon2("monitor", 25)}</span><h2>在同一个标签页继续工作</h2>
        <p>选一条需求，打开本机流水线。切到 SuperAgent 后，页面和滚动位置会保留到你关闭标签。</p>
        <p>也可以直接查最近一次运行，结果来自本地合成数据。</p></div>`;
        host.innerHTML = `<section class="np" aria-label="Windows 原生门户">
        <div class="np-actions pg-row pg-wrap">
          <div class="pg-row np-tabs">${tabs4}</div>
          <div class="pg-grow"></div>
          <select data-native-issue class="pg-input" aria-label="选择流水线需求">
           ${fixtures.map((item2) => `<option value="${esc2(item2.id)}" ${item2 === choice ? "selected" : ""}>${esc2(item2.id + " · " + item2.title)}</option>`).join("")}
          </select>
          ${button3("open", "打开流水线", "plus", tab ? "" : "primary")}
          ${button3("latest", "查最近运行", "search", "quiet")}
        </div>
        ${!tab ? intro : `<div class="np-live pg-row pg-wrap" data-native-active="${esc2(tab.issueId)}">
          <span class="np-mode" data-human="${tab.human}">${icon2(tab.human ? "pause" : "shield", 14)} ${tab.human ? "由你接管" : "允许只读核对"}</span>
          <span class="np-id">${esc2(tab.issueId)} · ${esc2(tab.instanceId.slice(0, 8))}</span><div class="pg-grow"></div>
          ${tab.human ? button3("return", "交还给 Agent", "play", "primary") : button3("take", "我来接管", "pause")}
          ${button3("read", "请 SuperAgent 核对", "agent", tab.human ? "" : "primary")}
        </div>
        ${tab.healthy ? '<div class="np-viewport" data-native-area></div>' : '<div class="pg-empty">页面不可用。请关闭此标签，再重新打开。</div>'}`}
      </section>
      <div class="np-caption">${icon2("shield", 14)} WebView2 · 本地合成页　${tab ? "离开只隐藏，关闭会清除临时备注。接管或编辑时暂停 Agent 读取。" : "只使用独立临时配置，不连接外部站点。"}</div>`;
        if (tab?.healthy) {
          const area = host.querySelector("[data-native-area]");
          release = leasePane(client.request, identity2(tab), (update2) => watch(area, update2), failed);
        }
      }
      async function invoke(action3, fields6 = {}) {
        if (busy || !usable()) return;
        busy = true;
        host.setAttribute("aria-busy", "true");
        if (action3 === "open") {
          const b = host.querySelector('[data-native="open"]');
          b.disabled = true;
          b.textContent = "正在打开…";
        }
        const info3 = await client.request(action3, fields6);
        busy = false;
        if (!usable()) return;
        host.removeAttribute("aria-busy");
        if (!info3.ok) return failed(info3.code);
        state = info3;
        if (action3 === "select") ctx.ui.pipelineChoice = target()?.issueId;
        draw();
        if (target()?.opening) setTimeout(() => {
          if (usable()) void invoke("list");
        }, 350);
      }
      host.onchange = (e) => {
        if (e.target.matches("[data-native-issue]")) ctx.ui.pipelineChoice = e.target.value;
      };
      host.onclick = (e) => {
        const el = e.target.closest("button[data-native]");
        if (!el || !usable() || busy) return;
        const op = el.dataset.native;
        if (op === "list") return void invoke("list");
        const issueId = host.querySelector("[data-native-issue]").value;
        if (op === "latest") return ctx.chat(issueId, "查询最近流水线 " + issueId);
        if (op === "read") return ctx.chat(target().issueId, "读取原生门户 " + target().issueId, void 0, identity2(target()));
        if (op === "open") return void invoke(op, { scope: state.scope, issueId });
        const tab = el.dataset.tab ? state.tabs.find((t) => t.tabId === el.dataset.tab) : target();
        if (tab) void invoke(op, identity2(tab));
      };
      onInvalidated = (data) => {
        if (!usable() || state?.scope !== data.scope || target()?.instanceId !== data.invalidated) return;
        release?.();
        if (!busy) void invoke("list");
      };
      detach = () => {
        active = false;
        onInvalidated = void 0;
        release?.();
        host.onclick = host.onchange = null;
      };
      host.innerHTML = '<div class="pg-sub" role="status">正在核对本机原生标签…</div>';
      void invoke("list");
    }
    async function matches2(pin, issueId) {
      const info3 = await client.request("list");
      return info3.ok && info3.scope === pin.scope && info3.tabs.some((tab) => tab.tabId === pin.tabId && tab.instanceId === pin.instanceId && tab.issueId === issueId && tab.healthy);
    }
    return { mount, unmount, matches: matches2, stop() {
      unmount();
      client.stop();
    } };
  }

  // modules/native-portal.css
  var native_portal_default = ".pg-scope .np{border:1px solid var(--line);border-radius:13px;background:var(--paper);overflow:hidden;box-shadow:0 3px 10px #10233b05}\n.pg-scope .np-actions{background:var(--cool);padding:10px 14px;border-bottom:1px solid var(--line)}\n.pg-scope .np-actions .pg-input{max-width:min(265px,100%);font-size:13px;min-height:34px}\n.pg-scope .np-tabs{gap:3px;flex-wrap:wrap}\n.pg-scope .np-tab{display:flex;align-items:center;border:1px solid transparent;color:var(--sub);border-radius:8px;overflow:hidden}\n.pg-scope .np-tab[data-current=true]{background:var(--soft);border-color:color-mix(in srgb,var(--teal) 18%,transparent);color:var(--teal)}\n.pg-scope .np-tab button{display:flex;gap:6px;align-items:center;font-size:13px;font-weight:500;padding:7px 10px}\n.pg-scope .np-tab button+button{padding:8px 8px 8px 4px}\n.pg-scope .np-tab button:hover{background:var(--line)}\n.pg-scope .np-live{padding:11px 15px;gap:12px;border-bottom:1px solid var(--line)}\n.pg-scope .np-id{color:var(--sub);font:12px var(--mono)}\n.pg-scope .np-mode,.pg-scope .np-caption{display:flex;gap:6px;align-items:center;font-size:12px}\n.pg-scope .np-mode{color:var(--green);font-weight:500}\n.pg-scope .np-mode[data-human=true]{color:var(--amber)}\n.pg-scope .np-caption{color:var(--sub);margin:11px 4px;line-height:1.6}\n.pg-scope .np-intro{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:58px 25px 70px;font-size:13px;color:var(--sub)}\n.pg-scope .np-intro>span{padding:14px;border-radius:16px;background:var(--soft);color:var(--teal);display:inline-flex}\n.pg-scope .np-intro h2{margin:10px 0 6px;font:500 23px/1.4 var(--serif);color:var(--ink)}\n.pg-scope .np-viewport{height:clamp(275px,calc(100vh - 388px),1080px);background:var(--canvas);position:relative}\n.pg-scope .np-trace{display:flex;align-items:baseline;gap:8px;color:var(--teal);padding:8px 11px;margin:2px 0 8px;background:var(--soft);border-radius:8px;font-size:12px;flex-wrap:wrap}\n.pg-scope .np-trace code{color:var(--sub);font:11px var(--mono)}\n@container pg (max-width:820px){\n .pg-scope .np-viewport{height:clamp(225px,calc(100vh - 445px),800px)}\n .pg-scope .np-tabs{width:100%}\n .pg-scope .np-actions .pg-grow{display:none}\n}\n";

  // modules/portals.css
  var portals_default = '.ptl-desk {\n  --ptl-work: color-mix(in srgb, var(--canvas) 80%, var(--line));\n  --ptl-hover: color-mix(in srgb, var(--paper) 45%, var(--soft));\n  container: portals / inline-size;\n  overflow: hidden;\n  color: var(--ink);\n  background: var(--paper);\n  font-size: 13px;\n  line-height: 1.5;\n  text-align: left;\n}\n.ptl-desk.pg-card { padding: 0; }\n.ptl-desk * { box-sizing: border-box; min-width: 0; }\n.ptl-desk :is(h3, h4, p, ol) { margin: 0; padding: 0; }\n.ptl-desk h3 { font-size: 19px; font-weight: 650; }\n.ptl-desk :is(button, input, textarea, select) { font: inherit; }\n.ptl-desk button:where(:not(.pg-btn)) { color: inherit; border: 0; background: none; padding: 0; cursor: pointer; }\n.ptl-desk :is(button, input, select, textarea):focus-visible { outline: 2px solid var(--teal); outline-offset: -2px; }\n.ptl-desk .pg-btn { white-space: nowrap; flex-shrink: 0; }\n.ptl-desk .pg-btn:disabled { opacity: .48; cursor: default; }\n.ptl-desk .pg-input { width: 100%; }\n.ptl-desk select.pg-input { width: auto; max-width: 190px; cursor: pointer; }\n.ptl-desk .pg-btn[aria-pressed="true"] { color: var(--teal); border-color: transparent; background: var(--soft); }\n.ptl-row, .ptl-strip, .ptl-tabs, .ptl-tab, .ptl-address, .ptl-note, .ptl-entry, .ptl-owner, .ptl-tab > button, .ptl-entry > button {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.ptl-row { flex-wrap: wrap; }\n.ptl-spacer { flex: 1; }\n.ptl-truncate { display: block; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }\n.ptl-small, .ptl-note, .ptl-no-tabs { font-size: 12px; color: var(--sub); }\n.ptl-note { padding: 14px 22px; border-top: 1px solid var(--line); }\n.ptl-desk svg { flex-shrink: 0; }\n.ptl-strip { background: var(--ptl-work); padding: 5px 12px 0; gap: 5px; }\n.ptl-strip > .pg-btn, .ptl-strip > .ptl-tool { margin-bottom: 5px; }\n.ptl-tabs { position: relative; overflow-x: auto; gap: 3px; scrollbar-width: thin; }\n.ptl-no-tabs { padding: 8px; }\n.ptl-tab { flex: 0 0 auto; height: 39px; padding: 0 5px 0 10px; border-radius: 9px 9px 0 0; gap: 4px; color: var(--sub); }\n.ptl-tab:not(.ptl-current):hover { background: var(--canvas); }\n.ptl-current { background: var(--paper); color: var(--ink); }\n.ptl-tab > [data-ptl="switch"] { width: 120px; height: 100%; gap: 6px; }\n.ptl-tab .ptl-symbol { width: 18px; height: 18px; background: transparent; }\n.ptl-dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: 50%; background: var(--amber); }\n.ptl-desk .ptl-tool { display: inline-grid; place-items: center; width: 27px; height: 27px; border-radius: 6px; color: var(--sub); flex-shrink: 0; }\n.ptl-desk .ptl-tool:hover { background: var(--ptl-work); color: var(--ink); }\n.ptl-desk [data-ptl="favorite"][aria-pressed="true"] { color: #ae721c; }\n.ptl-desk [data-ptl="favorite"][aria-pressed="true"] svg { fill: #f4c462; }\n.ptl-address { padding: 9px 18px; color: var(--sub); border-bottom: 1px solid var(--line); min-height: 47px; }\n.ptl-address > svg { color: var(--teal); }\n.ptl-address .ptl-truncate { flex: 1; font: 12px var(--mono); }\n.ptl-local { padding-left: 12px; border-left: 1px solid var(--line); color: var(--teal); font-size: 12px; white-space: nowrap; }\n.ptl-library { padding: 22px clamp(16px, 3cqi, 44px) 0; }\n.ptl-library .ptl-note { margin-top: 23px; padding-inline: 0; }\n.ptl-title { gap: 15px; }\n.ptl-filters { margin: 17px 0 22px; }\n.ptl-search { position: relative; display: block; flex: 0 1 340px; min-width: 152px; }\n.ptl-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--sub); pointer-events: none; }\n.ptl-search input.pg-input { padding-left: 32px; }\n.ptl-group + .ptl-group { margin-top: 21px; }\n.ptl-group h4 { margin-bottom: 9px; font-size: 13px; font-weight: 600; color: var(--sub); }\n.ptl-group h4 span { margin-left: 6px; font-size: 12px; font-weight: 450; color: var(--muted); }\n.ptl-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 16px; }\n.ptl-entry { border-radius: 9px; padding-right: 9px; background: var(--canvas); gap: 1px; }\n.ptl-entry:hover, .ptl-entry:focus-within { background: var(--ptl-hover); }\n.ptl-entry > [data-ptl="open"] { flex: 1; gap: 13px; text-align: left; padding: 15px; padding-right: 5px; border-radius: 9px; }\n.ptl-symbol { width: 38px; height: 38px; display: inline-grid; place-items: center; border-radius: 11px; flex-shrink: 0; }\n.ptl-jade { color: #147568; background: #d7eee8; }\n.ptl-blue { color: #306a9c; background: #ddebfa; }\n.ptl-indigo { color: #4c589e; background: #e5e9fb; }\n.ptl-ochre { color: #9a5a14; background: #faead4; }\n.ptl-violet { color: #7352a5; background: #eee6fb; }\n.ptl-desc strong { font-size: 14px; font-weight: 600; }\n.ptl-desc small { font-size: 12px; color: var(--sub); margin-top: 2px; }\n.ptl-blank { min-height: 190px; color: var(--sub); display: grid; place-content: center; justify-items: center; gap: 12px; }\n.ptl-editor { display: grid; gap: 12px; margin-top: 16px; padding: 16px; border: 1px solid var(--line); border-radius: 9px; background: var(--canvas); }\n.ptl-edit-fields { display: grid; grid-template-columns: 1fr 2fr auto; gap: 12px; }\n.ptl-desk :is(.ptl-edit-fields, .ptl-form) > label { display: grid; gap: 6px; color: var(--sub); }\n.ptl-error { color: var(--red); }\n.ptl-error:empty { display: none; }\n.ptl-site { padding: 18px 22px 13px; gap: 12px; }\n.ptl-site h3 { font-size: 17px; overflow-wrap: anywhere; }\n.ptl-control-row { padding: 0 22px 14px; }\n.ptl-owner { gap: 6px; font-weight: 550; color: var(--teal); padding-right: 5px; }\n.ptl-owner[data-ptl-owner="human"] { color: var(--ink); }\n.ptl-warn { padding: 10px 22px; color: var(--amber); background: color-mix(in srgb, var(--amber) 8%, var(--paper)); }\n.ptl-main { display: grid; grid-template-columns: minmax(180px, 22%) minmax(265px, 1fr) minmax(208px, 26%); border-top: 1px solid var(--line); }\n.ptl-sidebar { padding: 18px 12px; border-right: 1px solid var(--line); }\n.ptl-sidebar .ptl-search { min-width: 0; }\n.ptl-sidebar > div { display: grid; gap: 4px; margin-top: 10px; max-height: 425px; overflow-y: auto; }\n.ptl-sidebar [data-ptl="select"] { display: grid; gap: 3px; padding: 9px 11px; width: 100%; text-align: left; border-radius: 7px; }\n.ptl-sidebar [data-ptl="select"]:hover { background: var(--canvas); }\n.ptl-sidebar [data-ptl="select"][aria-pressed="true"] { background: var(--soft); color: var(--teal); }\n.ptl-issue-id { font: 12px var(--mono); color: var(--sub); }\n.ptl-form { display: grid; align-content: start; gap: 15px; padding: 16px clamp(14px, 2cqi, 30px) 23px; }\n.ptl-item { color: var(--sub); font-size: 12px; overflow-wrap: anywhere; }\n.ptl-form select.pg-input { max-width: none; width: 100%; }\n.ptl-form textarea.pg-input { min-height: 132px; resize: vertical; line-height: 1.65; }\n.ptl-snapshot { display: grid; gap: 5px; overflow-wrap: anywhere; }\n.ptl-snapshot span, .ptl-snapshot p { color: var(--sub); }\n.ptl-snapshot strong { font-size: 17px; }\n.ptl-aside { background: var(--canvas); border-left: 1px solid var(--line); }\n.ptl-assist, .ptl-history { padding: 19px clamp(12px, 1.6cqi, 22px); }\n.ptl-assist .ptl-row { color: var(--teal); }\n.ptl-assist p { color: var(--sub); font-size: 12px; margin: 9px 0 13px; line-height: 1.7; overflow-wrap: anywhere; }\n.ptl-history { border-top: 1px solid var(--line); }\n.ptl-history ol { margin-top: 12px; max-height: 225px; overflow-y: auto; display: grid; gap: 12px; }\n.ptl-history li { font-size: 12px; line-height: 1.6; display: grid; grid-template-columns: auto 1fr; align-items: baseline; gap: 10px; color: var(--sub); overflow-wrap: anywhere; }\n.ptl-history time { font: 11px var(--mono); color: var(--muted); }\n@container portals (max-width: 890px) {\n  .ptl-grid { gap: 9px; }\n  .ptl-entry > [data-ptl="open"] { padding: 12px 2px 12px 10px; gap: 9px; }\n  .ptl-entry .ptl-symbol { width: 33px; height: 33px; border-radius: 9px; }\n  .ptl-filters .ptl-search { flex: 1 1 165px; }\n  .ptl-main { grid-template-columns: minmax(173px, 25%) minmax(0, 1fr); }\n  .ptl-aside { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1.4fr; border: 0; border-top: 1px solid var(--line); }\n  .ptl-history { border: 0; border-left: 1px solid var(--line); }\n  .ptl-history ol { max-height: 126px; }\n}\n@container portals (max-width: 640px) {\n  .ptl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n  .ptl-edit-fields, .ptl-main, .ptl-aside { grid-template-columns: minmax(0, 1fr); }\n  .ptl-sidebar { border-right: 0; border-bottom: 1px solid var(--line); }\n  .ptl-sidebar > div { max-height: 138px; }\n  .ptl-history { border-left: 0; border-top: 1px solid var(--line); }\n}\n@container portals (max-width: 440px) {\n  .ptl-grid { grid-template-columns: minmax(0, 1fr); }\n  .ptl-library, .ptl-site, .ptl-control-row, .ptl-note { padding-inline: 12px; }\n  .ptl-title, .ptl-site { gap: 7px; }\n  .ptl-desk select.pg-input { max-width: 125px; }\n}\n.ptl-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px}\n.ptl-actions .pg-btn{font-size:12px;min-height:32px;padding-inline:9px}\n.ptl-strip>.ptl-small{padding-inline:10px}\n';

  // modules/cases.css
  var cases_default = `.cse-root {
  color: var(--ink);
  font-size: 13px;
  line-height: 1.55;
  container-type: inline-size;
  overflow-wrap: anywhere;
}
.cse-root :is(h3,h4,p,ol,ul) { margin: 0; }
.cse-root h3 { font-size: 19px; line-height: 1.4; font-weight: 650; }
.cse-root h4 { margin: 17px 0 7px; font-size: 13px; font-weight: 650; }
.cse-root :is(button,input,textarea,select) { min-width: 0; max-width: 100%; font-size: inherit; }
.cse-root button { cursor: pointer; }
.cse-root button:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
.cse-root button.pg-btn { white-space: normal; text-align: start; height: auto; min-height: 32px; }
.cse-root button svg { flex-shrink: 0; }
.cse-nav, .cse-nav nav, .cse-toolbar, .cse-row, .cse-actions, .cse-check {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.cse-nav, .cse-toolbar, .cse-row { justify-content: space-between; }
.cse-nav { border-bottom: 1px solid var(--line); }
.cse-nav nav { gap: 23px; }
.cse-nav nav button {
  appearance: none;
  padding: 9px 0 11px;
  margin-bottom: -1px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--sub);
  font-weight: 550;
}
.cse-nav nav button:is([aria-pressed="true"],:hover) { color: var(--teal); border-bottom-color: currentColor; }
.cse-toolbar { margin-block: 16px; gap: 10px; }
.cse-search { position: relative; flex: 1 1 280px; max-width: 440px; }
.cse-search svg { color: var(--muted); position: absolute; left: 11px; top: 50%; transform: translateY(-50%); }
.cse-search input.pg-input { width: 100%; padding-left: 34px; }
.cse-root select.cse-select { width: auto; max-width: min(100%, 420px); text-overflow: ellipsis; }
.cse-layout.pg-card { display: grid; grid-template-columns: minmax(210px, 31%) minmax(0, 1fr); padding: 0; overflow: hidden; }
.cse-layout.cse-tree-layout { grid-template-columns: minmax(228px, 35%) minmax(0, 1fr); }
.cse-list { padding: 12px; border-right: 1px solid var(--line); min-width: 0; background: color-mix(in srgb, var(--canvas) 66%, var(--paper)); }
.cse-caption { display: block; padding: 4px 10px 9px; font-size: 12px; color: var(--sub); }
.cse-root :is(.cse-entry,.cse-node,.cse-vertex) {
  display: grid;
  grid-template-columns: minmax(0,1fr);
  text-align: left;
  gap: 4px;
  background: transparent;
  line-height: 1.5;
  color: var(--ink);
  border-radius: 8px;
  border: 1px solid transparent;
  padding: 12px;
  width: 100%;
  margin: 0 0 4px;
}
.cse-root :is(.cse-entry,.cse-node,.cse-vertex):hover { border-color: var(--line); background: var(--paper); }
.cse-root :is(.cse-entry,.cse-node)[aria-pressed="true"], .cse-root .cse-focus.cse-vertex {
  color: var(--teal);
  background: var(--soft);
  border-color: color-mix(in srgb, var(--teal) 23%, var(--paper));
}
.cse-root :is(.cse-entry,.cse-node,.cse-vertex) strong { font-size: 14px; font-weight: 600; }
.cse-id, .cse-root small, .cse-node span { font-size: 12px; color: var(--sub); }
.cse-id { font-family: var(--mono); color: var(--teal); }
.cse-detail, .cse-graph.pg-card { min-width: 0; padding: clamp(18px, 2.5cqw, 32px); }
.cse-detail > .cse-row:first-child { align-items: flex-start; color: var(--sub); font-size: 12px; }
.cse-detail h3 { margin: 4px 0; color: var(--ink); }
.cse-actions { margin-top: 12px; gap: 6px; }
.cse-detail .cse-method { font-size: 14px; margin: 18px 0; line-height: 1.75; }
.cse-info { display: grid; grid-template-columns: 7.5em minmax(0, 1fr); gap: 9px; margin: 6px 0; }
.cse-info > span { color: var(--sub); }
.cse-info > div { white-space: pre-line; }
.cse-steps { list-style: decimal; padding: 0 0 0 1.5em; }
.cse-steps li { padding-left: 4px; margin: 6px 0; }
.cse-steps li::marker { color: var(--teal); font-variant-numeric: tabular-nums; }
.cse-notes { margin-top: 20px; padding: 9px 0; border-block: 1px solid var(--line); }
.cse-warn, .cse-warn > span { color: var(--amber); }
.cse-inset { background: var(--canvas); padding: 13px 15px; margin-top: 14px; border-radius: 9px; }
.cse-inset > :first-child { margin-top: 0; }
.cse-inset > :last-child { margin-bottom: 0; }
.cse-form, .cse-field { display: grid; grid-template-columns: minmax(0,1fr); gap: 6px; }
.cse-form { margin-top: 12px; gap: 12px; }
.cse-form .cse-inset, .cse-form .cse-actions { margin-top: 0; }
.cse-field > span { color: var(--sub); }
.cse-field .pg-input { width: 100%; }
.cse-field textarea.pg-input { resize: vertical; height: auto; min-height: 72px; line-height: 1.55; padding-block: 8px; }
.cse-inset .cse-field { margin-bottom: 10px; }
.cse-check { margin-top: 9px; cursor: pointer; }
.cse-check input { margin: 0; accent-color: var(--teal); }
.cse-review summary { color: var(--teal); font-weight: 550; cursor: pointer; }
.cse-review > :not(summary) { margin-top: 10px; }
.cse-review .cse-axes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(145px, 100%), 1fr)); gap: 10px; font-size: 12px; }
.cse-review [data-cse-verdict] { padding: 10px 12px; background: var(--paper); border-radius: 6px; }
.cse-review code { display: block; margin-top: 5px; color: var(--sub); font: 12px/1.6 var(--mono); white-space: pre-wrap; }
.cse-review details { border-top: 1px solid var(--line); padding-top: 10px; }
.cse-empty { min-height: 230px; display: flex; align-items: center; justify-content: center; flex-direction: column; padding: 20px; gap: 10px; color: var(--sub); }
.cse-empty:only-child { grid-column: 1 / -1; }
.cse-tree, .cse-tree ul { list-style: none; padding: 0; }
.cse-tree ul { padding-left: 14px; margin-left: 13px; border-left: 1px solid var(--line); }
.cse-tree li { position: relative; }
.cse-tree ul li::before { content: ''; position: absolute; left: -14px; top: 19px; width: 14px; border-top: 1px solid var(--line); }
.cse-tree .cse-node { position: relative; gap: 3px; padding: 9px 8px 9px 23px; }
.cse-tree .cse-node::before { content: ''; width: 8px; height: 8px; position: absolute; left: 8px; top: 14px; border: 1.5px solid var(--teal); background: var(--paper); }
.cse-tree .cse-question::before { border-radius: 50%; }
.cse-tree .cse-node strong { font-size: 13px; }
.cse-tree ul ul ul ul { padding-left: 6px; margin-left: 5px; }
.cse-tree ul ul ul ul li::before { width: 6px; left: -6px; }
.cse-child { padding: 10px 0; border-bottom: 1px solid var(--line); }
.cse-child .cse-row { align-items: flex-start; }
.cse-child .cse-row button { padding: 0; color: var(--teal); font-weight: 550; min-height: 20px; }
.cse-child .cse-info { grid-template-columns: 2.5em minmax(0,1fr); font-size: 12px; color: var(--sub); }
.cse-path { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1.3fr) auto minmax(0, 1fr); align-items: center; gap: 8px; margin-bottom: 24px; }
.cse-path > span { color: var(--sub); font-size: 12px; display: flex; gap: 5px; align-items: center; }
.cse-path .cse-vertex { border-color: var(--line); padding: 16px; margin: 0; height: 100%; }
.cse-path .cse-vertex:hover { border-color: var(--teal); }
.cse-path .cse-vertex svg { margin-bottom: 8px; color: var(--teal); }
.cse-graph .cse-row { border-bottom: 1px solid var(--line); padding-block: 5px; }
.cse-root .cse-footer { margin-top: 12px; }
@container (max-width: 760px) {
  .cse-nav nav { gap: 15px; }
  .cse-info { grid-template-columns: minmax(0,1fr); gap: 2px; }
  .cse-path > span { flex-direction: column; }
  .cse-path .cse-vertex { padding: 10px; }
  .cse-list { padding: 8px; }
}
@container (max-width: 560px) {
  .cse-layout.pg-card { grid-template-columns: minmax(0,1fr); }
  .cse-list { max-height: 280px; overflow: auto; border: 0; border-bottom: 1px solid var(--line); }
  .cse-path { grid-template-columns: minmax(0,1fr); }
  .cse-path > span { flex-direction: row; justify-content: center; }
  .cse-path > span svg { transform: rotate(90deg); }
  .cse-nav { padding-bottom: 8px; }
}
`;

  // modules/ops.css
  var ops_default = ".ops-root {\n  color: var(--ink);\n  font-size: 13px;\n  line-height: 1.55;\n  min-width: 0;\n  container: ops / inline-size;\n}\n.ops-root :is(button, summary):focus-visible {\n  outline: 2px solid var(--teal);\n  outline-offset: 2px;\n}\n.ops-root :is(button, summary) { cursor: pointer; }\n.ops-root button:disabled { opacity: .48; cursor: not-allowed; }\n.ops-nav, .ops-panes, .ops-tools, .ops-mode, .ops-actions, .ops-compose, .ops-bot-head,\n.ops-group h3, .ops-bot, .ops-model-head, .ops-builder-head, .ops-builder-head h3,\n.ops-model-head h3, .ops-history li, .ops-answer, .ops-runs summary, .ops-preview > div,\n.ops-note, .ops-disconnected, .ops-count {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.ops-nav, .ops-panes {\n  border-bottom: 1px solid var(--line);\n  gap: 24px;\n}\n.ops-nav { margin-bottom: 18px; }\n.ops-nav > .pg-btn { margin-left: auto; }\n.ops-nav [data-ops-tab], .ops-panes button, .ops-bot, .ops-text, .ops-answer button {\n  appearance: none;\n  background: none;\n  border: 0;\n  color: var(--sub);\n  font: inherit;\n  padding: 0;\n}\n.ops-nav [data-ops-tab], .ops-panes button {\n  font-weight: 550;\n  padding: 10px 1px;\n  border-bottom: 2px solid transparent;\n  margin-bottom: -1px;\n}\n.ops-nav [data-ops-tab] { font-size: 14px; }\n.ops-nav [aria-pressed=true], .ops-panes [aria-pressed=true] {\n  color: var(--teal);\n  border-color: var(--teal);\n}\n.ops-nav [data-ops-tab]:hover, .ops-panes button:hover, .ops-text { color: var(--teal); }\n.ops-panes button span { font: 12px var(--mono); margin-left: 4px; }\n.ops-live, .ops-detail, .ops-roster, .ops-bot-info, .ops-builder, .ops-history li > div { min-width: 0; }\n.ops-tools, .ops-mode, .ops-actions, .ops-bot-head, .ops-builder-head { flex-wrap: wrap; }\n.ops-mode { color: var(--sub); margin-right: auto; font-size: 12px; gap: 6px; }\n.ops-mode :is(strong, svg) { color: var(--teal); }\n.ops-tools { margin-bottom: 14px; }\n.ops-status, .ops-version, .ops-dot { flex: none; }\n.ops-status {\n  display: inline-flex;\n  align-items: center;\n  color: var(--sub);\n  background: var(--canvas);\n  white-space: nowrap;\n  font-size: 12px;\n  font-weight: 500;\n  padding: 1px 7px;\n  border-radius: 5px;\n}\n.ops-status.ops-good { background: var(--soft); color: var(--teal); }\n.ops-status.ops-warn, .ops-disconnected {\n  background: color-mix(in srgb, var(--amber) 9%, var(--paper));\n  color: var(--amber);\n}\n.ops-disconnected { margin: 0 0 14px; padding: 8px 12px; border-radius: 8px; }\n.ops-work.pg-card, .ops-builder.pg-card, .ops-models.pg-card { padding: 0; overflow: hidden; }\n.ops-work { display: grid; grid-template-columns: clamp(212px, 25%, 310px) minmax(0, 1fr); }\n.ops-roster { border-right: 1px solid var(--line); padding: 14px 10px 22px; }\n.ops-group + .ops-group { margin-top: 22px; }\n.ops-group h3, .ops-detail h3, .ops-model-head h3, .ops-builder-head h3 {\n  font-size: 15px;\n  font-weight: 600;\n  margin: 0;\n  line-height: 1.5;\n  overflow-wrap: anywhere;\n}\n.ops-group h3 { padding: 4px 10px 9px; font-size: 13px; }\n.ops-group h3 > svg, .ops-model-head h3 > svg, .ops-builder-head h3 > svg { color: var(--teal); }\n.ops-group h3 > span:first-of-type { color: var(--muted); font: 12px var(--mono); }\n.ops-group .ops-status, .ops-bot .ops-dot, .ops-bot-head .pg-btn, .ops-history li > :last-child { margin-left: auto; }\n.ops-bot {\n  width: 100%;\n  text-align: left;\n  padding: 10px;\n  border-radius: 8px;\n  margin-top: 3px;\n}\n.ops-bot:hover, .ops-runs summary:hover { background: var(--canvas); }\n.ops-bot[aria-pressed=true] { background: var(--soft); color: var(--teal); }\n.ops-stamp {\n  display: grid;\n  place-items: center;\n  width: 31px;\n  height: 31px;\n  flex: none;\n  border: 1px solid var(--line);\n  border-radius: 9px;\n  background: var(--paper);\n}\n.ops-bot-info strong, .ops-bot-info small {\n  display: block;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.ops-bot-info strong { font-weight: 550; color: var(--ink); }\n.ops-bot[aria-pressed=true] strong { color: var(--teal); }\n.ops-bot-info small, .ops-history small, .ops-builder-head small { color: var(--sub); font-size: 12px; }\n.ops-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); }\n.ops-dot.ops-active { background: var(--green); }\n.ops-summary { padding: 19px 22px 12px; }\n.ops-bot-head h3 { font-size: 17px; }\n.ops-version { color: var(--sub); font: 12px var(--mono); }\n.ops-bot-head .ops-version { margin-left: 4px; }\n.ops-config {\n  display: grid;\n  grid-template-columns: 72px 1fr;\n  gap: 6px 12px;\n  margin: 15px 0 19px;\n  align-items: baseline;\n}\n.ops-config dt { color: var(--sub); }\n.ops-config dd { margin: 0; overflow-wrap: anywhere; min-width: 0; }\n.ops-text { text-align: left; }\n.ops-text svg { vertical-align: middle; }\n.ops-text:hover { text-decoration: underline; }\n.ops-note {\n  font-size: 12px;\n  color: var(--sub);\n  line-height: 1.55;\n  margin: 10px 0;\n}\n.ops-note svg, .ops-disconnected svg { flex: none; }\n.ops-note.ops-warn { color: var(--amber); }\n.ops-panes, .ops-runs, .ops-history, .ops-chat { margin: 0 22px; }\n.ops-runs, .ops-history { padding: 0 0 12px; list-style: none; }\n.ops-runs li, .ops-history li { border-bottom: 1px solid var(--line); }\n.ops-runs li:last-child, .ops-history li:last-child { border: 0; }\n.ops-runs summary {\n  padding: 12px 4px;\n  list-style: none;\n  font-size: 12px;\n  color: var(--sub);\n  gap: 12px;\n  flex-wrap: wrap;\n}\n.ops-runs summary::-webkit-details-marker { display: none; }\n.ops-runs summary time { font-family: var(--mono); }\n.ops-run-route { margin-left: auto; }\n.ops-runs details[open] summary > svg { transform: rotate(180deg); }\n.ops-record { padding: 0 4px 16px; }\n.ops-run-meta, .ops-preview > div { font-size: 12px; color: var(--sub); }\n.ops-preview {\n  margin-top: 8px;\n  padding: 10px 14px;\n  border-left: 2px solid var(--teal);\n  background: var(--canvas);\n  border-radius: 0 8px 8px 0;\n  overflow-wrap: anywhere;\n}\n.ops-preview p { margin: 5px 0 0; }\n.ops-empty {\n  display: grid;\n  justify-items: center;\n  gap: 6px;\n  padding: 30px 16px 36px;\n  text-align: center;\n  color: var(--sub);\n  font-size: 12px;\n}\n.ops-empty strong { color: var(--ink); font-size: 13px; font-weight: 550; }\n.ops-history li { gap: 14px; padding: 16px 0; overflow-wrap: anywhere; }\n.ops-history p { margin: 3px 0; }\n.ops-history button { flex: none; }\n.ops-chat { padding: 6px 0 20px; }\n.ops-compose { margin-top: 12px; }\n.ops-compose .pg-input { flex: 1; min-width: 0; }\n.ops-compose .pg-btn { flex: none; }\n.ops-turns { max-height: 280px; overflow: auto; margin-bottom: 10px; }\n.ops-say, .ops-answer button {\n  display: block;\n  width: fit-content;\n  border-radius: 9px;\n  background: var(--canvas);\n  overflow-wrap: anywhere;\n  padding: 9px 13px;\n  margin: 8px 0;\n  max-width: 90%;\n}\n.ops-say.ops-mine, .ops-answer button { margin-left: auto; color: var(--teal); background: var(--soft); }\n.ops-builder-head, .ops-model-head { border-bottom: 1px solid var(--line); padding: 14px 20px; }\n.ops-builder-head small { margin-left: auto; }\n.ops-dialog { max-width: 770px; margin: 0 auto; padding: 10px 22px 26px; }\n.ops-dialog .ops-actions { margin-top: 14px; }\n.ops-dialog .ops-choice { height: auto; white-space: normal; overflow-wrap: anywhere; text-align: left; }\n.ops-answer { justify-content: space-between; gap: 12px; }\n.ops-answer span { color: var(--sub); flex: none; }\n.ops-answer button { padding: 5px 10px; text-align: left; margin: 4px 0; max-width: 59%; }\n.ops-answer button svg { vertical-align: middle; margin-left: 4px; }\n.ops-answer button:hover { box-shadow: inset 0 0 0 1px var(--teal); }\n.ops-models + .ops-models { margin-top: 16px; }\n.ops-models .ops-note { padding: 0 20px; margin: 14px 0; }\n.ops-table-wrap { overflow-x: auto; }\n.ops-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }\n.ops-table :is(th, td) { text-align: right; padding: 14px 20px; border-bottom: 1px solid var(--line); white-space: nowrap; }\n.ops-table thead th { font-size: 12px; color: var(--sub); font-weight: 500; background: var(--canvas); padding-block: 9px; }\n.ops-table th:first-child { text-align: left; white-space: normal; overflow-wrap: anywhere; min-width: 98px; }\n.ops-table tbody th { font-weight: 550; }\n.ops-table tbody td { font-family: var(--mono); }\n.ops-table tbody :is(button, .ops-status) { font-family: inherit; font-size: 12px; }\n.ops-table tbody button { margin: -4px -8px; }\n.ops-count { justify-content: flex-end; gap: 12px; }\n.ops-count meter { width: 62px; height: 10px; }\n.ops-count meter::-webkit-meter-bar { background: var(--line); border: none; border-radius: 5px; }\n.ops-count meter::-webkit-meter-optimum-value { background: var(--teal); border-radius: 5px; }\n@container ops (max-width: 850px) {\n  .ops-summary { padding: 15px 16px 9px; }\n  .ops-panes, .ops-runs, .ops-history, .ops-chat { margin-inline: 16px; }\n  .ops-runs summary { gap: 8px; }\n  .ops-table :is(th, td) { padding-inline: 11px; }\n  .ops-count meter { width: 34px; }\n  .ops-config { grid-template-columns: 64px 1fr; }\n  .ops-actions { gap: 6px; }\n}\n@container ops (max-width: 680px) {\n  .ops-work { grid-template-columns: minmax(0, 1fr); }\n  .ops-roster { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 10px; border-right: 0; border-bottom: 1px solid var(--line); }\n  .ops-group + .ops-group { margin-top: 0; }\n  .ops-mode { width: 100%; }\n  .ops-nav, .ops-panes { gap: 14px; flex-wrap: wrap; }\n  .ops-answer { display: block; }\n  .ops-answer button { max-width: 92%; margin-left: auto; }\n  .ops-group, .ops-bot { min-width: 0; }\n  .ops-count meter { display: none; }\n}\n@container ops (max-width: 430px) {\n  .ops-nav > .pg-btn { margin-left: 0; margin-bottom: 6px; }\n  .ops-bot .ops-stamp, .ops-group h3 > svg { display: none; }\n  .ops-group h3, .ops-bot { padding-inline: 6px; gap: 5px; }\n  .ops-config { grid-template-columns: 1fr; gap: 2px; }\n  .ops-config dd { margin-bottom: 6px; }\n  .ops-history li { flex-wrap: wrap; }\n}\n";

  // modules/studio.css
  var studio_default = '.std-root.pg-card {\n  container: std-work / inline-size;\n  padding: 0;\n  color: var(--ink);\n  background: var(--paper);\n  overflow: hidden;\n  font-size: 13px;\n  line-height: 1.55;\n}\n.std-root *, .std-root *::before, .std-root *::after { box-sizing: border-box; }\n.std-root :is(button, select, summary) { cursor: pointer; }\n.std-root :is(button, select):disabled { cursor: default; opacity: .55; }\n.std-root :focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }\n.std-root :is(h3, h4, p, ul) { margin: 0; }\n.std-root p { color: var(--sub); line-height: 1.75; }\n.std-root select { color: inherit; background: transparent; font: inherit; border: none; min-width: 0; text-overflow: ellipsis; }\n.std-toolbar, .std-requirement, .std-bed-top, .std-version, .std-modes, .std-hint, .std-intro,\n.std-actions, .std-tabs, .std-footnote, .std-attachment, .std-roles, .std-prompt, .std-create .std-tick {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.std-toolbar { padding: 13px 18px; border-bottom: 1px solid var(--line); }\n.std-toolbar .pg-btn { flex: none; }\n.std-requirement { min-width: 0; font-size: 14px; font-weight: 600; }\n.std-requirement > svg { color: var(--teal); flex: none; }\n.std-requirement select { max-width: 380px; padding: 6px 1px; }\n.std-spacer { flex: 1; }\n.std-layout { display: grid; grid-template-columns: minmax(0, 1fr) clamp(340px, 42%, 465px); }\n.std-bed {\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  align-items: stretch;\n  background-color: #edf2f5;\n  background-image: radial-gradient(#cdd8df 0.75px, transparent 0.95px);\n  background-size: 15px 15px;\n}\n.std-bed-top { padding: 17px 19px 0; justify-content: space-between; gap: 10px; }\n.std-modes, .std-version {\n  border: 1px solid #d6dfe6;\n  border-radius: 9px;\n  background: #fffffff0;\n  padding: 3px;\n  gap: 2px;\n  font-size: 12px;\n}\n.std-modes .pg-btn.std-mode {\n  color: #526477;\n  font-size: 12px;\n  padding: 6px 13px;\n  line-height: 16px;\n  height: 28px;\n  min-height: 0;\n  border: none;\n  border-radius: 6px;\n  background: transparent;\n  box-shadow: none;\n}\n.std-modes .std-mode[aria-pressed=true] { color: #fff; background: #263d50; }\n.std-modes .std-mode[aria-pressed=false]:hover { background: #eff3f6; }\n.std-version { gap: 5px; padding: 0 7px 0 10px; height: 36px; color: #354e60; }\n.std-version select { font-family: var(--mono); font-weight: 600; padding: 5px 1px; min-width: 39px; }\n.std-device { display: grid; place-items: center; flex: 1; padding: 25px 12px 19px; }\n.std-hint { justify-content: center; gap: 6px; color: #516576; font-size: 12px; padding: 0 10px 19px; }\n.std-phone {\n  width: 278px;\n  max-width: 100%;\n  border-radius: 37px;\n  border: 1px solid #455161;\n  box-sizing: border-box;\n  padding: 7px;\n  color: #16253b;\n  background: #142131;\n  box-shadow: inset 0 0 0 2px #596878, inset 0 0 0 3px #101825, 0 12px 24px -9px #1d3b5b47, 0 4px 7px -4px #1d3b5b55;\n}\n.std-display {\n  border-radius: 29px;\n  background: #f6f8fa;\n  min-height: 465px;\n  display: flex;\n  flex-direction: column;\n  overflow: hidden;\n  color-scheme: light;\n  font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;\n}\n.std-system { height: 34px; display: flex; align-items: center; justify-content: space-between; padding: 0 19px; font-size: 11px; font-weight: 700; color: #111821; position: relative; }\n.std-system i { background: #101825; width: 60px; height: 17px; border-radius: 15px; position: absolute; left: calc(50% - 30px); }\n.std-mobile-head { display: flex; align-items: baseline; justify-content: space-between; padding: 10px 16px 12px; font-size: 19px; font-weight: 700; }\n.std-mobile-head span { color: #64728a; font-size: 10px; font-weight: 500; }\n.std-feature { position: relative; margin: 0 11px; box-shadow: 0 3px 13px #132a490f; border-radius: 17px; overflow: hidden; background: white; }\n.std-feature .std-landscape { display: block; width: 100%; height: 197px; }\n.std-first { position: absolute; left: 12px; top: 12px; border: 1px solid #ffffff52; background: #17244166; border-radius: 5px; font-weight: 500; font-size: 10px; padding: 2px 7px; color: white; }\n.std-copy { padding: 13px; overflow-wrap: anywhere; }\n.std-copy h3 { color: #182945; font-size: 17px; font-weight: 700; line-height: 1.4; }\n.std-copy p { color: #566579; font-size: 11px; line-height: 1.6; margin-top: 4px; }\n.std-call { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 5px; margin-top: 16px; }\n.std-tagline { display: flex; align-items: center; gap: 4px; font-size: 10px; color: #586a84; }\n.std-cta {\n  display: inline-flex;\n  gap: 4px;\n  align-items: center;\n  justify-content: center;\n  margin-left: auto;\n  border-radius: 20px;\n  min-width: 75px;\n  padding: 8px 11px;\n  line-height: 16px;\n  color: white;\n  background: #315ec7;\n  border: 0;\n  font-size: 12px;\n  font-weight: 600;\n}\n.std-cta:hover { filter: brightness(.93); }\n.std-cta:active { transform: translateY(1px); }\n.std-phone[data-std-screen="reserved"] .std-cta { background: #e6f4ed; color: #1b6f55; }\n.std-phone[data-std-screen="released"] .std-cta { background: #245ca6; }\n.std-mobile-pager { margin: 18px 0 16px; display: flex; justify-content: center; gap: 5px; }\n.std-mobile-pager > * { height: 4px; width: 4px; background: #c9d3dd; border-radius: 4px; }\n.std-mobile-pager b { width: 15px; background: #4763a4; }\n.std-home { margin: auto auto 8px; background: #111928; width: 85px; height: 4px; border-radius: 4px; }\n.std-panel { min-width: 0; border-left: 1px solid var(--line); display: flex; flex-direction: column; }\n.std-tabs { border-bottom: 1px solid var(--line); gap: 0; padding: 0 13px; }\n.std-tabs .pg-btn.quiet {\n  position: relative;\n  flex: 1;\n  border: none;\n  border-radius: 0;\n  box-shadow: none;\n  padding: 0 6px;\n  height: 52px;\n  background: transparent;\n  color: var(--sub);\n  font-weight: 500;\n  white-space: nowrap;\n}\n.std-tabs .pg-btn.quiet:is([aria-pressed=true], :hover) { color: var(--teal); font-weight: 600; }\n.std-tabs .pg-btn[aria-pressed=true]::after { content: ""; height: 2px; background: currentColor; position: absolute; bottom: -1px; left: 12%; right: 12%; }\n.std-tabs i { width: 6px; height: 6px; border-radius: 50%; background: var(--amber); }\n.std-content, .std-create { display: flex; flex-direction: column; padding: 22px; gap: 18px; flex: 1; min-width: 0; overflow-wrap: anywhere; }\n.std-intro { font-size: 14px; }\n.std-intro > svg { color: var(--teal); flex: none; }\n.std-local { margin-left: auto; flex: none; font-weight: 500; color: var(--teal); font-size: 11px; background: var(--soft); padding: 3px 8px; border-radius: 5px; }\n.std-exchange { display: flex; flex-direction: column; gap: 15px; }\n.std-speech { align-self: end; max-width: 88%; border-radius: 12px 12px 3px 12px; padding: 12px 15px; background: var(--soft); line-height: 1.75; }\n.std-compose { margin: auto 0 0; }\n.std-suggestions { margin-bottom: 11px; }\n.std-suggestions .pg-btn.std-suggest { color: var(--teal); background: transparent; font-weight: 500; border-radius: 15px; font-size: 12px; padding: 6px 11px; line-height: 1.4; white-space: normal; height: auto; text-align: left; }\n.std-suggestions .pg-btn.std-suggest:hover { border-color: var(--teal); background: var(--soft); }\n.std-prompt { padding: 7px; border: 1px solid var(--line); border-radius: 10px; gap: 5px; }\n.std-prompt:focus-within { border-color: var(--teal); }\n.std-prompt input { flex: 1; min-width: 0; color: inherit; font: inherit; border: none; outline: none; padding-left: 6px; background: transparent; }\n.std-prompt .pg-btn { padding: 0; width: 32px; height: 32px; flex: none; }\n.std-content p.std-error { margin-top: 8px; color: var(--red); }\n.std-manual { margin-top: 13px; }\n.std-content summary { color: var(--sub); font-size: 12px; }\n.std-content summary:hover { color: var(--teal); }\n.std-past[open] { max-height: 155px; overflow: auto; }\n.std-past p { font-size: 12px; margin: 8px 0 0; }\n.std-manual form, .std-reply { display: grid; gap: 13px; margin-top: 13px; }\n.std-content label, .std-create label { font-size: 12px; font-weight: 500; color: var(--sub); }\n.std-root .pg-input { display: block; margin-top: 6px; width: 100%; min-height: 34px; color: var(--ink); font-size: 13px; font-weight: 400; background: var(--paper); border: 1px solid var(--line); border-radius: 7px; padding: 6px 9px; }\n.std-root textarea.pg-input { line-height: 1.7; min-height: 68px; height: auto; resize: vertical; }\n.std-bottom { border-top: 1px solid var(--line); padding-top: 14px; }\n.std-footnote { justify-content: space-between; color: var(--sub); font-size: 12px; margin-bottom: 10px; min-height: 26px; }\n.std-footnote .pg-btn.quiet { padding: 2px 0; min-height: 0; height: auto; font-size: 12px; }\n.std-actions { margin-top: auto; flex-wrap: wrap; justify-content: flex-end; }\n.std-bottom .std-actions .pg-btn { flex: 1; }\n.std-diff { display: grid; gap: 10px; }\n.std-diff div { display: flex; align-items: baseline; gap: 10px; border-bottom: 1px solid var(--line); padding: 6px 0 11px; }\n.std-diff span { color: var(--sub); min-width: 84px; }\n.std-diff b { font-weight: 500; }\n.std-prd { gap: 14px; }\n.std-prd h4 { color: var(--ink); margin-bottom: 5px; font-size: 13px; }\n.std-content ul { padding-left: 18px; color: var(--sub); line-height: 1.8; }\n.std-rule { padding-left: 11px; border-left: 2px solid var(--line); font-size: 12px; margin-top: 8px; }\n.std-rule strong { font-weight: 500; }\n.std-options { display: grid; gap: 12px; }\n.std-options .pg-btn { justify-content: flex-start; align-items: center; gap: 14px; white-space: normal; height: auto; padding: 14px 16px; text-align: left; }\n.std-options .pg-btn:hover { background: var(--soft); }\n.std-options .pg-btn svg { color: var(--teal); flex: none; }\n.std-options small { display: block; color: var(--sub); font-size: 12px; margin-top: 5px; font-weight: 400; }\n.std-attachment { color: var(--sub); font-size: 12px; }\n.std-attachment .pg-btn { margin-left: auto; }\n.std-record { color: var(--sub); margin-left: auto; font-size: 12px; max-width: 65%; }\n.std-roles { gap: 5px; }\n.std-roles .pg-btn { font-size: 12px; padding: 5px 9px; }\n.std-roles .pg-btn[aria-pressed=true] { color: var(--teal); background: var(--soft); border-color: transparent; }\n.std-roles span { margin-left: auto; font-size: 12px; color: var(--sub); }\n.std-invitation { padding: 15px; background: var(--canvas); border: 1px solid var(--line); border-radius: 10px; }\n.std-invitation p { font-size: 12px; margin-top: 5px; }\n.std-message { margin: 14px 0; white-space: pre-wrap; }\n.std-invitation .std-attachment { border-top: 1px solid var(--line); padding-top: 8px; }\n.std-reply { margin-top: 0; }\n.std-result ul { margin: 9px 0 15px; font-size: 12px; }\n.std-create { width: min(100%, 510px); margin: 22px auto; }\n.std-create h3, .std-empty h3 { font-size: 17px; color: var(--ink); }\n.std-create .std-tick input { accent-color: var(--teal); }\n.std-empty { min-height: 360px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 35px 20px; gap: 12px; }\n.std-empty > svg { color: var(--teal); }\n.std-empty p { max-width: 310px; margin-bottom: 6px; }\n@container std-work (max-width: 850px) {\n  .std-layout { grid-template-columns: minmax(0, 1fr) 46%; }\n  .std-toolbar { padding: 11px 12px; gap: 6px; }\n  .std-toolbar .pg-btn { font-size: 12px; padding-inline: 9px; }\n  .std-content { padding: 18px 16px; }\n  .std-bed-top { padding: 14px 12px 0; }\n  .std-modes .pg-btn.std-mode { padding-inline: 9px; }\n  .std-tabs { padding: 0 6px; }\n  .std-tabs .pg-btn.quiet { font-size: 12px; }\n}\n@container std-work (max-width: 660px) {\n  .std-layout { grid-template-columns: minmax(0, 1fr); }\n  .std-panel { border-left: none; border-top: 1px solid var(--line); }\n  .std-toolbar { flex-wrap: wrap; }\n  .std-requirement { width: 100%; }\n  .std-bed-top { justify-content: center; flex-wrap: wrap; }\n  .std-device { padding: 16px 9px; }\n}\n';

  // modules/relay.css
  var relay_default = '.rly-root {\n  container-type: inline-size;\n  color: var(--ink);\n  font-size: 13px;\n  line-height: 1.55;\n  overflow-wrap: anywhere;\n}\n.rly-root h3, .rly-root p, .rly-root ol { margin: 0; }\n.rly-root h3 { font-size: 14px; font-weight: 650; }\n.rly-root p { color: var(--sub); }\n.rly-root small, .rly-root time, .rly-muted, .rly-ref, .rly-session {\n  font-size: 12px;\n  color: var(--sub);\n  line-height: 1.5;\n}\n.rly-root svg { flex-shrink: 0; }\n.rly-root button:focus-visible, .rly-root select:focus-visible {\n  outline: 2px solid var(--teal);\n  outline-offset: 3px;\n}\n.rly-line, .rly-top, .rly-session, .rly-ref, .rly-jump {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.rly-line { flex-wrap: wrap; }\n.rly-end { justify-content: flex-end; }\n.rly-top { gap: 12px; padding: 4px 2px 18px; }\n.rly-top > button { margin-left: auto; flex-shrink: 0; }\n.rly-top strong { font-size: 15px; }\n.rly-top p { margin: 3px 0 1px; }\n.rly-identity {\n  align-self: flex-start;\n  flex: 0 0 38px;\n  display: grid;\n  place-items: center;\n  height: 38px;\n  background: var(--soft);\n  color: var(--teal);\n  border-radius: 11px;\n}\n.rly-tag, .rly-count, .rly-status {\n  padding: 2px 8px;\n  border-radius: 7px;\n  background: var(--soft);\n  color: var(--teal);\n  font-size: 12px;\n}\n.rly-status {\n  margin-left: auto;\n  color: var(--amber);\n  background: var(--canvas);\n}\n.rly-received { color: var(--teal); background: var(--soft); }\n.rly-grid {\n  display: grid;\n  grid-template-columns: minmax(0, 1.55fr) minmax(290px, 1fr);\n  align-items: start;\n  gap: 14px;\n}\n.rly-threads, .rly-side, .rly-history { min-width: 0; padding: 16px 18px; }\n.rly-threads .rly-heading, .rly-side > .rly-line:first-child, .rly-history > .rly-line {\n  justify-content: space-between;\n}\n.rly-heading { min-height: 30px; padding-bottom: 10px; }\n.rly-thread { display: grid; gap: 10px; padding: 16px 0; border-top: 1px solid var(--line); }\n.rly-thread:last-child { padding-bottom: 0; }\n.rly-jump {\n  gap: 1px;\n  padding: 3px 0;\n  border: 0;\n  background: transparent;\n  color: var(--teal);\n  font: 600 12px var(--mono);\n  cursor: pointer;\n}\n.rly-jump:hover { text-decoration: underline; }\n.rly-footer { justify-content: space-between; min-width: 0; }\n.rly-session { flex: 1 1 120px; min-width: 0; gap: 5px; white-space: nowrap; }\n.rly-session code {\n  min-width: 0;\n  font: 11px var(--mono);\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.rly-ref { gap: 5px; }\n.rly-preview, .rly-conclusion, .rly-message {\n  display: grid;\n  gap: 6px;\n  border-radius: 8px;\n  padding: 12px;\n  background: var(--canvas);\n}\n.rly-preview { border: 1px solid var(--teal); }\n.rly-preview > span { font-size: 12px; color: var(--sub); }\n.rly-preview p, .rly-message p, .rly-conclusion p { color: var(--ink); }\n.rly-conclusion { background: var(--soft); }\n.rly-conclusion strong { color: var(--teal); }\n.rly-conclusion .rly-line, .rly-preview .rly-line { margin-top: 3px; }\n.rly-side { display: grid; gap: 12px; }\n.rly-select { display: grid; min-width: 0; gap: 6px; color: var(--sub); font-size: 12px; }\n.rly-select select { width: 100%; min-width: 0; font-size: 13px; color: var(--ink); }\n.rly-inbox { padding-top: 14px; border-top: 1px solid var(--line); }\n.rly-inbox > .rly-line { margin-bottom: 8px; }\n.rly-inbox-row { display: grid; justify-items: start; gap: 4px; }\n.rly-inbox-row + .rly-inbox-row { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); }\n.rly-history { margin-top: 14px; }\n.rly-history > p { margin-top: 10px; }\n.rly-history ol { list-style: none; padding: 2px 0 0; }\n.rly-event {\n  display: grid;\n  grid-template-columns: 26px 1fr auto;\n  gap: 10px;\n  position: relative;\n  padding-top: 15px;\n}\n.rly-event:not(:last-child)::before {\n  content: "";\n  position: absolute;\n  left: 12px;\n  top: 40px;\n  bottom: -15px;\n  width: 1px;\n  background: var(--line);\n}\n.rly-marker {\n  display: grid;\n  place-items: center;\n  width: 26px;\n  height: 26px;\n  border-radius: 50%;\n  color: var(--teal);\n  background: var(--soft);\n}\n.rly-event[data-rly-route="held"] .rly-marker { color: var(--amber); background: var(--canvas); }\n.rly-event p { margin: 4px 0; }\n.rly-event time { font-family: var(--mono); }\n@container (max-width: 790px) {\n  .rly-grid { grid-template-columns: minmax(0, 1fr); }\n  .rly-threads, .rly-side, .rly-history { padding: 14px; }\n  .rly-top { flex-wrap: wrap; }\n  .rly-top > div:nth-child(2) { flex: 1 1 320px; }\n}\n';

  // modules/workspace.css
  var workspace_default = '.wsp-root {\n  color: var(--ink);\n  font-size: 13px;\n  line-height: 1.55;\n  overflow-wrap: anywhere;\n  container-type: inline-size;\n  --wsp-edge: color-mix(in srgb, var(--teal) 23%, var(--paper));\n}\n.wsp-root :is(p, ul, form, dl, dd) { margin: 0; }\n.wsp-root :is(b, strong) { font-weight: 610; }\n.wsp-root :is(small, .wsp-caption) { color: var(--sub); font-size: 12px; }\n.wsp-root svg { flex: none; }\n.wsp-root code, .wsp-receipts { font: 12px/1.6 var(--mono); }\n.wsp-root button:not(.pg-btn) {\n  appearance: none;\n  border: 0;\n  background: transparent;\n  font: inherit;\n  color: inherit;\n  cursor: pointer;\n  padding: 0;\n}\n.wsp-root :is(button, summary, input, select):focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }\n.wsp-heading, .wsp-heading strong, .wsp-field, .wsp-alias, .wsp-options, .wsp-link, .wsp-choice, .wsp-status {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.wsp-heading { justify-content: space-between; flex-wrap: wrap; }\n.wsp-heading strong { font-size: 15px; }\n.wsp-root > .wsp-heading { margin-bottom: 10px; }\n.wsp-heading-gap { margin-top: 26px; }\n.wsp-row {\n  display: grid;\n  grid-template-columns: 98px minmax(0, 1fr);\n  gap: 8px;\n  align-items: center;\n  min-height: 44px;\n}\n.wsp-field, .wsp-options { color: var(--sub); }\n.wsp-options { flex-wrap: wrap; }\n.wsp-root button.wsp-choice {\n  justify-content: center;\n  gap: 6px;\n  padding: 6px 11px;\n  border-radius: 8px;\n  border: 1px solid var(--line);\n  font-weight: 520;\n}\n.wsp-root button.wsp-choice:hover { border-color: var(--teal); }\n.wsp-root button.wsp-choice[aria-pressed="true"] {\n  background: var(--soft);\n  border-color: var(--wsp-edge);\n  color: var(--teal);\n}\n.wsp-alias input.pg-input { flex: 1 1 0; min-width: 0; max-width: 320px; font-size: inherit; }\n.wsp-alias button { flex: none; }\n.wsp-root .wsp-link { gap: 4px; color: var(--teal); font-weight: 530; }\n.wsp-root button.wsp-unbind { color: var(--sub); font-size: 12px; padding: 6px; }\n.wsp-root button.wsp-unbind:hover { color: var(--red); }\n.wsp-preview {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  margin-top: 12px;\n  padding: 4px 9px 4px 4px;\n  border: 1px solid var(--line);\n  background: color-mix(in srgb, var(--soft) 40%, var(--paper));\n  border-radius: 11px;\n}\n.wsp-root button.wsp-open {\n  flex: 1;\n  min-width: 0;\n  display: grid;\n  grid-template-columns: auto minmax(0, 1fr) auto;\n  align-items: center;\n  gap: 12px;\n  padding: 9px;\n  text-align: left;\n}\n.wsp-open small { display: block; margin-top: 2px; }\n.wsp-open:hover strong, .wsp-root button.wsp-link:hover { color: var(--teal); text-decoration: underline; }\n.wsp-phone {\n  display: grid;\n  place-items: center;\n  color: var(--teal);\n  width: 38px;\n  height: 44px;\n  border: 1px solid var(--wsp-edge);\n  border-radius: 8px;\n  background: var(--paper);\n}\n.wsp-root .wsp-caption { margin: 10px 0 0; }\n.wsp-detail { border-bottom: 1px solid var(--line); }\n.wsp-docs .wsp-detail:first-child { border-top: 1px solid var(--line); }\n.wsp-detail summary {\n  display: flex;\n  list-style: none;\n  align-items: center;\n  gap: 8px;\n  padding: 11px 2px;\n  cursor: pointer;\n}\n.wsp-detail summary::-webkit-details-marker { display: none; }\n.wsp-detail summary span { font-weight: 550; margin-right: auto; }\n.wsp-detail summary svg { color: var(--muted); }\n.wsp-detail summary:hover, .wsp-detail[open] > summary { color: var(--teal); }\n.wsp-detail[open] > summary svg { transform: rotate(90deg); }\n.wsp-content { padding: 1px 2px 14px; color: var(--sub); }\n.wsp-content b { color: var(--ink); }\n.wsp-content > * + * { margin-top: 8px; }\n.wsp-content ul { list-style: disc; padding-left: 19px; }\n.wsp-content li { margin: 4px 0; }\n.wsp-content li::marker { color: var(--teal); }\n.wsp-content ul.wsp-tree { list-style: none; padding-left: 12px; }\n.wsp-tree li { position: relative; padding: 4px 0 4px 20px; margin: 0; }\n.wsp-tree li::before {\n  content: "";\n  position: absolute;\n  left: 0;\n  top: -50%;\n  height: 100%;\n  width: 12px;\n  border: solid var(--wsp-edge);\n  border-width: 0 0 1px 1px;\n}\n.wsp-tree li:first-child::before { height: 50%; top: 0; }\n\n.wsp-notice {\n  display: flex;\n  align-items: flex-start;\n  gap: 8px;\n  margin-bottom: 20px;\n  color: var(--sub);\n  font-size: 12px;\n}\n.wsp-notice svg { margin-top: 1px; color: var(--teal); }\n.wsp-modes {\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 3px;\n  margin-top: 12px;\n  padding: 3px;\n  background: var(--canvas);\n  border-radius: 10px;\n}\n.wsp-modes button[data-wsp-mode] { padding: 7px 4px; color: var(--sub); border-radius: 7px; }\n.wsp-modes button[data-wsp-mode]:hover { color: var(--teal); }\n.wsp-modes button[data-wsp-mode][aria-pressed="true"] {\n  color: var(--teal);\n  background: var(--paper);\n  font-weight: 610;\n  box-shadow: 0 1px 4px #163a4d16;\n}\n.wsp-status { gap: 5px; font-weight: 550; font-size: 12px; color: var(--amber); }\n.wsp-status[data-wsp-status="ALERT"] { color: var(--red); }\n.wsp-status[data-wsp-status="MATCH"] { color: var(--green); }\n.wsp-finding { display: grid; gap: 4px; padding: 14px 2px; border-bottom: 1px solid var(--line); color: var(--sub); }\n.wsp-finding b { color: var(--ink); font-variant-numeric: tabular-nums; }\n.wsp-cloud { margin-top: 26px; }\n.wsp-cloud select.pg-input { width: auto; max-width: 100%; font-size: 13px; cursor: pointer; padding-block: 5px; }\n.wsp-part { padding: 13px 2px; border-bottom: 1px solid var(--line); }\n.wsp-part p { margin-top: 3px; color: var(--sub); }\n.wsp-table { border-collapse: collapse; font-size: 12px; width: 100%; text-align: left; font-variant-numeric: tabular-nums; }\n.wsp-table :is(th, td) { padding: 7px 8px; border-bottom: 1px solid var(--line); text-align: left; }\n.wsp-table th { background: var(--canvas); font-weight: 550; }\n.wsp-event { display: block; }\n.wsp-table :is(th, td):first-child { width: 4em; white-space: nowrap; }\n.wsp-table tr[data-wsp-mismatch] { color: var(--red); background: color-mix(in srgb, var(--red) 5%, var(--paper)); }\n.wsp-receipts {\n  display: grid;\n  grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);\n  gap: 5px 12px;\n  background: var(--canvas);\n  padding: 12px;\n  border-radius: 8px;\n}\n.wsp-receipts dd { color: var(--ink); }\n.wsp-comparison td { vertical-align: top; }\n.wsp-step { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 8px; margin-top: 4px; }\n@container (max-width: 430px) {\n  .wsp-row { grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 6px 0; }\n  .wsp-modes { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n  .wsp-root button.wsp-open { grid-template-columns: minmax(0, 1fr) auto; gap: 5px; }\n  .wsp-phone { display: none; }\n  .wsp-receipts { grid-template-columns: minmax(0, 1fr); }\n  .wsp-receipts dd:not(:last-child) { margin-bottom: 4px; }\n  .wsp-table :is(th, td) { padding: 5px 3px; }\n}\n';

  // ui/monitor.css
  var monitor_default = ".pg-scope .pg-top .pg-signal {padding:0 9px;font-size:12px;min-height:28px;line-height:1.4;gap:6px;white-space:nowrap}\n.pg-scope .pg-top .pg-flag{color:var(--amber);background:var(--warnbg)}\n.pg-scope .pg-top button.pg-connect{display:flex;align-items:center;gap:7px;color:var(--sub);border-radius:6px;font-size:12px;min-height:28px;padding:0 5px}\n.pg-scope .pg-top button.pg-connect:hover{background:var(--canvas)}\n.pg-brief{width:min(660px,95%);max-height:93%;padding:18px 24px}\n.pg-brief h3{font-size:14px;margin:6px 0}\n.pg-brief header{margin-bottom:6px;color:var(--teal)}\n.pg-brief h2{color:var(--ink)}\n.pg-brief-numbers{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0;background:var(--soft);padding:13px 17px;border-radius:11px}\n.pg-brief-numbers>div{display:flex;flex-direction:column;align-items:center;gap:3px}\n.pg-brief-numbers b{font:550 23px/1.2 var(--serif);color:var(--teal)}\n.pg-brief-numbers span,.pg-brief-list p,.pg-brief-foot,.pg-service p{font-size:12px;color:var(--sub)}\n.pg-brief-list{margin:15px 0 6px}\n.pg-brief-list p,.pg-brief-foot{margin-top:8px}\n.pg-brief-list .pg-btn.quiet{min-height:28px;font-size:12px}\n.pg-scope .pg-feed-row{display:grid;align-items:center;width:100%;border-bottom:1px solid var(--rule);grid-template-columns:68px 1fr minmax(70px,32%) 14px;gap:9px;text-align:left;color:var(--sub);padding:9px 0;font-size:12px}\n.pg-feed-row b,.pg-feed-row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.pg-feed-row b{color:var(--ink);font-weight:550;font-size:13px}\n.pg-feed-row span:not(.pg-code){text-align:right}\n.pg-feed-row:hover b{color:var(--teal)}\n.pg-signal-box{display:flex;align-items:center;gap:7px;flex-wrap:wrap;background:var(--warnbg);border:1px solid var(--hotline);color:var(--amber);border-radius:10px;padding:9px 12px;margin-bottom:8px}\n.pg-signal-box .pg-btn{margin-left:auto}\n.pg-service-list{margin:12px 0}\n.pg-service{padding:10px 0;border-top:1px solid var(--line)}\n.pg-service .pg-pill{font-size:11px;padding:1px 5px}\n.pg-service p{margin:4px 0 0}\n@container pg (max-width:700px){\n .pg-top .pg-connect span{display:none}\n .pg-scope .pg-top .pg-signal{padding:0 5px}\n .pg-brief{padding:13px}\n .pg-brief-numbers{padding:10px 6px}\n .pg-brief-numbers span{font-size:11px}\n}\n@container pg (max-width:450px){\n .pg-top .pg-slash,.pg-top .pg-slash+span{display:none}\n .pg-brief-numbers{grid-template-columns:repeat(2,1fr)}\n .pg-scope .pg-feed-row{grid-template-columns:56px 1fr 14px}\n .pg-feed-row span:not(.pg-code){display:none}\n}\n";

  // modules/devices.css
  var devices_default = '.pgd-root {\n  container-type: inline-size;\n  color: var(--ink);\n  font-size: 13px;\n  line-height: 1.5;\n  overflow-wrap: anywhere;\n  background: var(--paper);\n  border: 1px solid var(--line);\n  border-radius: 12px;\n  min-width: 0;\n}\n.pgd-root code { font: 12px/1.4 var(--mono); }\n.pgd-root :is(button, select) { min-width: 0; }\n.pgd-root :is(strong, b) { font-weight: 610; }\n.pgd-root :is(button, select):focus-visible { outline: 2px solid var(--teal); outline-offset: 1px; z-index: 2; }\n.pgd-root :is(small, time) { color: var(--sub); font-size: 12px; }\n.pgd-bar, .pgd-footer, .pgd-between, .pgd-tabs, .pgd-play, .pgd-verdict, .pgd-branch { display: flex; align-items: center; gap: 8px; }\n.pgd-bar { flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid var(--line); }\n.pgd-bar select.pg-input { width: auto; max-width: min(100%, 355px); text-overflow: ellipsis; }\n.pgd-between { flex-wrap: wrap; justify-content: space-between; }\n.pgd-between > span { display: inline-flex; align-items: center; gap: 6px; }\n.pgd-split { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(358px, 1fr); }\n.pgd-footer { padding: 10px 16px; border-top: 1px solid var(--line); color: var(--sub); font-size: 12px; }\n.pgd-footer svg { flex: none; color: var(--teal); }\n.pgd-warning { padding: 16px; color: var(--red); }\n.pgd-canvas {\n  display: grid;\n  grid-template-rows: auto minmax(350px, 1fr) auto;\n  border-right: 1px solid var(--line);\n  background: var(--canvas);\n  padding: 14px 16px;\n  min-width: 0;\n}\n.pgd-hint { color: var(--sub); font-size: 12px; }\n.pgd-hint span:first-child { color: var(--teal); font-weight: 560; }\n.pgd-current { color: var(--sub); font-size: 12px; }\n.pgd-current code { color: var(--teal); }\n.pgd-stage { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; min-width: 0; padding: 9px 0; }\n.pgd-frame {\n  width: min(100%, 530px);\n  min-width: 0;\n  aspect-ratio: 1.6;\n  min-height: 232px;\n  padding: 8px;\n  background: #192632;\n  border: 1px solid #52616d;\n  border-radius: 18px;\n  box-shadow: 0 8px 17px #18253926;\n  container-type: inline-size;\n}\n.pgd-frame[data-dev-screen="phone"] {\n  width: min(100%, 172px);\n  aspect-ratio: auto;\n  height: 358px;\n  padding: 6px;\n  border-radius: 23px;\n}\n.pgd-glass {\n  display: grid;\n  grid-template-rows: auto minmax(0, 1fr) auto;\n  height: 100%;\n  padding: 0 11px;\n  border-radius: 11px;\n  background: color-mix(in srgb, var(--soft) 80%, var(--paper));\n  font-size: clamp(11px, 2.75cqi, 14px);\n  line-height: 1.35;\n}\n.pgd-mast { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; padding-block: .8em .7em; }\n.pgd-mast strong { font-size: 1.25em; letter-spacing: -.02em; }\n.pgd-mast span, .pgd-feed button > span, .pgd-feed button > small { font-size: .92em; color: var(--sub); }\n.pgd-feed {\n  display: grid;\n  grid-template-columns: 1.06fr 1fr;\n  grid-template-rows: repeat(6, minmax(0, 1fr));\n  gap: 7px;\n  min-width: 0;\n}\n.pgd-feed :is(button, .pgd-game, .pgd-transit) { min-height: 0; min-width: 0; border-radius: 9px; }\n.pgd-feed button { position: relative; }\n.pgd-feed button:is(:hover, [aria-pressed="true"]) {\n  outline: 2px solid var(--teal);\n  outline-offset: 1px;\n  z-index: 1;\n}\n.pgd-feed button[aria-pressed="true"]::after {\n  content: "";\n  position: absolute;\n  top: 4px; right: 4px;\n  height: 7px; width: 7px;\n  background: var(--teal);\n  box-shadow: 0 0 0 1px var(--paper);\n  border-radius: 50%;\n}\n.pgd-art { display: block; width: 100%; height: 100%; }\n.pgd-game {\n  grid-column: 1;\n  grid-row: 1 / span 4;\n  display: grid;\n  grid-template-rows: minmax(0, 1fr) auto;\n  background: #163453;\n  color: #fff;\n}\n.pgd-game [data-dev-hit="game"] {\n  display: flex;\n  flex-direction: column;\n  justify-content: flex-start;\n  align-items: flex-start;\n  padding: .8em .9em;\n  isolation: isolate;\n}\n.pgd-game .pgd-art { position: absolute; inset: 0; z-index: -1; border-radius: inherit; }\n.pgd-game [data-dev-hit="game"]::before {\n  content: "";\n  position: absolute;\n  inset: 0;\n  z-index: -1;\n  border-radius: inherit;\n  background: linear-gradient(90deg, #122d4ebd 0%, transparent 73%);\n}\n.pgd-game [data-dev-hit="game"] > span { color: #dceaf6; }\n.pgd-game [data-dev-hit="game"] b { font-size: 1.35em; font-family: var(--serif); }\n.pgd-game [data-dev-hit="reserve"] { margin: 4px; padding: .28em .8em; border-radius: 6px; text-align: center; }\n.pgd-transit {\n  grid-row: 5 / span 2;\n  grid-column: 1;\n  display: flex;\n  align-items: center;\n  gap: 2px;\n  padding: 4px;\n  background: var(--paper);\n}\n.pgd-transit [data-dev-hit="service"] { flex: 1; display: grid; grid-template-columns: auto 1fr; gap: 1px 4px; align-items: center; padding: .24em; }\n.pgd-transit [data-dev-hit="service"] svg { color: var(--teal); }\n.pgd-transit [data-dev-hit="service"] small { grid-column: 1 / -1; }\n.pgd-transit [data-dev-hit="retry"] { color: var(--teal); padding: .4em; background: var(--soft); border-radius: 6px; }\n.pgd-feed [data-dev-hit^="slot-"] {\n  grid-column: 2;\n  grid-row: span 3;\n  display: grid;\n  grid-template-columns: 35% minmax(0, 1fr);\n  grid-template-rows: 1fr 1fr;\n  align-items: end;\n  gap: 3px .55em;\n  padding: .65em;\n  background: var(--paper);\n}\n.pgd-feed [data-dev-hit^="slot-"] b { align-self: start; }\n.pgd-feed [data-dev-hit^="slot-"] .pgd-art { grid-row: 1 / -1; border-radius: 5px; min-height: 0; }\n.pgd-gesture { width: 18%; height: 3px; border-radius: 2px; margin: 7px auto 5px; background: var(--muted); }\n.pgd-frame[data-dev-screen="phone"] .pgd-glass { border-radius: 17px; padding: 0 8px; }\n.pgd-frame[data-dev-screen="phone"] .pgd-feed { grid-template-columns: 100%; grid-template-rows: 1.6fr 1fr 1fr 1fr; }\n.pgd-frame[data-dev-screen="phone"] .pgd-feed > * { grid-column: 1; grid-row: auto; }\n.pgd-frame[data-dev-screen="phone"] .pgd-gesture { width: 36%; }\n.pgd-inspector { padding: 0 clamp(14px, 1.8cqi, 26px) 12px; min-width: 0; }\n.pgd-tabs { gap: clamp(12px, 2.1cqi, 25px); border-bottom: 1px solid var(--line); }\n.pgd-tabs button { min-height: 43px; border-bottom: 2px solid transparent; color: var(--sub); font-weight: 550; }\n.pgd-tabs button[aria-pressed="true"], .pgd-tabs button:hover { color: var(--teal); border-color: currentColor; }\n.pgd-play { justify-content: space-between; margin: 12px 0; flex-wrap: wrap; }\n.pgd-play select.pg-input { flex: 1 1 auto; font-size: 13px; }\n.pgd-note {\n  min-height: 56px;\n  padding: 9px 11px;\n  margin-bottom: 8px;\n  background: var(--canvas);\n  border-radius: 7px;\n  font-size: 12px;\n  color: var(--sub);\n}\n.pgd-note b { color: var(--ink); }\n.pgd-note .pgd-between { margin-bottom: 3px; }\n.pgd-verdict { font-size: 12px; color: var(--amber); gap: 4px; }\n.pgd-verdict[data-dev-verdict="ALERT"] { color: var(--red); }\n.pgd-verdict[data-dev-verdict="MATCH"] { color: var(--green); }\n.pgd-line {\n  display: grid;\n  grid-template-columns: 1.5em minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);\n  align-items: center;\n  gap: 5px;\n  padding: 4px 6px;\n  width: 100%;\n  border-radius: 6px;\n  min-height: 30px;\n  font-size: 12px;\n  font-variant-numeric: tabular-nums;\n}\n.pgd-line span:first-child, .pgd-legend { color: var(--sub); }\n.pgd-line code { display: flex; align-items: center; gap: 3px; min-width: 0; }\n.pgd-root button.pgd-line:is(:hover,[aria-pressed="true"]), .pgd-root .pgd-group button:is(:hover,[aria-pressed="true"]), .pgd-runs button:is(:hover,[aria-pressed="true"]) { background: var(--soft); color: var(--teal); }\n.pgd-line[data-dev-mismatch] code:last-child { color: var(--red); font-weight: 600; }\n.pgd-branch { padding: 14px 0 7px; }\n.pgd-group { padding: 2px 0 0 15px; margin-left: 7px; border-left: 1px solid var(--line); }\n.pgd-group > div, .pgd-group button { display: flex; gap: 8px; align-items: center; justify-content: space-between; min-height: 30px; }\n.pgd-group > div { color: var(--sub); font-size: 12px; }\n.pgd-group button { position: relative; display: flex; width: 100%; padding: 5px 9px; border-radius: 6px; }\n.pgd-group button::before { position: absolute; content: ""; right: 100%; top: 50%; width: 15px; height: 1px; background: var(--line); }\n.pgd-detail { margin-top: 12px; padding: 11px 12px 6px; border-radius: 8px; background: var(--canvas); }\n.pgd-detail code { color: var(--sub); }\n.pgd-detail .pg-btn.quiet { padding-left: 0; }\n.pgd-empty { display: grid; justify-items: center; align-content: center; gap: 12px; min-height: 340px; text-align: center; color: var(--sub); }\n.pgd-empty b { color: var(--ink); }\n.pgd-history p { margin: 13px 0 6px; color: var(--sub); font-size: 12px; }\n.pgd-runs { max-height: 353px; overflow-y: auto; }\n.pgd-runs button { display: grid; width: 100%; gap: 4px; padding: 11px 8px; border-top: 1px solid var(--line); }\n.pgd-runs code { color: var(--sub); }\n@container (max-width: 665px) {\n  .pgd-split { grid-template-columns: 1fr; }\n  .pgd-canvas { grid-template-rows: auto minmax(0, 1fr) auto; border-right: 0; border-bottom: 1px solid var(--line); }\n  .pgd-frame[data-dev-screen="tablet"] { max-width: 416px; }\n  .pgd-bar .pg-grow { display: none; }\n}\n@container (max-width: 395px) {\n  .pgd-bar, .pgd-footer, .pgd-canvas { padding: 10px; }\n  .pgd-bar select.pg-input { order: 1; flex: 1 0 100%; }\n  .pgd-frame[data-dev-screen="tablet"] { min-height: 242px; padding: 5px; }\n  .pgd-transit [data-dev-hit="service"] svg { display: none; }\n  .pgd-transit [data-dev-hit="service"] { display: flex; flex-direction: column; align-items: flex-start; }\n  .pgd-glass { padding: 0 8px; }\n  .pgd-line { grid-template-columns: 1em minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); padding-inline: 3px; }\n  .pgd-line code { font-size: 11px; }\n  .pgd-root .pgd-tabs { flex-wrap: wrap; gap: 6px; }\n}\n';

  // modules/team.css
  var team_default = ".team-root {\n  display: grid;\n  gap: 14px;\n  container: team / inline-size;\n  font-size: 13px;\n  color: var(--ink);\n  line-height: 1.55;\n}\n.team-root, .team-root * { min-width: 0; }\n.team-root :is(button, input, select, textarea):focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }\n.team-root :is(p, b, summary, code, pre) { overflow-wrap: anywhere; }\n.team-root :is(small, summary, .team-sub, header > span, .team-editor p) { font-size: 12px; color: var(--sub); }\n.team-root h3, .team-line, .team-lookup, .team-meta, .team-meta button, .team-deps, .team-deps button,\n.team-person, .team-selection, .team-warning, .team-node-head, .team-disclosure {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.team-root h3 { font-size: 15px; font-weight: 600; }\n.team-root h3 svg { color: var(--teal); }\n.team-roster, .team-flow, .team-evidence, .team-feedback { padding: 16px 19px; }\n.team-roster .pg-btn, .team-lookup button { flex-shrink: 0; }\n.team-line > select { flex: 1; width: 0; }\n.team-lookup { flex: 0 1 270px; gap: 6px; }\n.team-lookup input { width: 100%; }\n.team-meta, .team-deps, .team-warning, .team-selection, .team-disclosure { flex-wrap: wrap; }\n.team-meta { margin-top: 11px; color: var(--sub); font-size: 12px; gap: 6px 12px; }\n.team-meta code { font: 12px var(--mono); background: var(--canvas); padding: 3px 6px; border-radius: 4px; }\n.team-meta button, .team-deps button { color: var(--teal); gap: 4px; }\n.team-meta button:hover, .team-deps button:hover { text-decoration: underline; }\n.team-editor { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); }\n.team-aliases { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }\n.team-aliases label { display: flex; align-items: center; gap: 8px; white-space: nowrap; }\n.team-aliases input { flex: 1; }\n.team-editor p { margin-top: 8px; }\n.team-editor .pg-row > span { font-size: 12px; }\n.team-bindings { display: grid; gap: 6px; margin: 14px 0; }\n.team-bindings > div { display: grid; grid-template-columns: 47px 118px 1fr; align-items: center; gap: 9px; }\n.team-bindings .pg-input { height: 33px; }\n.team-graph {\n  --step-gap: clamp(18px, 3cqi, 38px);\n  --wire: color-mix(in srgb, var(--teal) 35%, var(--line));\n  margin: 14px 0 17px;\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: var(--step-gap);\n}\n.team-graph.team-series { grid-template-columns: repeat(5, minmax(0, 1fr)); }\n.team-stage { position: relative; display: flex; flex-direction: column; justify-content: center; gap: 10px; }\n.team-stage:not(:first-child)::before, .team-graph:not(.team-series) .team-stage:nth-child(2)::after {\n  position: absolute;\n  content: '';\n  top: 50%;\n  right: 100%;\n  width: var(--step-gap);\n  border-top: 1px solid var(--wire);\n}\n.team-graph:not(.team-series) .team-stage:nth-child(2)::after {\n  right: auto;\n  left: 100%;\n  width: calc(var(--step-gap) / 2);\n}\n.team-graph:not(.team-series) .team-stage:last-child::before { width: calc(var(--step-gap) / 2); }\n.team-graph .team-fork::before, .team-graph .team-fork::after {\n  position: absolute;\n  content: '';\n  top: calc(25% - 2.5px);\n  bottom: calc(25% - 2.5px);\n  width: calc(var(--step-gap) / 2);\n  border-block: 1px solid var(--wire);\n}\n.team-graph .team-fork::before { border-left: 1px solid var(--wire); border-radius: 7px 0 0 7px; }\n.team-graph .team-fork::after { left: 100%; border-right: 1px solid var(--wire); border-radius: 0 7px 7px 0; }\n.team-root .team-node {\n  display: grid;\n  gap: 3px;\n  color: var(--ink);\n  background: var(--paper);\n  border: 1px solid var(--line);\n  border-radius: 10px;\n  padding: 10px 13px;\n  width: 100%;\n  text-align: left;\n}\n.team-root .team-node:hover { border-color: var(--teal); }\n.team-root .team-node[aria-pressed=true] { border-color: var(--teal); background: var(--soft); }\n.team-node-head { justify-content: space-between; color: var(--sub); font-size: 12px; }\n.team-node-head small { font-size: 11.5px; }\n.team-node[data-team-status=recorded] small { color: var(--green); }\n.team-node:is([data-team-status=blocked], [data-team-status=stale], [data-team-status=unbound]) small { color: var(--amber); }\n.team-node[data-team-status=ready] small { color: var(--teal); font-weight: 600; }\n.team-node b { font-size: 14px; font-weight: 600; }\n.team-person { font-size: 12px; gap: 4px; color: var(--sub); }\n.team-selection { border-top: 1px solid var(--rule); padding-top: 11px; gap: 4px 14px; }\n.team-selection b { font-weight: 550; }\n.team-selection .pg-check { gap: 4px; }\n.team-selection input { margin: 0; }\n.team-selection .pg-check:has(input:disabled) { color: var(--muted); cursor: not-allowed; }\n.team-disclosure { gap: 6px 12px; margin-top: 7px; color: var(--sub); font-size: 12px; }\n.team-root summary { cursor: pointer; }\n.team-disclosure summary { color: var(--teal); }\n.team-disclosure details[open] { flex-basis: 100%; }\n.team-disclosure pre { white-space: pre-wrap; background: var(--canvas); padding: 10px 12px; border-radius: 8px; font: inherit; color: var(--ink); margin: 7px 0 3px; }\n.team-warning { color: var(--amber); margin-top: 10px; padding: 10px; border-radius: 8px; background: var(--warnbg); }\n.team-bottom { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); }\n.team-feedback { border-left: 1px solid var(--line); }\n.team-evidence p, .team-feedback p, .team-session .team-sub { margin-top: 6px; }\n.team-evidence header, .team-feedback header { min-height: 30px; }\n.team-root .team-evidence textarea.pg-input { display: block; width: 100%; margin: 12px 0 10px; min-height: 66px; }\n.team-evidence select { max-width: 150px; }\n.team-deps { color: var(--sub); font-size: 12px; gap: 5px 10px; margin: 8px 0 0; }\n.team-warn { color: var(--amber); }\n.team-history details { border-top: 1px solid var(--line); padding-top: 10px; margin-top: 12px; }\n.team-history details p { white-space: pre-wrap; }\n.team-session { padding: 9px 0 12px; border-bottom: 1px solid var(--rule); }\n.team-session b { font-size: 13px; font-weight: 550; }\n.team-session + .team-session { margin-top: 4px; }\n@container team (max-width: 820px) {\n  .team-roster, .team-flow, .team-evidence, .team-feedback { padding: 13px 14px; }\n  .team-lookup { flex-basis: 201px; }\n  .team-selection { gap: 4px 9px; }\n  .team-root .team-node { padding: 8px 9px; }\n  .team-graph { --step-gap: 17px; }\n  .team-node-head { gap: 3px; }\n  .team-evidence select { flex-basis: 100%; }\n  .team-selection .pg-btn { padding-inline: 9px; }\n}\n@container team (max-width: 680px) {\n  .team-root .team-node { padding-inline: 7px; }\n  .team-node-head small { font-size: 11px; }\n  .team-selection .pg-grow { display: none; }\n  .team-selection .pg-btn { margin-left: auto; }\n  .team-line { flex-wrap: wrap; }\n  .team-evidence select.pg-input { max-width: 100%; }\n  .team-roster .pg-btn { padding-inline: 9px; }\n  .team-bottom { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }\n}\n@container team (max-width: 570px) {\n  .team-graph, .team-graph.team-series { display: flex; flex-direction: column; gap: 12px; }\n  .team-graph .team-stage::before, .team-graph .team-stage::after { display: none; }\n  .team-stage.team-fork { flex-direction: row; }\n  .team-root .team-node { grid-template-columns: 1fr 1fr 1fr; align-items: center; gap: 10px; }\n  .team-root .team-fork .team-node { grid-template-columns: 1fr; gap: 4px; }\n  .team-line > select { flex: 1 0 100%; }\n  .team-lookup { flex: 1; }\n  .team-bottom, .team-aliases { grid-template-columns: minmax(0, 1fr); }\n  .team-feedback { border-left: 0; border-top: 1px solid var(--line); }\n  .team-bindings > div { grid-template-columns: 47px 1fr; }\n  .team-bindings input { grid-column: 1 / -1; }\n}\n";

  // modules/designer.css
  var designer_default = '.dsn-root {\n  container: dsn-workspace / inline-size;\n  color: var(--ink);\n  font-size: 13px;\n  overflow: hidden;\n}\n.dsn-root [data-palette=indigo] { --dc-base: #4358af; --dc-deep: #16204e; --dc-lite: #aabbff; }\n.dsn-root [data-palette=pine] { --dc-base: #096d5d; --dc-deep: #053b36; --dc-lite: #bfe5ce; }\n.dsn-root [data-palette=clay] { --dc-base: #a14532; --dc-deep: #502a28; --dc-lite: #ffe6c5; }\n.dsn-toolbar, .dsn-current, .dsn-preview-bar, .dsn-hint, .dsn-tabs, .dsn-line, .dsn-swatches,\n.dsn-history, .dsn-command-row, .dsn-label, .dsn-cta, .dsn-swatches button, .dsn-samples button {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.dsn-toolbar { padding: 13px 17px; border-bottom: 1px solid var(--line); }\n.dsn-current { min-width: 0; margin-right: auto; font-size: 14px; font-weight: 600; }\n.dsn-current svg, .dsn-label svg { color: var(--teal); }\n.dsn-current select { min-width: 0; width: 100%; color: var(--ink); background: var(--paper); border: 0; padding: 5px 2px; text-overflow: ellipsis; }\n.dsn-toolbar .pg-btn, .dsn-toolbar .pg-input { flex: none; }\n.dsn-toolbar .pg-input { font-size: 12px; }\n.dsn-work { display: grid; grid-template-columns: minmax(0, 1fr) clamp(330px, 41%, 435px); }\n.dsn-canvas {\n  background-color: var(--canvas);\n  background-image: linear-gradient(color-mix(in srgb,var(--sub) 6%,transparent) 1px,transparent 1px),\n    linear-gradient(90deg,color-mix(in srgb,var(--sub) 6%,transparent) 1px,transparent 1px);\n  background-position: center;\n  background-size: 24px 24px;\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n  padding: 19px;\n}\n.dsn-preview { flex: 1; display: flex; flex-direction: column; min-width: 0; }\n.dsn-preview-bar { justify-content: space-between; flex-wrap: wrap; }\n.dsn-preview-bar .pg-seg { background: var(--paper); border: 1px solid var(--line); }\n.dsn-preview-bar .pg-seg button[aria-pressed=true] { background: var(--soft); color: var(--teal); box-shadow: none; }\n.dsn-stage {\n  flex: 1;\n  min-width: 0;\n  display: grid;\n  place-items: center;\n  padding-block: 29px 20px;\n  container: dsn-stage / inline-size;\n}\n.dsn-card {\n  --dc-round: 20px;\n  --dc-time: 400ms;\n  width: min(100%, 405px);\n  min-width: 0;\n  background: var(--paper);\n  border-radius: var(--dc-round);\n  overflow: hidden;\n  box-shadow: 0 0 0 1px color-mix(in srgb,var(--line) 75%,transparent), 0 17px 32px -14px #18254042, 0 6px 14px -9px #1825402b;\n}\n.dsn-card[data-radius="12"] { --dc-round: 12px; }\n.dsn-card[data-radius="28"] { --dc-round: 28px; }\n.dsn-card[data-duration="200"] { --dc-time: 200ms; }\n.dsn-card[data-duration="650"] { --dc-time: 650ms; }\n.dsn-image { position: relative; aspect-ratio: 2 / 1; width: 100%; min-width: 0; overflow: hidden; }\n.dsn-root .dsn-art { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }\n.dsn-copy { min-width: 0; padding: 17px 20px 20px; display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 5px 12px; overflow-wrap: anywhere; }\n.dsn-caption { grid-column: 1/-1; font-size: 11px; font-weight: 600; line-height: 1.5; color: color-mix(in srgb,var(--dc-base) 60%,var(--ink)); }\n.dsn-copy h3 { grid-column: 1; font-size: 20px; line-height: 1.34; letter-spacing: -.35px; font-weight: 650; }\n.dsn-copy p { grid-column: 1; font-size: 12px; line-height: 1.55; color: var(--sub); }\n.dsn-card .dsn-cta {\n  grid-column: 2;\n  grid-row: 2 / span 2;\n  justify-content: center;\n  gap: 2px;\n  border: none;\n  padding: 10px 12px 10px 15px;\n  color: white;\n  background: var(--dc-base);\n  border-radius: 25px;\n  line-height: 1.4;\n  font-size: 13px;\n  font-weight: 560;\n  max-width: 135px;\n}\n.dsn-cta:hover { filter: brightness(1.1); }\n.dsn-cta:active { transform: translateY(1px); }\n.dsn-card[data-template=article] .dsn-copy h3 { font-family: var(--serif); font-weight: 700; letter-spacing: .3px; }\n.dsn-card[data-template=article] .dsn-cta { border-radius: 7px; }\n.dsn-card[data-layout=split] { display: grid; grid-template-columns: 43% minmax(0,1fr); }\n.dsn-card[data-layout=split] .dsn-image { aspect-ratio: auto; min-height: 188px; }\n.dsn-card[data-layout=split] .dsn-copy { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 8px; padding: 22px 18px; }\n.dsn-card[data-layout=split] .dsn-cta { margin-top: 8px; }\n.dsn-card[data-layout=compact] { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 13px; align-items: center; padding: 14px; }\n.dsn-card[data-layout=compact] .dsn-image { aspect-ratio: 1; border-radius: calc(var(--dc-round) * .66); }\n.dsn-card[data-layout=compact] .dsn-copy { padding: 0; gap: 5px 8px; }\n.dsn-card[data-layout=compact] h3 { font-size: 16px; }\n.dsn-card[data-layout=compact] .dsn-caption { display: none; }\n.dsn-card[data-layout=compact] .dsn-cta { grid-row: 1 / span 2; font-size: 12px; padding: 8px 10px; }\n.dsn-card[data-layout=compact] .dsn-cta svg { display: none; }\n.dsn-hint { justify-content: center; font-size: 12px; color: var(--sub); gap: 5px; margin: 0 0 22px; }\n.dsn-samples {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 8px;\n  width: min(100%, 525px);\n  margin: 0 auto;\n}\n.dsn-samples button {\n  justify-content: center;\n  min-width: 0;\n  padding: 9px;\n  gap: 9px;\n  font-size: 12px;\n  font-weight: 550;\n  line-height: 1.4;\n  background: var(--paper);\n  border: 1px solid var(--line);\n  border-radius: 10px;\n}\n.dsn-samples button[aria-pressed=true] { color: var(--teal); border-color: var(--teal); box-shadow: inset 0 0 0 .5px var(--teal); }\n.dsn-samples button:hover { background: var(--soft); }\n.dsn-mini { position: relative; width: 43px; aspect-ratio: 1; border-radius: 8px; overflow: hidden; }\n.dsn-samples small { display: block; margin-top: 3px; color: var(--muted); font: 11px/1.3 var(--mono); }\n.dsn-panel { min-width: 0; display: flex; flex-direction: column; min-height: 550px; border-left: 1px solid var(--line); }\n.dsn-tabs { border-bottom: 1px solid var(--line); padding-inline: 14px; }\n.dsn-tabs button { position: relative; flex: 1; text-align: center; height: 51px; font-size: 13px; font-weight: 500; color: var(--sub); }\n.dsn-tabs button:is([aria-pressed=true],:hover) { color: var(--teal); font-weight: 600; }\n.dsn-tabs button[aria-pressed=true]::after { content: ""; position: absolute; height: 2px; border-radius: 2px; left: 10%; right: 10%; bottom: -1px; background: currentColor; }\n.dsn-fields { display: grid; grid-template-columns: minmax(0,1fr); margin: 0; padding: 20px; min-width: 0; border: none; gap: 14px; }\n.dsn-line { justify-content: space-between; flex-wrap: wrap; }\n.dsn-line > span, .dsn-field { font-size: 12px; color: var(--sub); }\n.dsn-line > span { min-width: 46px; }\n.dsn-line .pg-input { flex: 1; }\n.dsn-line .pg-seg button { font-size: 12px; }\n.dsn-swatches { flex-wrap: wrap; gap: 2px; }\n.dsn-swatches button { gap: 5px; font-size: 12px; padding: 6px 8px; border: 1px solid transparent; border-radius: 7px; }\n.dsn-swatches button:hover { background: var(--canvas); }\n.dsn-swatches button[aria-pressed=true] { border-color: var(--line); background: var(--canvas); font-weight: 600; }\n.dsn-swatches i { display: inline-block; width: 14px; height: 14px; border-radius: 50%; background: var(--dc-base); box-shadow: inset 0 0 0 1px #ffffff29; }\n.dsn-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 9px; }\n.dsn-field { display: grid; gap: 6px; }\n.dsn-field select.pg-input { padding: 0 7px; font-size: 12px; color: var(--ink); width: 100%; }\n.dsn-command { margin: auto 20px 0; padding-top: 16px; border-top: 1px solid var(--line); }\n.dsn-label { gap: 5px; flex-wrap: wrap; }\n.dsn-label span { font-size: 11px; color: var(--sub); margin-left: auto; }\n.dsn-command-row { margin: 11px 0 8px; }\n.dsn-command-row input { flex: 1; }\n.dsn-command .dsn-suggest { color: var(--teal); font-size: 12px; padding: 3px 0; }\n.dsn-command .dsn-suggest:hover { text-decoration: underline; }\n.dsn-status { font-size: 12px; color: var(--sub); margin: 10px 20px 15px; min-height: 19px; overflow-wrap: anywhere; }\n.dsn-status[data-kind=error], .dsn-error { color: var(--red); }\n.dsn-error { padding: 18px; text-align: center; }\n.dsn-history { flex-wrap: wrap; margin: 14px 19px 0; padding: 9px 12px; gap: 6px; color: var(--sub); font-size: 12px; background: var(--canvas); border-radius: 8px; }\n.dsn-history .pg-btn { font-size: 12px; min-height: 28px; padding: 0 8px; }\n.dsn-json { padding: 18px 20px 5px; display: flex; flex-direction: column; flex: 1; gap: 14px; }\n.dsn-json p { color: var(--sub); font-size: 12px; line-height: 1.7; }\n.dsn-json textarea { color: var(--ink); background: var(--canvas); border: 1px solid var(--line); border-radius: 8px; padding: 14px; font: 12px/1.72 var(--mono); flex: 1; min-height: 310px; resize: vertical; width: 100%; }\n@keyframes dsn-rise { from { opacity: .2; transform: translateY(13px); } }\n@keyframes dsn-zoom { from { transform: scale(1.13); } }\n@keyframes dsn-fade { from { opacity: .15; } }\n@media (prefers-reduced-motion: no-preference) {\n  .dsn-card[data-motion=rise] { animation: dsn-rise var(--dc-time) ease-out; }\n  .dsn-card[data-motion=zoom] .dsn-art { animation: dsn-zoom var(--dc-time) ease-out; }\n  .dsn-card[data-motion=fade] { animation: dsn-fade var(--dc-time) ease-out; }\n}\n@container dsn-workspace (max-width: 870px) {\n  .dsn-toolbar { padding: 11px 12px; gap: 6px; }\n  .dsn-toolbar .pg-btn, .dsn-toolbar .pg-input { padding-inline: 8px; font-size: 12px; }\n  .dsn-current { font-size: 13px; gap: 5px; }\n  .dsn-canvas { padding: 14px; }\n  .dsn-preview-bar .pg-seg button { font-size: 12px; padding: 0 7px; }\n  .dsn-fields { padding: 16px; gap: 12px; }\n  .dsn-command { margin-inline: 16px; }\n  .dsn-status { margin-inline: 16px; }\n  .dsn-samples { gap: 6px; }\n  .dsn-samples button { padding: 8px 5px; gap: 6px; }\n  .dsn-mini { width: 34px; }\n}\n@container dsn-workspace (max-width: 670px) {\n  .dsn-work { grid-template-columns: minmax(0,1fr); }\n  .dsn-toolbar { flex-wrap: wrap; }\n  .dsn-current { width: 100%; }\n  .dsn-toolbar .pg-input { margin-right: auto; }\n  .dsn-panel { border-left: 0; border-top: 1px solid var(--line); min-height: 0; }\n  .dsn-json textarea { flex: none; }\n  .dsn-hint { margin-bottom: 17px; }\n}\n@container dsn-stage (max-width: 375px) {\n  .dsn-card[data-layout=compact] { grid-template-columns: 60px minmax(0,1fr); gap: 10px; }\n  .dsn-card[data-layout=compact] p { grid-column: 1/-1; }\n  .dsn-card[data-layout=compact] .dsn-cta { grid-row: 1; }\n  .dsn-copy { padding: 15px; gap: 4px 8px; }\n  .dsn-copy h3 { font-size: 17px; }\n  .dsn-card .dsn-cta { font-size: 12px; padding: 8px 10px; }\n  .dsn-card[data-layout=split] .dsn-copy { padding: 15px; }\n}\n@container dsn-workspace (max-width: 370px) {\n  .dsn-samples button { flex-direction: column; }\n  .dsn-samples small { display: none; }\n  .dsn-preview-bar { justify-content: center; }\n  .dsn-line .pg-seg button { padding-inline: 6px; }\n  .dsn-swatches button { padding-inline: 5px; }\n  .dsn-card[data-layout=cover] .dsn-copy { display: flex; flex-direction: column; align-items: flex-start; }\n  .dsn-card[data-layout=cover] .dsn-cta { margin-top: 8px; }\n}\n';

  // modules/transfer.css
  var transfer_default = ".xfer-root {\n  display: grid;\n  gap: 14px;\n  color: var(--ink);\n  font-size: 13px;\n  line-height: 1.6;\n  overflow-wrap: anywhere;\n  container-type: inline-size;\n}\n.xfer-root h3, .xfer-root p, .xfer-history ol { margin: 0; }\n.xfer-root h3, .xfer-line, .xfer-intro {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.xfer-root h3 { font-size: 15px; font-weight: 650; }\n.xfer-root h3 svg { color: var(--teal); }\n.xfer-line { flex-wrap: wrap; }\n.xfer-root p, .xfer-history time, .xfer-history code { color: var(--sub); }\n.xfer-intro { justify-content: space-between; gap: 16px; padding: 4px 0; }\n.xfer-intro h3 { margin-bottom: 4px; }\n.xfer-root label { display: grid; gap: 5px; min-width: 0; color: var(--sub); font-size: 12px; }\n.xfer-root .pg-input {\n  width: 100%;\n  min-width: 0;\n  font: 13px/1.55 var(--mono);\n  color: var(--ink);\n  overflow-wrap: anywhere;\n  letter-spacing: .01em;\n}\n.xfer-root textarea.pg-input { height: auto; min-height: 80px; resize: vertical; }\n.xfer-root .pg-input[readonly] { cursor: text; user-select: text; background: var(--canvas); }\n.xfer-root .xfer-pair { flex: 0 0 190px; }\n.xfer-pair .pg-input[readonly] { background: var(--soft); color: var(--teal); font-weight: 600; font-size: 16px; }\n.xfer-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  align-items: start;\n  gap: 14px;\n}\n.xfer-box { display: grid; min-width: 0; gap: 12px; padding: 18px; }\n.xfer-note {\n  display: grid;\n  gap: 8px;\n  padding: 14px;\n  border-radius: 8px;\n  background: var(--soft);\n}\n.xfer-note strong, .xfer-verify strong { color: var(--teal); }\n.xfer-verify .xfer-code { max-width: 800px; }\n.xfer-root .xfer-error {\n  padding: 10px 14px;\n  border-left: 3px solid var(--amber);\n  color: var(--red);\n  background: var(--paper);\n}\n.xfer-history ol { list-style: none; padding: 0; }\n.xfer-history li { display: grid; grid-template-columns: 160px 1fr auto; gap: 12px; padding: 9px 0; }\n.xfer-history li + li { border-top: 1px solid var(--line); }\n.xfer-history li:last-child { padding-bottom: 0; }\n.xfer-history time, .xfer-history code { font-size: 12px; font-variant-numeric: tabular-nums; }\n.xfer-history code { font-family: var(--mono); }\n.xfer-root :focus-visible { outline: 2px solid var(--teal); outline-offset: 3px; }\n@container (max-width: 690px) {\n  .xfer-grid { grid-template-columns: minmax(0, 1fr); }\n  .xfer-intro { flex-wrap: wrap; }\n  .xfer-history li { display: flex; flex-wrap: wrap; gap: 8px; }\n}\n";

  // ui/client.mjs
  var css = base_default + "\n" + [portals_default, native_portal_default, cases_default, ops_default, studio_default, relay_default, workspace_default, monitor_default, devices_default, team_default, designer_default, transfer_default, account_default].join("\n");
  var request = async (path, body, signal) => {
    signal.throwIfAborted();
    const response = await fetch("/api/paymentgo/" + path, {
      signal,
      credentials: "same-origin",
      cache: "no-store",
      method: body ? "POST" : "GET",
      headers: { "X-Pg-Local": "1", ...body ? { "Content-Type": "application/json" } : {} },
      body: body ? JSON.stringify(body) : void 0
    });
    if (!response.ok && path === "reserve-reply") throw Error("回复已提交、绑定已变更或状态未知，请核对原会话，不要重发");
    if (!response.ok) throw Error(response.status === 409 ? "另一个窗口已更新数据，请刷新后重试" : "本机服务暂不可用，请保留当前窗口");
    const result = await response.json();
    signal.throwIfAborted();
    return result;
  };
  function makeDesk(ctx, account) {
    const lifetime = new AbortController();
    const local = (path, body, signal = lifetime.signal) => request(path, body, signal);
    const run = account?.run ?? (async (load2, commit) => {
      const data = await load2({ signal: lifetime.signal });
      if (!disposed) commit(data);
    });
    let botgoOrigin = null;
    let mounted = null, panelVersion = 0, active = "", ready2 = false, loadErr = "", rev = 0, saveError = "", queue = Promise.resolve(true), liveOk = false;
    let trace = [], replyRuns = [], overview = null, approvals = [], updatedAt = 0, lastHit = 0, toastTimer, disposed = false, pending = 0, opening = false, inFlight = false;
    const nativePortals = createNativePortals(window.chrome?.webview);
    const state = seed(), ui = { filter: {}, view: "stage", issue: null, layer: null };
    const get = (id) => state.items.find((r) => r.id === id);
    const query = (sel) => mounted?.querySelector(sel);
    function live() {
      const catalog = ctx.sessions.list.getSnapshot();
      const all = catalog.ids.map((id) => catalog.byId[id]).filter(Boolean);
      const sessions = all.map((s) => ({
        id: s.id,
        title: s.displayTitle || s.title || "会话",
        running: s.running,
        blank: s.blank,
        updatedAt: s.updatedAt,
        bound: state.items.find((r) => r.sessionId === s.id)?.id || state.studio?.cards?.find((c) => c.receiverSessionId === s.id)?.issueId,
        receiver: !!state.studio?.cards?.some((c) => c.receiverSessionId === s.id),
        selected: !!s.retainedBy?.mainView
      }));
      return { connected: liveOk, sessions, trace, replyRuns, overview, pending: approvals, at: updatedAt, model: "BotGo 本地演练" };
    }
    function updateBusy() {
      if (disposed) return;
      const activity = live().sessions;
      window.__pgBusy = !!(opening || pending || saveError || activity.some((s) => s.running));
    }
    function save() {
      if (!ready2 || disposed) return Promise.resolve(false);
      const value = JSON.parse(JSON.stringify(state));
      pending++;
      updateBusy();
      const write = async () => {
        try {
          const patch = await local("save", { value, rev });
          if (disposed) return false;
          rev = patch.rev;
          saveError = "";
          return true;
        } catch (e) {
          if (disposed) return false;
          saveError = "未保存 · " + e.message;
          toast(saveError);
          return false;
        } finally {
          pending--;
          updateBusy();
          syncStatus();
        }
      };
      queue = queue.then(write, write);
      return queue;
    }
    function syncStatus() {
      const n = query("[data-pg-save]");
      if (n) {
        n.textContent = saveError || (pending ? "正在保存" : "本机保存");
        n.classList.toggle("pg-bad", !!saveError);
      }
      const mark = query("[data-pg-live]");
      if (mark) {
        mark.textContent = liveOk ? "本机已连接" : "正在连接";
        mark.classList.toggle("pg-off", !liveOk);
      }
    }
    async function refresh() {
      if (disposed || inFlight) return;
      inFlight = true;
      try {
        await run(({ signal }) => local("trace", null, signal), (data) => {
          liveOk = true;
          trace = data.trace;
          overview = data.overview;
          approvals = data.pending || [];
          updatedAt = Date.now();
          if (data.diagnostic) toast(data.diagnostic);
          const nextRuns = data.replyRuns || [];
          const runsChanged = replyRuns.length !== nextRuns.length || nextRuns.some((r, i) => r.requestId !== replyRuns[i]?.requestId || r.status !== replyRuns[i]?.status);
          replyRuns = nextRuns;
          const hit = trace[0]?.id || 0;
          if (hit !== lastHit || runsChanged || ui.layer === "brief") {
            lastHit = hit;
            if (mounted && ready2) renderRefresh(mounted, api);
          }
        });
      } catch {
        liveOk = false;
      } finally {
        inFlight = false;
      }
      syncStatus();
      updateBusy();
    }
    function toast(m) {
      if (disposed) return;
      clearTimeout(toastTimer);
      const n = query("[data-pg-toast]");
      if (!n) return;
      n.textContent = m;
      n.hidden = false;
      toastTimer = setTimeout(() => {
        n.hidden = true;
      }, 3600);
    }
    function render() {
      if (!mounted || disposed) return;
      panelVersion++;
      nativePortals.unmount();
      if (!ready2) {
        mounted.innerHTML = loadErr ? '<div class="pg-empty"><strong>' + esc(loadErr) + '</strong><button class="pg-btn" data-again>重新加载</button></div>' : '<div class="pg-loading" aria-label="读取本机工作台"></div>';
        const again = query("[data-again]");
        if (again) again.onclick = () => load();
        return;
      }
      const pos = query(".pg-content")?.scrollTop || 0;
      const left = query(".pg-columns")?.scrollLeft || 0;
      const cardTop = query(".pg-drawer-scroll")?.scrollTop || 0;
      try {
        showPage(mounted, api, active);
        if (botgoOrigin) {
          const label = query(".pg-top > b");
          if (label) {
            const home = document.createElement("a");
            home.textContent = "BotGo";
            home.title = "返回 BotGo 任务台";
            home.href = botgoOrigin + "/";
            home.rel = "noreferrer";
            home.style.cssText = "text-decoration:none;color:inherit";
            label.replaceChildren(home);
          }
        }
        if (query(".pg-content")) query(".pg-content").scrollTop = pos;
        if (query(".pg-columns")) query(".pg-columns").scrollLeft = left;
        if (query(".pg-drawer-scroll")) query(".pg-drawer-scroll").scrollTop = cardTop;
        syncStatus();
      } catch (e) {
        console.error("BotGo panel", active, e.name, e.message.slice(0, 110));
        mounted.innerHTML = '<div class="pg-empty">页面暂时不可用，已保留工作区。<button class="pg-btn">返回交付概览</button></div>';
        query("button").onclick = () => go("overview");
      }
    }
    function go(page, params) {
      if (disposed) return;
      if (!pages[page] && page !== "hilog") return;
      if (page === "hilog" && !ctx.slots.entriesOfSlot("sidebar.panellist").some((s) => s.options.id === "pg-hilog")) return toast("此工作台未装配 HiLog 插件");
      ui.issue = null;
      ui.layer = null;
      if (page === "studio" && params) ui.studioSection = "prototype";
      if (params) ui[page] = { ...params };
      if (page === active) {
        render();
        return;
      }
      ctx.layout.selectPanel("pg-" + page);
    }
    function issue(id, tab = "summary", mode) {
      if (disposed) return;
      if (!get(id)) return;
      if (mode && tab === "evidence") {
        const next = ui.workspace ??= {};
        next[id] = { expanded: {}, ...next[id], mode };
      }
      ui.layer = null;
      ui.issue = id;
      ui.issueTab = tab;
      render();
      const d = query(".pg-drawer-scroll");
      if (d) d.scrollTop = 0;
      query('.pg-drawer [data-pg-action="dismiss"]')?.focus({ preventScroll: true });
    }
    async function load() {
      try {
        const data = await local("state");
        if (disposed) return;
        if (data.value) {
          if (data.value.schema !== 1 || !Array.isArray(data.value.items)) throw Error("不支持的本机数据版本");
          Object.assign(state, data.value);
        }
        rev = data.rev;
        ready2 = true;
        liveOk = true;
        render();
        if (!data.value) await save();
        await refresh();
      } catch (e) {
        if (!disposed) {
          loadErr = e.message;
          render();
        }
      }
    }
    async function ensure(id, assignment, original, signal) {
      signal.throwIfAborted();
      const req = id ? get(id) : null;
      if (id && !req) throw Error("找不到目标需求");
      const card2 = assignment ? state.studio?.cards?.find((c) => c.id === assignment && c.issueId === id && c.kind === "delegate" && c.status === "accepted") : null;
      if (assignment && !card2) throw Error("此项委托尚未接收或已失效");
      if (!await queue || saveError) throw Error("本地更改尚未保存，请刷新后核对");
      signal.throwIfAborted();
      let sid = card2 ? card2.receiverSessionId : req ? req.sessionId : state.personal;
      if (original && sid !== original) throw Error("原会话已变更，本次私聊续接已停止");
      const scope = await local("scope", { id: id || "personal", assignment }, signal);
      signal.throwIfAborted();
      if (sid) {
        const found = ctx.sessions.list.getSnapshot().byId[sid];
        if (!found) throw Error("当前会话不在目录中，请检查归档状态");
        if (found.cwd && found.cwd !== scope.path) throw Error("绑定会话的工作区已变更，请核对");
        return sid;
      }
      const ws = await ctx.workspaces.create({ path: scope.path });
      signal.throwIfAborted();
      sid = await ctx.uiWorkspace.connectWorkspace(ws.workspaceId);
      signal.throwIfAborted();
      if (!sid) throw Error("无法创建本次会话");
      if (card2) {
        if (sid === req.sessionId) throw Error("接收方工作区冲突，已停止");
        card2.receiverSessionId = sid;
        addNote(state, req, "已为接收方绑定独立演练会话");
      } else if (req) {
        req.sessionId = sid;
        addNote(state, req, "已绑定独立的本机会话");
      } else state.personal = sid;
      if (!await save()) throw Error("绑定未保存，请检查本机状态");
      return sid;
    }
    async function start(id, text, assignment, resume, pin) {
      if (opening || disposed || !ready2) return;
      const origin = mounted, version2 = panelVersion, editor3 = ui.agent;
      const submittedChoice = editor3?.id, submittedText = editor3?.draft;
      const current = () => !disposed && origin === mounted && origin?.isConnected && version2 === panelVersion;
      opening = true;
      updateBusy();
      const main = query('[data-pg-action="submit"]');
      if (main) main.disabled = true;
      async function submit2({ signal }) {
        const confirmTarget = () => {
          if (!resume) return;
          const draft = replyDraft(state, id);
          if (disposed || assignment || !draft || !matchesReply(draft.resume, resume) || draft.text !== text || resume !== ui.agent?.resume || replyRuns.some((row) => matchesReply(resume, row))) {
            throw Error("请核对原会话、消息引用与续接状态，当前草稿已停止");
          }
        };
        confirmTarget();
        const validPin = async () => !resume && !assignment && text === "读取原生门户 " + id && await nativePortals.matches(pin, id) && pin === ui.agent?.pin && !disposed && id === ui.agent?.id;
        const expired = "原标签已关闭或页面已变更。请取消此草稿，在目标页重新发起核对。";
        if (pin && !await validPin()) throw Error(expired);
        const sid = await ensure(id, assignment, resume?.sessionId, signal);
        signal.throwIfAborted();
        if (text) {
          const outcome = await ctx.sessions.using(sid, { source: "paymentgo", facets: { conversation: true } }, async (ref2) => {
            const b = await ref2.ready;
            signal.throwIfAborted();
            let requestId;
            if (pin) {
              if (!await validPin() || get(id)?.sessionId !== sid) return { expired: true };
              requestId = "pgview-" + pin.instanceId + "-" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
            }
            if (resume) {
              confirmTarget();
              if (sid !== resume.sessionId || ctx.sessions.list.getSnapshot().byId[sid]?.running !== false) throw Error("原会话不空闲，请稍后核对");
              const reservation = await local("reserve-reply", { ...resume, text }, signal);
              requestId = reservation.requestId;
              if (typeof requestId !== "string" || !requestId) throw Error("未确认续接编号，已停止发送");
            }
            signal.throwIfAborted();
            return await b.session.prompt([{ type: "text", text }], "queue", void 0, requestId);
          });
          if (outcome?.expired) throw Error(expired);
          if (!outcome?.ok || outcome?.value?.accepted !== true) throw Error("发送状态未确认，请到原会话核对，勿重复发送");
        }
        return sid;
      }
      function opened(sid) {
        if (text) {
          if (editor3 !== ui.agent || editor3?.id !== submittedChoice || editor3?.draft !== submittedText) return;
          ui.agent = { id: "", draft: "" };
          if (!current() && active === "agent" && !ui.issue && !ui.layer) render();
        }
        if (!current()) return;
        ui.issue = null;
        ui.layer = null;
        ctx.uiWorkspace.openSession(sid);
      }
      try {
        const status5 = await run(submit2, opened);
        if (status5 === "ignored" && !disposed) toast("账号状态已更新，请先核对原会话，勿重复发送");
      } catch (e) {
        if (disposed) return;
        toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : "无法打开工作区，请检查本机 DSH 连接");
        console.warn("PGTEST session open", e.name, String(e.message).slice(0, 105));
      } finally {
        opening = false;
        updateBusy();
        if (main) main.disabled = false;
        void refresh();
      }
    }
    function chat(id, prompt = "", resume, pin) {
      if (prompt) {
        go("agent", { id: id || "", draft: prompt, resume, pin });
        return;
      }
      return start(id || "", "");
    }
    function openDsh(sid) {
      if (disposed) return;
      if (sid && ctx.sessions.list.getSnapshot().byId[sid]) {
        ctx.uiWorkspace.openSession(sid);
        return;
      }
      if (sid) {
        toast("原会话已不可用");
        return;
      }
      ctx.layout.selectPanel(null);
    }
    const api = {
      state,
      ui,
      account,
      nativePortals,
      save,
      render,
      go,
      issue,
      chat,
      openDsh,
      toast,
      get,
      live,
      icon,
      esc,
      start,
      refresh,
      connectors: () => local("connectors"),
      renderLive: (target, item2) => showRun(target, api, item2),
      getTrace: (id) => local("trace?session=" + encodeURIComponent(id))
    };
    if (/^#botgo\/(agent|overview|todos|portals|studio|cases|ops|hilog|sessions)$/.test(window.location?.hash || "")) {
      fetch("/api/botgo/host", { headers: { "X-Pg-Local": "1" }, cache: "no-store", signal: lifetime.signal }).then((res) => res.ok ? res.json() : null).then((data) => {
        const origin = data?.workbenchOrigin;
        if (!disposed && /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin) && Number(new URL(origin).port) >= 1024) {
          botgoOrigin = origin;
          if (mounted && ready2) render();
        }
      }).catch(() => {
      });
    }
    const mount = (el, key2) => {
      nativePortals.unmount();
      mounted = el;
      active = key2;
      ui.issue = null;
      ui.layer = null;
      el.dataset.pgApp = key2;
      document.title = pages[key2] + " · BotGo";
      render();
      void refresh();
      const onKey = (e) => {
        if (document.querySelector('[aria-modal="true"]') || e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "Escape" && (ui.issue || ui.layer)) {
          e.preventDefault();
          e.stopPropagation();
          const id = ui.issue;
          ui.issue = null;
          ui.layer = null;
          render();
          if (id) query('.pg-ticket[data-issue="' + id + '"]')?.focus({ preventScroll: true });
        }
        if (e.key === "/" && !ui.issue && !ui.layer && active === "overview" && !e.target.closest?.("input,select,textarea,[contenteditable=true]")) {
          e.preventDefault();
          query("#pg-q")?.focus();
        }
      };
      document.addEventListener("keydown", onKey, false);
      return () => {
        document.removeEventListener("keydown", onKey);
        if (mounted === el) {
          nativePortals.unmount();
          mounted = null;
          active = "";
          clearTimeout(toastTimer);
        }
      };
    };
    const unsub = ctx.sessions.list.subscribe(() => {
      updateBusy();
      if (mounted && ready2) renderRefresh(mounted, api);
    });
    const poll = setInterval(() => {
      if (mounted && !document.hidden) void refresh();
    }, 2900);
    void load();
    return { mount, stop() {
      disposed = true;
      mounted = null;
      lifetime.abort();
      nativePortals.stop();
      unsub();
      clearInterval(poll);
      clearTimeout(toastTimer);
      delete window.__pgBusy;
    } };
  }
  window.__ModuleLoader__.load({
    id: "@paymentgo/desk",
    factory(require2) {
      const React = require2("react"), h = React.createElement;
      return { inject: ["slots", "layout", "sessions", "workspaces", "uiWorkspace"], apply(ctx) {
        document.documentElement.dataset.pgdesk = "mounted";
        const styles = document.createElement("style");
        styles.textContent = css;
        document.head.append(styles);
        const desk = createWindowDesk(window, (account) => makeDesk(ctx, account));
        ctx.effect(() => () => {
          desk.stop();
          styles.remove();
          delete document.documentElement.dataset.pgdesk;
        });
        let order = -90;
        for (const [key2, label] of Object.entries(pages)) {
          let Page = function() {
            const ref2 = React.useRef(null);
            React.useLayoutEffect(() => desk.mount(ref2.current, key2), []);
            return h("div", { ref: ref2, className: "pg-scope", lang: "zh-CN" });
          }, Icon = function({ size, active }) {
            return h("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: active ? 2 : 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, h("path", { d: drawPath(key2) }));
          };
          const id = "pg-" + key2;
          ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: id }, Page));
          ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({ name: "sidebar.panellist", id, label, order: order++ }, Icon));
        }
        const selectLinkedPanel = () => {
          const panel2 = /^#botgo\/(agent|overview|todos|portals|studio|cases|ops|hilog|sessions)$/.exec(window.location?.hash || "")?.[1];
          if (!panel2) return false;
          if (panel2 === "sessions") ctx.layout.selectPanel(null);
          else if (ctx.slots.entriesOfSlot("sidebar.panellist").some((r) => r.options.id === "pg-" + panel2)) ctx.layout.selectPanel("pg-" + panel2);
          return true;
        };
        window.addEventListener?.("hashchange", selectLinkedPanel);
        ctx.effect(() => () => window.removeEventListener?.("hashchange", selectLinkedPanel));
        let touched = false;
        const intent = () => {
          touched = true;
        };
        const ready2 = setTimeout(() => {
          if (!touched && !selectLinkedPanel() && ctx.slots.entriesOfSlot("sidebar.panellist").some((r) => r.options.id === "pg-overview")) ctx.layout.selectPanel("pg-overview");
          document.removeEventListener("pointerdown", intent, true);
        }, 260);
        document.addEventListener("pointerdown", intent, true);
        ctx.effect(() => () => {
          clearTimeout(ready2);
          document.removeEventListener("pointerdown", intent, true);
        });
      } };
    }
  });
})();
