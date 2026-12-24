/** One synthetic leaf. Its grade and reading material never depend on a version check. */
export const inspection = Object.freeze({
  leaf: 'hop.ai-card.inspect',
  grade: 'L2',
  method: '核对 AI 卡片与落地页的游戏编号。',
})

/** Read-only counterexample, kept out of the case catalog and summary protocol. */
export const counterexample = Object.freeze({
  path: '按首屏固定坐标识别卡片，合成回放中误选了相邻游戏。',
  trigger: '推荐列表刷新后，卡片顺序变化。',
  alternative: '重新按游戏编号定位卡片，再核对落地页编号。',
})

/** Inclusive bounds and one out-of-range choice per synthetic version selector. */
export const axes = Object.freeze([
  Object.freeze({ key: 'tool', label: 'Tool', min: '1.9.0', max: '1.10.0', outside: '1.11.0' }),
  Object.freeze({ key: 'os', label: 'OS', min: '5.0.0', max: '5.1.0', outside: '4.9.0' }),
  Object.freeze({ key: 'hop', label: 'HOP', min: '2.3.0', max: '2.4.0', outside: '2.5.0' }),
])

// A pair of observations never implies coverage of the Cartesian product.
const observations = [
  { tool: '1.9.0', os: '5.0.0', hop: '2.3.0', proof: 'SIM-CARD-01' },
  { tool: '1.10.0', os: '5.1.0', hop: '2.4.0', proof: 'SIM-CARD-02' },
]

function version(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/.test(value)) return null
  return value.split('.').reduce((n, component) => n * 10000 + Number(component), 0)
}

function observed(selection) {
  if (!selection || Object.getPrototypeOf(selection) !== Object.prototype ||
      Reflect.ownKeys(selection).length !== axes.length) return { reason: '版本字段不完整或含额外字段' }
  const values = {}
  for (const { key, label, min, max } of axes) {
    const value = Object.getOwnPropertyDescriptor(selection, key)?.value
    const current = version(value)
    if (current === null) return { reason: label + ' 版本未知' }
    if (current < version(min) || current > version(max)) return { reason: label + ' 超出范围' }
    values[key] = value
  }
  return observations.find(row => axes.every(({ key }) => row[key] === values[key])) ??
    { reason: '各轴在范围内，组合未验证' }
}

/** Build a closed JSON summary exclusively from a matching synthetic observation. */
export function reviewExperience(selection) {
  const { tool, os, hop, proof, reason } = observed(selection)
  if (!proof) return { grade: inspection.grade, reason, summary: null }
  const summary = JSON.stringify({
    schema: 1, leaf: inspection.leaf, tool, os, hop, outcome: 'same-game-id', proof,
  })
  return { grade: inspection.grade, proof, summary }
}

// Receiver pins exact canonical bytes, including key order. Duplicate or unrecognized
// fields cannot be normalized away, and a valid packet for a different tuple fails.
const accepted = new Map([
  ['SIM-CARD-01', '{"schema":1,"leaf":"hop.ai-card.inspect","tool":"1.9.0","os":"5.0.0","hop":"2.3.0","outcome":"same-game-id","proof":"SIM-CARD-01"}'],
  ['SIM-CARD-02', '{"schema":1,"leaf":"hop.ai-card.inspect","tool":"1.10.0","os":"5.1.0","hop":"2.4.0","outcome":"same-game-id","proof":"SIM-CARD-02"}'],
])

/** Recheck an untrusted summary against the local selection without using the client verdict. */
export function acceptsSummary(message, selection) {
  return typeof message === 'string' && accepted.get(observed(selection).proof) === message
}
