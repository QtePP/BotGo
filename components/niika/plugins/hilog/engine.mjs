/** Read-only HiLog text parser and filters shared by browsers and Node.js. */

const LEVELS = ['D', 'I', 'W', 'E', 'F'];
const HEADER = /^\s*(?:(?:(\d{4})-)?(\d\d)-(\d\d)[ \t]+)?(\d\d:\d\d:\d\d(?:\.\d{1,9})?)[ \t]+(\d+)(?:[ \t]+|-)(\d+)(?:\/\S+)?[ \t]+/;
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?$/;
const DOMAIN = /^([A-Za-z0-9][\da-fA-F]{4,7})\//;
const PACKAGE = /^(?:[\w-]+\.)+[\w-]+\//;
const COLUMNS = /^(\S+)[ \t]+[^\s/]+[ \t]+([DIWEF])(?:[ \t]+|$)/;
const DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function validDate(year, month, day) {
  if (!month) return true;
  const leap = !year || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  const limit = month === '02' && leap ? 29 : DAYS[Number(month)];
  return day >= 1 && day <= limit;
}

function fields(body) {
  const flag = /^([DIWEF])[ \t]+/.exec(body);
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
    const message = label.slice(end + 1).replace(/^[ \t]/, '');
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
  const text = raw.replace(/\x1b\[[\d;]*m/g, '');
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
export function parseLog(text) {
  if (typeof text !== 'string') throw new TypeError('日志内容必须是字符串');
  const records = [];
  const lines = text.split(/\r\n?|\n/);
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
export function filterLogs(records, query = {}) {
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
