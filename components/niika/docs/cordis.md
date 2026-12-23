# 可选的 Cordis 日志服务

[`packages/agent-runtime/index.mjs`](../packages/agent-runtime/index.mjs) 通过 `name` 和 `apply` 暴露插件 `niika-logs`。宿主显式挂载后，声明 `inject: ['niikaLogs']` 的消费者即可调用 `ctx.niikaLogs.query(text, filters)`。单独导入模块不会创建工作台。Niika 独立运行时无需安装 Cordis。

该方法直接使用[核心工作台](../packages/core/index.mjs)，返回 `{ total, matched, records }`。输入是已经读入内存的文本，省略筛选条件即返回全部记录。工作台的输入限制和错误检查同样适用。返回记录含原文，调用方负责保护这些数据。适配器没有文件、网络、设备、模型、工具或会话操作，也不提供脱敏或插件沙箱。

同一服务作用域只挂载一个提供方。每次激活创建一个独立工作台。卸载时 Cordis 先撤销服务，再释放工作台。消费者若保留了旧的查询方法，卸载完成后再调用会抛错。重启后应从新激活的消费者上下文获取服务。

## 内存示例

在能解析 `@deepseek-ai/cordis` 4.2.1 的独立 ESM 测试环境中，以下示例使用相对 Niika 根目录的路径。两条记录均为合成数据。

```js
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import * as logs from './packages/agent-runtime/index.mjs';

const ctx = new Context();
const sample = [
  '09-03 10:15:00.000 42 51 I A0001/Demo: started',
  '09-03 10:15:00.001 42 51 E A0001/Demo: retry',
].join('\n');

const handles = [];
const consumer = await ctx.plugin({
  name: 'demo-reader',
  inject: ['niikaLogs'],
  apply(ctx) {
    handles.push(ctx.niikaLogs);
  },
});
assert.equal(handles.length, 0);
const provider = await ctx.plugin(logs);
try {
  await consumer.await();
  const result = handles[0].query(sample, { levels: ['E'] });
  assert.deepEqual([result.total, result.matched, result.records[0].line], [2, 1, 2]);
  await provider.restart();
  await consumer.await();
  assert.throws(() => handles[0].query(sample));
  assert.equal(handles[1].query(sample).total, 2);
} finally {
  await provider.dispose();
  await consumer.dispose();
}
assert.equal(ctx.get('niikaLogs'), undefined);
assert.throws(() => handles[1].query(sample));
```

## 验证范围和依据

- `node --test tests/cordis.test.mjs` 使用内存替身模拟注册和清理，覆盖只读查询、输入校验、重复注册、实例隔离和旧引用失效。
- 独立验证使用 Node.js 25.9.0 和 npm 官方发布的 [Cordis 4.2.1](https://registry.npmjs.org/@deepseek-ai/cordis/-/cordis-4.2.1.tgz) 与 [Cosmokit 1.10.1](https://registry.npmjs.org/@deepseek-ai/cosmokit/-/cosmokit-1.10.1.tgz)。两个归档的 SHA-512 均与 npm 元数据中的 `dist.integrity` 一致。验证进程禁用网络和文件写入。真实 Cordis 上下文完成了等待提供方、查询、重启和卸载，两次激活均从两条合成记录中选中了第二条，卸载后均拒绝旧引用。仓库未包含这些依赖。
- 本次未验证 DSH 桌面端、Web 端、配置加载器、热替换、模型调用、真机或真实日志。宿主中的其他插件可以使用自己的权限，需单独审查。

服务声明参考官方[服务与依赖注入教程](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/03-services.md)。直接注册、组合清理和按需激活分别依据 [`ctx.provide`](https://github.com/deepseek-ai/deepseek-harness/blob/master/vendor/cordis/src/reflect.ts)、[`ctx.effect` 与生命周期](https://github.com/deepseek-ai/deepseek-harness/blob/master/vendor/cordis/src/fiber.ts)和[`ctx.plugin`](https://github.com/deepseek-ai/deepseek-harness/blob/master/vendor/cordis/src/registry.ts)。链接指向持续更新的官方源码，以上验证仅覆盖所列版本。
