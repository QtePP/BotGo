import test from 'node:test'
import assert from 'node:assert/strict'
import { appendCardVersion, cardFrame, editCard, initialCard, parseCardDsl } from '../modules/designer.mjs'

const game = 'PG-251'
const service = 'PG-252'
const article = 'PG-253'
const card = initialCard(game)
const json = JSON.stringify(card, null, 2)

test('each requirement has an independent card and a fixed template', () => {
  const themes = new Set()
  for (const id of [game, service, article]) {
    const original = initialCard(id)
    const decoded = parseCardDsl(id, JSON.stringify(original))
    assert.deepEqual(decoded, original)
    decoded.title = '已修改'
    assert.notEqual(initialCard(id).title, decoded.title)
    themes.add(original.template)
  }
  assert.equal(themes.size, 3)
  assert.throws(() => parseCardDsl(article, json), /模板/)
  assert.throws(() => initialCard('constructor'), /需求/)
  assert.throws(() => initialCard('PG-250'), /需求/)
})

test('the JSON schema rejects invalid keys, duplicate keys and non-template data', () => {
  for (const raw of [
    'null', '{}', '[]', '', '{', json + json, json + ' '.repeat(4096),
    json.replace('{', '{"url":"a",'),
    json.replace('{', '{"__proto__": {"template":"game"},'),
    json.replace('{', '{"constructor":"foo",'),
    json.replace('{', '{"title":"<script>",'),
    json.replace('{', '{"tit\\u006ce":"重复",'),
    json.replace('"title"', '"id"'),
  ]) assert.throws(() => parseCardDsl(game, raw))
  const bad = {
    schema: [0, null, '1'], layout: ['prototype', '__proto__', '{}', [], 1],
    motion: ['spin', 'url(x)', 'constructor'], palette: ['rgb', '#ffff00', ['pine']],
    duration: [0, 400.1, '400', 4000, { ms: 400 }], radius: ['20', -1, 'inherit'],
    title: ['', ' ', '\t', '标题\n', '\t标题', 1, null, false, {}, ['text'], '星'.repeat(17)],
    button: ['过'.repeat(9)], subtitle: ['长'.repeat(31)],
  }
  for (const [key, values] of Object.entries(bad)) {
    for (const value of values) {
      assert.throws(() => parseCardDsl(game, JSON.stringify({ ...card, [key]: value })), key)
    }
  }
})

test('all entry points reject markup, external resources and executable text', () => {
  for (const text of [
    '<b>标题</b>', '</textarea>', '<script>', '<svg onload=x>', 'onerror', 'onclick',
    'javascript:x', 'javascript', 'eval(1)', 'fetch', 'url(a)', 'data:foo', 'http',
    'https://a.cn', 'a.example', '//x', '127.0.0.1', 'a。com', 'file:/x', 'a@b',
    'x\n标题', 'x\u202ey', 'a\u200bb', 'x&copy', 'Ａ＜Ｂ', 'x\"y', 'www',
  ]) {
    const invalid = { ...card, subtitle: text }
    assert.throws(() => parseCardDsl(game, JSON.stringify(invalid)), text)
    assert.throws(() => editCard(game, card, '副标题改成「' + text + '」'), text)
    assert.throws(() => appendCardVersion(game, [], invalid), text)
    assert.throws(() => cardFrame(game, invalid, 0), text)
  }
  assert.throws(() => parseCardDsl(game, json.replace(card.title, '\\u003cimg\\u003e')))
})

test('local instructions change exactly one field and reject unrecognized commands', () => {
  const examples = [
    ['请把标题改成「星海奇旅」', 'title', '星海奇旅'],
    ['副标题改成「听见河岸的春天」', 'subtitle', '听见河岸的春天'],
    ['按钮文案改为“现在报名”', 'button', '现在报名'],
    ['布局切换到左右图文', 'layout', 'split'], ['配色换成松绿', 'palette', 'pine'],
    ['动效改成渐显', 'motion', 'fade'], ['时长设为650毫秒', 'duration', 650], ['圆角设为12px', 'radius', 12],
  ]
  for (const [instruction, key, expected] of examples) {
    assert.deepEqual(editCard(game, card, instruction), { ...initialCard(game), [key]: expected })
  }
  assert.deepEqual(card, initialCard(game))
  for (const command of ['发送私聊', '打开网页', '动效改成旋转', '圆角改成50', '时长改成2s', '按钮改成']) {
    assert.throws(() => editCard(game, card, command))
  }
})

test('saved versions are snapshots and repeating an unchanged save is idempotent', () => {
  const history = appendCardVersion(game, [], card)
  const draft = editCard(game, card, '按钮改成提醒我')
  const saved = appendCardVersion(game, history, draft)
  assert.equal(history.length, 1)
  assert.equal(saved.length, 2)
  assert.equal(saved[1].version, 2)
  assert.equal(appendCardVersion(game, saved, draft), saved)
  draft.button = '改写'
  assert.equal(saved[1].dsl.button, '提醒我')
  assert.equal(saved[0].dsl.button, card.button)
  assert.throws(() => appendCardVersion(service, history, initialCard(service)))
})

test('tap previews stay local and never mutate the card or another requirement', () => {
  assert.match(cardFrame(game, card, 0).badge, /10:00/)
  assert.doesNotMatch(cardFrame(game, card, 2).badge, /10:00/)
  for (const [id, targets] of [[game, [1, 0, 3, 2]], [service, [1, 0, 1]], [article, [1, 2, 1]]]) {
    const dsl = initialCard(id)
    for (const [index, next] of targets.entries()) {
      const frame = cardFrame(id, dsl, index)
      assert.equal(frame.next, next)
      assert.ok(frame.name)
      assert.notEqual(cardFrame(id, dsl, next).name, frame.name)
    }
    assert.deepEqual(dsl, initialCard(id))
    for (const index of [-1, targets.length, 0.5, '0']) assert.throws(() => cardFrame(id, dsl, index))
  }
})
