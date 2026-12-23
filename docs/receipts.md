# 从合成回复到本机执行回执

一次续接锁定来源、入站消息编号、原始问题编号、需求编号、需求版本和原会话。发问后才绑定会话、无引用、旧版本、不同发件人和自身回声均不能自动路由。用户确认前不会调用 DSH。确认前后都重新比对绑定，冻结后的草稿不能修改正文或改投目标。

服务端先向独立 SQLite 表 reply_runs 预留请求。重复投递、并发争抢、未完成和重启后的不确定状态都不会自动重发。DSH 通过 `session.prompt` 第四个参数接收本机请求 ID。工作台只接受同会话中 `user/message.data.source.rpcId` 相等的用户输入以及同一回合后续的模型正文和完成事件。

完整链必须满足 `startSeq < userSeq < assistantSeq < endSeq`。一轮多条用户输入、工具失败、输入内容被替换、回复中断和回合失败均不能当作已完成。若在预留后断电，记录保持待核对，人工回到原始会话确认。

本机将以下 JSON 数组以 UTF-8 序列化并计算 SHA-256，在小写十六进制结果前添加 `PG-R-` 得到 runReceiptId。

```text
[sessionId,requestId,turn,startSeq,userSeq,userMessageId,assistantSeq,assistantMessageId,endSeq]
```

上游并未返回同名字段。事件关联可在当前工作台复核，不能证明真实消息已投递、业务操作成功或获得任何外部授权。Windows 自测只记录此 ID 再做 SHA-256 后的前 12 位，作为 runReceiptTag 检查重启前后是否相同。前缀不可作为回放索引或授权。

## 双会话回归

`node tests/dual-reply.integration.mjs` 需要当前运行目录有可用的官方构建、Playwright Core 与隔离 Chromium。可用 PG_TEST_CHROMIUM 指定测试浏览器。测试只在新建临时根工作，关闭后删除自己生成的测试目录。它先绑定两条会话，再按相反顺序给同一个虚构联系人模拟回信，包含无引用、陌生人、自动消息、回声、过期、离线和重复补读等场景。请求绑定、消息、问题、版本任一被替换都须拒绝。正常确认后两张回执对应两个不同的真实 DSH 回合，重启后不能出现第五个回合。

跨系统字节核对采用测试向量 `["demo-A","req-01",7,11,12,"msg-01",14,"answer-01",16]`，以无 BOM 无换行的 UTF-8 编码，共 54 字节。SHA-256 应为 `40841d030dd7d482620086190b5560d8418509c3da5d7faf8a2b2b9eb8e519dc`。这项检查只验证序列化和摘要兼容。
