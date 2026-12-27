/** Cordis plugin for an isolated DeepSeek Harness Web profile. */
import { HarnessError, LlmAdapter, LlmError } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createCounter } from './counter.mjs'
import { extraQueries } from './briefing.mjs'
import { REPORT, createReportReader, createHandoffReader, createPortalReader, reportSchema } from './report.mjs'
import { HANDOFF, handoffRefusal, handoffSchema } from './handoff.mjs'
import { PORTAL, portalRefusal, portalSchema } from './portal.mjs'
import { NATIVE, createNativeReader, nativeSchema } from './native.mjs'
import { MODEL, PROVIDER, READ, WRITE, streamReply } from './engine.mjs'

export const name = 'paymentgo-rehearsal'
export const inject = ['llm', 'tools', 'approval']

function checkRoute(provider, model) {
  if (provider !== PROVIDER || model !== MODEL) {
    throw new LlmError('本地演练只支持 BotGo 合成对话。', 'MODEL_UNSUPPORTED')
  }
}

class RehearsalAdapter extends LlmAdapter {
  constructor(native) {
    super()
    this.native = native
  }

  providerInfo(provider) {
    return { id: provider, name: 'BotGo 本地演练' }
  }

  async listModels(provider) {
    return [await this.resolveModel(provider, MODEL)]
  }

  async resolveModel(provider, model, signal) {
    signal?.throwIfAborted()
    checkRoute(provider, model)
    return { provider, id: model, name: '本地合成对话', inputModalities: ['text'] }
  }

  stream(options) {
    checkRoute(options.provider, options.model)
    if (['stop', 'temperature', 'reasoningEffort', 'maxTokens'].some(key => options[key] !== undefined)) {
      throw new LlmError('合成对话不接受模型生成参数。', 'UNSUPPORTED_OPTION')
    }
    return streamReply(options, this.native)
  }
}

const output = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      synthetic: { type: 'boolean', const: true, required: true },
      operation: { type: 'string', enum: [READ, WRITE], required: true },
      count: { type: 'integer', required: true },
    },
  },
  render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
  presentationMeta: (_args, value) => value,
}

/** Effect-scoped registrations are removed together when the plugin unloads. */
export function apply(ctx) {
  const native = createNativeReader()
  ctx.llm.registerAdapter([PROVIDER], new RehearsalAdapter(native))
  ctx.on('llm/stream', (options, next) => {
    checkRoute(options.provider, options.model)
    return next()
  })
  const counter = createCounter(request => ctx.approval.request(request))
  ctx.on('tools/pre-execute', counter.before)
  const readReport = createReportReader()
  const readHandoff = createHandoffReader()
  const readPortal = createPortalReader()
  const steps = globalThis[Symbol.for('botgo.web.host')]?.steps
  ctx.tools.guard(exec => {
    if (steps && exec.name === steps.name) return steps.guard(exec)
    if ((readReport && exec.name === REPORT) || (readHandoff && exec.name === HANDOFF)
      || (readPortal && exec.name === PORTAL) || (native && exec.name === NATIVE)) {
      if (!exec.agent?.session?.id || !exec.callId || exec.parent !== undefined) return '仅允许会话直接查询本地工作台。'
      return
    }
    return counter.guard(exec)
  })
  if (steps) ctx.tools.register(defineTool(steps.definition()))
  if (native) {
    ctx.on('agent/status', ({ agent, status }) => {
      if (status === 'idle') native.clear(agent.session.id)
    })
    ctx.tools.register(defineTool({
      name: NATIVE,
      description: '只读主会话所绑定需求的合成流水线。仅查询最近流水线且未打开对应原生页时可查询本地合成 API。',
      parameters: {
        issueId: { type: 'string', required: true, description: '当前需求编号。' },
        mode: { type: 'string', required: true, enum: ['native', 'latest'], description: '读取原生门户或查询最近流水线。' },
      },
      host: 'independent',
      output: { ...output, schema: nativeSchema },
      async execute(args, exec) {
        const result = await native.execute(args, exec)
        if (!result.ok) throw new HarnessError(result.message, result.code)
        return result.value
      },
    }))
  }
  if (readReport) {
    ctx.tools.register(defineTool({
      name: REPORT,
      description: '只读本地工作台的需求进度、待办、等待时长或审批记录摘要，不读取会话正文。',
      parameters: { focus: { type: 'string', enum: extraQueries, description: '仅等待半小时或审批问题需要额外统计。' } },
      host: 'independent',
      output: { ...output, schema: reportSchema },
      async execute(args, exec) {
        exec.signal.throwIfAborted()
        if (Object.keys(args).some(key => key !== 'focus')) {
          throw new HarnessError('不支持该工作台查询参数。', 'PAYMENTGO_REPORT_REFUSED')
        }
        return readReport(args.focus)
      },
    }))
  }
  if (readHandoff) {
    ctx.tools.register(defineTool({
      name: HANDOFF,
      description: '仅核对当前会话已接收的本地交接，检查合成方案与 4 条 Story 是否齐备。',
      parameters: { issueId: { type: 'string', description: '用户明确指定的 PG 需求号，仅用于比对。' } },
      host: 'independent',
      output: { ...output, schema: handoffSchema },
      async execute(args, exec) {
        exec.signal.throwIfAborted()
        if (Object.keys(args).some(key => key !== 'issueId') || !exec.agent?.session?.id || exec.parent !== undefined) {
          throw new HarnessError(handoffRefusal, 'PAYMENTGO_HANDOFF_REFUSED')
        }
        const result = readHandoff(exec.agent.session.id, args.issueId)
        if (!result.ok) throw new HarnessError(handoffRefusal, 'PAYMENTGO_HANDOFF_UNVERIFIED')
        return result
      },
    }))
  }
  if (readPortal) {
    ctx.tools.register(defineTool({
      name: PORTAL,
      description: '只读核对当前主需求的内置合成门户标识与版本，不读取草稿内容。',
      parameters: { issueId: { type: 'string', required: true, description: '用户指定的当前需求编号。' } },
      host: 'independent',
      output: { ...output, schema: portalSchema },
      async execute(args, exec) {
        exec.signal.throwIfAborted()
        if (Object.keys(args).some(key => key !== 'issueId') || !exec.agent?.session?.id || exec.parent !== undefined) {
          throw new HarnessError(portalRefusal, 'PAYMENTGO_PORTAL_REFUSED')
        }
        const result = readPortal(exec.agent.session.id, args.issueId)
        if (!result) throw new HarnessError(portalRefusal, 'PAYMENTGO_PORTAL_UNVERIFIED')
        return result
      },
    }))
  }
  for (const [toolName, description] of [
    [READ, '只读当前会话的合成计数，不访问文件或网络。'],
    [WRITE, '审批通过后将当前会话的内存计数增加 1，无真实交易。'],
  ]) {
    ctx.tools.register(defineTool({
      name: toolName,
      description,
      parameters: {},
      host: 'independent',
      output,
      execute: async (_args, exec) => counter.run(exec),
    }))
  }
}
