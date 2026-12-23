import { openReader } from '../plugin-sdk/index.mjs';
import { hilog } from '../../plugins/hilog/index.mjs';

/** Limits are per document. Reject oversized input before creating any visible partial result. */
export const LIMITS = Object.freeze({ bytes: 16 * 1024 * 1024, lines: 120000, lineLength: 65536 });

/** Validate local text before any provider runs. */
export function checkInput(text) {
  if (typeof text !== 'string') throw new TypeError('请选择 UTF-8 纯文本');
  if (text.length > LIMITS.bytes || new TextEncoder().encode(text).length > LIMITS.bytes) {
    throw new RangeError('文件超过 16 MiB，请先拆分再打开');
  }
  if (text.includes('\u0000')) throw new Error('内容含二进制字符，请选择 UTF-8 文本');
  let lines = 0, start = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i - start > LIMITS.lineLength) throw new RangeError('单行超过 65,536 个字符，请检查换行');
    if (i === text.length && i === start) break;
    if (i !== text.length && text[i] !== '\n' && text[i] !== '\r') continue;
    if (++lines > LIMITS.lines) throw new RangeError('文件超过 120,000 行，请先拆分再打开');
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
    start = i + 1;
  }
}

const QUERY_KEYS = new Set(['text', 'exclude', 'caseSensitive', 'levels', 'tag', 'pid', 'tid', 'domain', 'start', 'end']);

/** Reject misspelled conditions so a typo cannot silently broaden a filter. */
export function checkQuery(query) {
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
export function createWorkbench({ provider = 'hilog', providers = [hilog] } = {}) {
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
