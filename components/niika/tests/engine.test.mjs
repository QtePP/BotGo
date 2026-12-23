import assert from 'node:assert/strict';
import test from 'node:test';
import { filterLogs, parseLog } from '../plugins/hilog/engine.mjs';

const samples = [
  '07-12 23:59:59.875  4102  4103 W A01234/Queue: retry 1',
  '07-13 00:00:00.125 4102-4103/org.example.demo I 0ABCD/Queue: ready',
  '07-13 00:00:01.375 4102-4103 A01234/Queue org.example.demo E timeout',
  '12:45:00 014 4103 D C0abcd/队列::调试: retry [a.*](x)+ 👁️',
  '07-13 13:05:09.500 4102 4104 F I00001/Queue: RETRY 2',
  '    follow up [a.*](x)+',
];
const rows = Object.freeze(parseLog(samples.join('\n')).map(Object.freeze));
const lines = query => filterLogs(rows, query).map(record => record.line);

test('command output retains the original domain, IDs and source text', () => {
  assert.deepEqual(rows[0], {
    line: 1, raw: samples[0], time: '23:59:59.875', level: 'W',
    pid: '4102', tid: '4103', domain: 'A01234', tag: 'Queue', message: 'retry 1', parsed: true,
  });
  assert.deepEqual(rows[3], {
    line: 4, raw: samples[3], time: '12:45:00', level: 'D',
    pid: '014', tid: '4103', domain: 'C0abcd', tag: '队列::调试',
    message: 'retry [a.*](x)+ 👁️', parsed: true,
  });
});

test('IDE process suffix and separate label, package and level columns share fields', () => {
  assert.deepEqual(rows[1], {
    line: 2, raw: samples[1], time: '00:00:00.125', level: 'I',
    pid: '4102', tid: '4103', domain: '0ABCD', tag: 'Queue', message: 'ready', parsed: true,
  });
  assert.deepEqual(rows[2], {
    line: 3, raw: samples[2], time: '00:00:01.375', level: 'E',
    pid: '4102', tid: '4103', domain: 'A01234', tag: 'Queue', message: 'timeout', parsed: true,
  });
  const [plain] = parseLog('00:00:00\t12-13\t应用::渲染\torg.example.demo\tI\t完成');
  assert.equal(plain.domain, '');
  assert.equal(plain.tag, '应用::渲染');
  assert.equal(plain.message, '完成');
});

test('a one-letter IDE tag must not steal the severity column', () => {
  const data = parseLog('11:22:33 10-11 I org.demo E crashed\n11:22:34 10-11 D org.demo F terminated');
  assert.deepEqual(data.map(r => [r.tag, r.level]), [['I', 'E'], ['D', 'F']]);
  assert.equal(filterLogs(data, {levels:['E','F']}).length, 2);
});

test('dotted package prefixes, tab alignment, terminal colors and a BOM leave raw intact', () => {
  const raw = '\uFEFF\x1b[1;32m2024-02-29 00:01:02.012345678\t0\t0\tI A00000/org.example.demo/渲染::更新:  完成: <private>  \x1b[0m';
  const [row] = parseLog(raw);
  assert.deepEqual(row, {
    line: 1, raw, time: '00:01:02.012345678', level: 'I',
    pid: '0', tid: '0', domain: 'A00000', tag: '渲染::更新', message: ' 完成: <private>  ', parsed: true,
  });
  assert.equal(filterLogs([row], { text: 'org.example.demo' }).length, 1);
  assert.equal(filterLogs([row], { text: '<private>' }).length, 1);
});

test('empty messages, extra colons and embedded Unicode separators stay on their line', () => {
  const [empty, full] = parseLog('00:00:00 1 2 E C00000/Job:\n00:00:01 1 2 I A00000/Job:abc:xy\u2028z');
  assert.equal(empty.parsed, true);
  assert.equal(empty.message, '');
  assert.equal(full.message, 'abc:xy\u2028z');
});

test('mixed line endings retain duplicates, whitespace and physical line numbers', () => {
  const text = ['', samples[0], '', samples[5]].join('\r\n') + '\r  \n' + samples[0] + '\n';
  const result = parseLog(text);
  assert.deepEqual(result.map(row => [row.line, row.raw]), [
    [2, samples[0]], [4, samples[5]], [5, '  '], [6, samples[0]],
  ]);
  assert.deepEqual(result[1], {
    line: 4, raw: samples[5], time: '', level: '?',
    pid: '', tid: '', domain: '', tag: '', message: samples[5], parsed: false,
  });
  assert.deepEqual(parseLog(''), []);
  assert.deepEqual(parseLog('\r\n\n\r'), []);
  assert.throws(() => parseLog(null), TypeError);
});

test('unrecognized headers and invalid clock or calendar values retain their raw text', () => {
  const bad = [
    '12-32', '13-01', '04-31', '00-01', '07-00', '1900-02-29', '2023-02-29',
  ].map(date => date + ' 11:00:00 1 2 I A00000/Job: new');
  bad.push(
    '12-31 24:00:00 0 0 D A00000/Job: new',
    '11:60:00 1 2 D A00000/Job: new',
    '11:00:60 1 2 D A00000/Job: new',
    '11:00:00.1234567890 1 2 D A00000/Job: new',
    '11:00:00 1 2 V A00000/Job: new',
    '11:00:00 1 2 D A00000/: new',
    '11:00:00 1 2 D A00000/Job',
    '11:00:00 1 2 D ABC/Job: new',
    '1234567890.123 1 2 D A00000/Job: new',
    '11:00:00 1-2 A12345/ org.example.demo I',
    '11:00:00 1-2 xyz/Job org.example.demo I',
    'this line has no clock',
  );
  const parsed = parseLog(bad.join('\n'));
  assert.deepEqual(parsed.map(row => row.message), bad);
  assert.ok(parsed.every(row => !row.parsed && row.level === '?' && row.time === ''));
  for (const date of ['02-29', '2000-02-29', '2028-02-29']) {
    assert.ok(parseLog(date + ' 11:00:00 1 2 I A00000/Job: ok')[0].parsed);
  }
});

test('filtering keeps order and references without mutating records or criteria', () => {
  const levels = Object.freeze(['I', 'W', 'E', 'D', 'F']);
  const all = Object.freeze({ levels, tag: '', domain: '', pid: '', tid: '', start: '', end: '', text: '', exclude: '' });
  for (const query of [undefined, {}, { levels: [] }, all, { levels: [...levels, '?'] }]) {
    const result = filterLogs(rows, query);
    assert.notEqual(result, rows);
    assert.deepEqual(result, rows);
    assert.ok(result.every((record, index) => record === rows[index]));
  }
  assert.deepEqual(lines({ levels: ['?'] }), [6]);
  assert.deepEqual(lines({ levels: ['I', 'I', 'I', 'I', 'W'] }), [1, 2]);
  assert.deepEqual(lines({ levels: ['F', '?'] }), [5, 6]);
});

test('full-line inclusion and exclusion use literal substrings and optional case folding', () => {
  assert.deepEqual(lines({ text: '[a.*](x)+' }), [4, 6]);
  assert.deepEqual(lines({ text: '(' }), [4, 6]);
  assert.deepEqual(lines({ text: '.*', exclude: 'follow' }), [4]);
  assert.deepEqual(lines({ text: 'RETRY', exclude: 'Retry 1' }), [4, 5]);
  assert.deepEqual(lines({ text: 'RETRY', caseSensitive: true }), [5]);
  assert.deepEqual(lines({ exclude: 'RETRY', caseSensitive: true }), [1, 2, 3, 4, 6]);
  assert.deepEqual(lines({ text: '01234/queue' }), [1, 3]);
  assert.deepEqual(lines({ text: '4102-4103' }), [2, 3]);
  assert.deepEqual(lines({ text: '👁️' }), [4]);
  assert.deepEqual(lines({ text: '  ' }), [1, 6]);
});

test('exact fields preserve case and leading zeros, with AND across conditions', () => {
  assert.deepEqual(lines({ pid: '14' }), []);
  assert.deepEqual(lines({ pid: '014' }), [4]);
  assert.deepEqual(lines({ tid: '410' }), []);
  assert.deepEqual(lines({ tag: 'queue' }), []);
  assert.deepEqual(lines({ domain: 'C0ABCD' }), []);
  assert.deepEqual(lines({ tag: '队列::调试', domain: 'C0abcd' }), [4]);
  assert.deepEqual(lines({
    tag: 'Queue', pid: '4102', tid: '4103', domain: 'A01234', levels: ['W', 'I', 'E'],
    start: '23:59:59', end: '00:00:01.375', text: 'queue', exclude: 'retry',
  }), [3]);
});

test('time bounds are inclusive and cross midnight without reordering or matching continuations', () => {
  assert.deepEqual(lines({ start: '23:59:59.875', end: '00:00:00.125' }), [1, 2]);
  assert.deepEqual(lines({ start: '23:59:59.876', end: '00:00:00.124' }), []);
  assert.deepEqual(lines({ start: '00:00:00', end: '00:00:00' }), [2]);
  assert.deepEqual(lines({ start: '12:45:00' }), [1, 4, 5]);
  assert.deepEqual(lines({ end: '00:00:01' }), [2, 3]);
  assert.deepEqual(lines({ start: '13:05:09.5', end: '13:05:09.50' }), [5]);
  assert.deepEqual(lines({ start: '00:00:00', end: '23:59:59' }), [1, 2, 3, 4, 5]);
  const exact = ['.123000', '.123999999', '.124', '.9', '.999999999', ''].map(ms => '00:00:00' + ms + ' 5 6 I A00000/Job: end');
  const records = parseLog(exact.join('\n'));
  assert.deepEqual(filterLogs(records, { start: '00:00:00.123', end: '00:00:00.123' }), records.slice(0, 2));
  assert.deepEqual(filterLogs(records, { end: '00:00:00' }), records);
});

test('invalid bounds throw a named RangeError even with no records', () => {
  for (const key of ['start', 'end']) {
    for (const value of ['0:00:00', '00:00', '24:00:00', '03:60:00', '00:00:60', '00:00:00.1234', '00:00:00.', ' ', '00:00:00Z', null, 1]) {
      assert.throws(() => filterLogs([], { [key]: value }), error =>
        error instanceof RangeError && error.message.includes(key) && error.message.includes('HH:mm:ss'));
    }
  }
});

test('large repeated inputs and long malformed labels retain all records', () => {
  const count = 25000;
  const long = '07-12 00:00:00 1 2 W A00000/' + 'Q::'.repeat(75000);
  const records = parseLog((samples[0] + '\r\n').repeat(count) + long + '\n' + samples[2]);
  assert.equal(records.length, count + 2);
  assert.equal(records.at(-2).parsed, false);
  assert.equal(records.at(-2).raw, long);
  assert.equal(records.at(-1).line, count + 2);
  assert.equal(filterLogs(records, { levels: ['W'], text: 'retry' }).length, count);
  assert.deepEqual(filterLogs(records, { text: 'timeout' }), [records.at(-1)]);
});
