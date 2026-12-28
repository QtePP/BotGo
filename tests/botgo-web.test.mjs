import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { serve } from '../botgo/server.mjs'
import { viewport } from '../botgo/browser/provider.mjs'

function findBrowserExecutable() {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) return undefined
  const candidates = process.platform === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      ]
    : process.platform === 'win32'
      ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
          .filter(Boolean)
          .flatMap(p => [
            join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
            join(p, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          ])
      : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']
  return candidates.find(existsSync)
}

async function launchTestBrowser(root) {
  const env = { HOME: root, USERPROFILE: root, LANG: 'zh_CN.UTF-8', TMPDIR: tmpdir(), PATH: process.env.PATH }
  for (const k of ['TEMP', 'TMP', 'SystemRoot', 'WINDIR', 'PLAYWRIGHT_BROWSERS_PATH']) {
    if (process.env[k]) env[k] = process.env[k]
  }
  return chromium.launch({
    executablePath: findBrowserExecutable(),
    headless: true,
    chromiumSandbox: true,
    timeout: 18000,
    env,
    args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
  })
}

function createFakeDsh({ openedPanels = [] } = {}) {
  let seq = 0
  return () => ({
    info() {
      return {
        status: 'ready',
        ready: true,
        version: '0.4.0-test',
        plugins: ['botgo-host'],
        connectors: ['local'],
        tools: ['browser_draft', 'browser_read', 'browser_submit'],
      }
    },
    async start() {
      return this.info()
    },
    async stop() {},
    async open({ panel }) {
      openedPanels.push(panel)
      return { ok: true, panel }
    },
    async run({ taskId, action, prompt, signal, onStep }) {
      signal?.throwIfAborted()
      const turn = ++seq
      if (action && onStep) {
        await onStep({ action, signal })
        return {
          status: 'completed',
          dshSessionId: `dsh-sess-${taskId}`,
          tool: `botgo_${action}`,
          receipt: {
            id: `rcpt-${taskId}-${turn}`,
            turn,
            startSeq: turn * 10,
            callSeq: turn * 10 + 1,
            resultSeq: turn * 10 + 2,
            endSeq: turn * 10 + 3,
          },
        }
      }
      return {
        status: 'completed',
        dshSessionId: `dsh-sess-${taskId}`,
        tool: 'botgo_text',
        reply: `ok:${prompt || 'run'}`,
        receipt: {
          id: `rcpt-${taskId}-${turn}`,
          turn,
          startSeq: turn * 10,
          callSeq: turn * 10 + 1,
          resultSeq: turn * 10 + 2,
          endSeq: turn * 10 + 3,
        },
      }
    },
  })
}

async function waitFor(fn, { timeoutMs = 15000, intervalMs = 80, label = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs
  let lastErr = null
  while (Date.now() < deadline) {
    try {
      const val = await fn()
      if (val) return val
    } catch (err) {
      lastErr = err
    }
    await new Promise(r => setTimeout(r, intervalMs))
  }
  throw new Error(`Timed out waiting for ${label}${lastErr ? `: ${lastErr.message}` : ''}`)
}

async function apiReq(origin, path, { method = 'GET', body, headers = {} } = {}) {
  const reqHeaders = { 'x-botgo-view': 'workspace', ...headers }
  if (method === 'POST') {
    reqHeaders['content-type'] = reqHeaders['content-type'] ?? 'application/json'
    reqHeaders.origin = reqHeaders.origin ?? origin
  }
  const res = await fetch(`${origin}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    // non-JSON response
  }
  return { status: res.status, headers: res.headers, text, json }
}

test('Web workbench serves static assets under strict CSP with zero runtime CSP/console errors', async t => {
  const root = mkdtempSync(join(tmpdir(), 'botgo-web-csp-'))
  const openedPanels = []
  const app = await serve({ profile: root, dshFactory: createFakeDsh({ openedPanels }) })
  const browser = await launchTestBrowser(root)
  t.after(async () => {
    await browser.close().catch(() => {})
    await app.close().catch(() => {})
    rmSync(root, { recursive: true, force: true })
  })

  // 1. Verify strict CSP & security headers on static assets
  for (const [assetPath, expectedType] of [
    ['/', 'text/html'],
    ['/app.js', 'text/javascript'],
    ['/style.css', 'text/css'],
    ['/icon.svg', 'image/svg+xml'],
  ]) {
    const res = await fetch(`${app.origin}${assetPath}`)
    assert.equal(res.status, 200, `${assetPath} should return 200`)
    assert.ok((res.headers.get('content-type') || '').includes(expectedType), `${assetPath} content-type should include ${expectedType}`)
    const csp = res.headers.get('content-security-policy') || ''
    assert.match(csp, /default-src 'none'/)
    assert.match(csp, /script-src 'self'/)
    assert.match(csp, /style-src 'self'/)
    assert.match(csp, /img-src 'self' blob:/)
    assert.match(csp, /frame-ancestors 'none'/)
    assert.equal(res.headers.get('x-frame-options'), 'DENY')
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  }

  // 2. Verify API boundary guards
  const noHeader = await fetch(`${app.origin}/api/state`)
  assert.equal(noHeader.status, 403)
  const wrongOrigin = await apiReq(app.origin, '/api/open', {
    method: 'POST',
    body: { panel: 'agent' },
    headers: { origin: 'http://evil.example' },
  })
  assert.equal(wrongOrigin.status, 403)
  const wrongType = await apiReq(app.origin, '/api/open', {
    method: 'POST',
    body: '{"panel":"agent"}',
    headers: { 'content-type': 'text/plain' },
  })
  assert.equal(wrongType.status, 415)

  // 3. Load Web Workbench in real Chromium and assert zero CSP/console/page errors
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  const page = await context.newPage()
  const errors = []
  const cspViolations = []
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`)
  })
  await page.addInitScript(() => {
    window.__cspViolations = []
    document.addEventListener('securitypolicyviolation', e => {
      window.__cspViolations.push(`${e.violatedDirective}:${e.blockedURI}`)
    })
  })

  await page.goto(app.origin, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#pill-sse.pill-ok', { timeout: 8000 })
  await page.waitForSelector('#pill-dsh.pill-ok', { timeout: 8000 })

  // Verify 9 DSH panel buttons and click one
  const panelCount = await page.locator('.panel-btn').count()
  assert.equal(panelCount, 9)
  await page.click('.panel-btn[data-panel="studio"]')
  await waitFor(() => openedPanels.includes('studio'), { label: 'studio panel open' })

  const pageCsp = await page.evaluate(() => window.__cspViolations)
  cspViolations.push(...pageCsp)
  assert.deepEqual(cspViolations, [], 'Expected zero CSP violations')
  assert.deepEqual(errors, [], 'Expected zero console/page errors')
  await context.close()
})

test('Real Chromium takeover on form.html via Web UI: draft -> zoom -> Chinese IME edit -> return -> single submit', async t => {
  const root = mkdtempSync(join(tmpdir(), 'botgo-web-takeover-'))
  const app = await serve({ profile: root, dshFactory: createFakeDsh() })
  const browser = await launchTestBrowser(root)
  t.after(async () => {
    await browser.close().catch(() => {})
    await app.close().catch(() => {})
    rmSync(root, { recursive: true, force: true })
  })

  const context = await browser.newContext({ viewport: { width: 1280, height: 920 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto(app.origin, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#pill-sse.pill-ok', { timeout: 8000 })

  // Create a browser takeover task via UI
  await page.selectOption('#new-task-kind', 'browser')
  await page.click('#btn-create-task')

  // Wait for Bot to launch real form.html, generate 24-hex marker, fill draft, and enter waiting_human
  const waitingTask = await waitFor(async () => {
    const tasks = app.hub.list()
    const b = tasks.find(x => x.kind === 'browser')
    return b && b.status === 'waiting_human' && b.pageId ? b : null
  }, { timeoutMs: 20000, label: 'browser task waiting_human' })
  assert.match(waitingTask.pageId, /^[0-9a-f]{24}$/)

  // Wait for live preview image (blob: URL) to appear
  await page.waitForFunction(() => {
    const img = document.getElementById('stage-img')
    const frame = document.getElementById('stage-frame')
    return img && !frame.classList.contains('is-hidden') && img.src.startsWith('blob:') && img.complete && img.naturalWidth > 0
  }, { timeout: 15000 })

  // Explicit Takeover
  await page.waitForSelector('#btn-take:not([disabled])', { timeout: 8000 })
  await page.click('#btn-take')
  await page.waitForFunction(() => {
    return document.getElementById('controller-text')?.textContent?.includes('human')
      && !document.getElementById('ime-input')?.disabled
  }, { timeout: 8000 })

  // Test zoom control (125% -> 1000px width, then back to 100% -> 800px)
  await page.click('.zoom-btn[data-zoom="125"]')
  const zoom125Width = await page.evaluate(() => {
    const wrap = document.getElementById('stage-wrap')
    const img = document.getElementById('stage-img')
    return { hasClass: wrap.classList.contains('zoom-125'), width: Math.round(img.getBoundingClientRect().width) }
  })
  assert.equal(zoom125Width.hasClass, true)
  assert.equal(zoom125Width.width, 1000)

  await page.click('.zoom-btn[data-zoom="100"]')
  const zoom100Width = await page.evaluate(() => Math.round(document.getElementById('stage-img').getBoundingClientRect().width))
  assert.equal(zoom100Width, viewport.width)

  // Edit value via Web UI: fill prefix + Chinese IME compositionend input
  await page.fill('#ime-input', '人工复核-')
  await page.click('#btn-fill-text')
  await page.waitForFunction(() => document.getElementById('takeover-telemetry')?.textContent?.includes('serial: 1'), { timeout: 8000 })

  // Dispatch Chinese IME compositionend on #ime-input
  await page.evaluate(() => {
    const input = document.getElementById('ime-input')
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }))
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '中文校样确认2026' }))
  })
  await page.waitForFunction(() => document.getElementById('takeover-telemetry')?.textContent?.includes('serial: 2'), { timeout: 8000 })

  // Optional screenshot capture during active live takeover
  if (process.env.BOTGO_CAPTURE_SCREENSHOT) {
    await page.waitForTimeout(700)
    await page.screenshot({ path: process.env.BOTGO_CAPTURE_SCREENSHOT, fullPage: true })
  }

  // Return control to Bot
  await page.click('#btn-return')

  // Wait for Bot to read back edited value and submit exactly once
  const completedTask = await waitFor(() => {
    const cur = app.hub.get(waitingTask.taskId)
    return cur && cur.status === 'completed' ? cur : null
  }, { timeoutMs: 20000, label: 'browser task completed' })

  assert.equal(completedTask.result.pageId, waitingTask.pageId)
  assert.equal(completedTask.result.verified, true)
  assert.equal(completedTask.result.changed, true)
  assert.equal(completedTask.result.submissions, 1)

  // Verify privacy: raw human input text MUST NOT be written into event stream
  const eventsRes = await apiReq(
    app.origin,
    `/api/events?taskId=${encodeURIComponent(waitingTask.taskId)}&runId=${encodeURIComponent(waitingTask.runId)}`,
  )
  assert.equal(eventsRes.status, 200)
  assert.equal(JSON.stringify(eventsRes.json).includes('中文校样确认2026'), false)
  assert.equal(JSON.stringify(eventsRes.json).includes('人工复核-'), false)

  // Verify UI displays completed submission count
  await page.waitForFunction(() => {
    return document.getElementById('task-result-box')?.textContent?.includes('submissions=1')
  }, { timeout: 8000 })

  assert.deepEqual(errors, [])
  await context.close()
})

test('2 parallel browser tasks stay strictly isolated across pages, callbacks, and progress', async t => {
  const root = mkdtempSync(join(tmpdir(), 'botgo-web-parallel-'))
  const app = await serve({ profile: root, dshFactory: createFakeDsh() })
  t.after(async () => {
    await app.close().catch(() => {})
    rmSync(root, { recursive: true, force: true })
  })

  const [resA, resB] = await Promise.all([
    apiReq(app.origin, '/api/new', { method: 'POST', body: { kind: 'browser', requestId: 'par-a' } }),
    apiReq(app.origin, '/api/new', { method: 'POST', body: { kind: 'browser', requestId: 'par-b' } }),
  ])
  assert.equal(resA.status, 201)
  assert.equal(resB.status, 201)
  const idA = resA.json.task.taskId
  const runA = resA.json.task.runId
  const idB = resB.json.task.taskId
  const runB = resB.json.task.runId
  assert.notEqual(idA, idB)

  const [waitA, waitB] = await Promise.all([
    waitFor(() => {
      const x = app.hub.get(idA)
      return x?.status === 'waiting_human' && x.pageId ? x : null
    }, { timeoutMs: 20000, label: 'task A waiting_human' }),
    waitFor(() => {
      const x = app.hub.get(idB)
      return x?.status === 'waiting_human' && x.pageId ? x : null
    }, { timeoutMs: 20000, label: 'task B waiting_human' }),
  ])
  assert.notEqual(waitA.pageId, waitB.pageId, 'Parallel tasks must own distinct synthetic page markers')

  // Take over and edit task A only
  const takeA = await apiReq(app.origin, '/api/take', {
    method: 'POST',
    body: { taskId: idA, runId: runA, pageId: waitA.pageId },
  })
  assert.equal(takeA.status, 200)
  const claimA = takeA.json.claim

  // Cross-task claim/pageId rejection: task A's claim must not operate on task B
  const crossInput = await apiReq(app.origin, '/api/input', {
    method: 'POST',
    body: {
      taskId: idB,
      runId: runB,
      pageId: waitB.pageId,
      claim: claimA,
      serial: 1,
      action: { type: 'fill', text: '越权修改' },
    },
  })
  assert.equal(crossInput.status, 409)

  // Apply edit to A and return A -> A completes while B remains waiting_human
  const editA = await apiReq(app.origin, '/api/input', {
    method: 'POST',
    body: {
      taskId: idA,
      runId: runA,
      pageId: waitA.pageId,
      claim: claimA,
      serial: 1,
      action: { type: 'fill', text: '任务A专属内容' },
    },
  })
  assert.equal(editA.status, 200)
  const retA = await apiReq(app.origin, '/api/return', {
    method: 'POST',
    body: { taskId: idA, runId: runA, pageId: waitA.pageId, claim: claimA },
  })
  assert.equal(retA.status, 200)

  const doneA = await waitFor(() => {
    const x = app.hub.get(idA)
    return x?.status === 'completed' ? x : null
  }, { timeoutMs: 15000, label: 'task A completed' })
  assert.equal(doneA.result.pageId, waitA.pageId)
  assert.equal(doneA.result.submissions, 1)

  // Task B must still be untouched in waiting_human
  assert.equal(app.hub.get(idB).status, 'waiting_human')

  // Now complete Task B independently
  const takeB = await apiReq(app.origin, '/api/take', {
    method: 'POST',
    body: { taskId: idB, runId: runB, pageId: waitB.pageId },
  })
  assert.equal(takeB.status, 200)
  const claimB = takeB.json.claim
  assert.equal(
    (await apiReq(app.origin, '/api/input', {
      method: 'POST',
      body: { taskId: idB, runId: runB, pageId: waitB.pageId, claim: claimB, serial: 1, action: { type: 'fill', text: '任务B独立内容' } },
    })).status,
    200,
  )
  assert.equal(
    (await apiReq(app.origin, '/api/return', {
      method: 'POST',
      body: { taskId: idB, runId: runB, pageId: waitB.pageId, claim: claimB },
    })).status,
    200,
  )

  const doneB = await waitFor(() => {
    const x = app.hub.get(idB)
    return x?.status === 'completed' ? x : null
  }, { timeoutMs: 15000, label: 'task B completed' })
  assert.equal(doneB.result.pageId, waitB.pageId)
  assert.equal(doneB.result.submissions, 1)

  // Verify event streams never cross-contaminate
  const evA = (await apiReq(app.origin, `/api/events?taskId=${idA}&runId=${runA}`)).json.events
  const evB = (await apiReq(app.origin, `/api/events?taskId=${idB}&runId=${runB}`)).json.events
  assert.ok(evA.length > 0 && evA.every(e => e.taskId === idA && e.runId === runA))
  assert.ok(evB.length > 0 && evB.every(e => e.taskId === idB && e.runId === runB))
})

test('Web close/reopen recovers same taskId/runId and event cursor without losing task state', async t => {
  const root = mkdtempSync(join(tmpdir(), 'botgo-web-recover-'))
  const app = await serve({ profile: root, dshFactory: createFakeDsh(), leaseMs: 1200 })
  const browser = await launchTestBrowser(root)
  t.after(async () => {
    await browser.close().catch(() => {})
    await app.close().catch(() => {})
    rmSync(root, { recursive: true, force: true })
  })

  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  const page1 = await context.newPage()
  await page1.goto(app.origin, { waitUntil: 'domcontentloaded' })
  await page1.click('#btn-create-task')

  const task = await waitFor(() => {
    const x = app.hub.list().find(i => i.kind === 'browser')
    return x?.status === 'waiting_human' && x.pageId ? x : null
  }, { timeoutMs: 20000, label: 'task waiting_human before close' })

  await page1.waitForFunction(id => {
    return document.getElementById('hud-ids')?.textContent?.includes(`task=${id}`)
  }, task.taskId, { timeout: 8000 })

  // Take over in page1, then close page1 abruptly to simulate tab close / disconnect
  await page1.click('#btn-take')
  await waitFor(() => app.hub.get(task.taskId)?.status === 'human', { timeoutMs: 8000, label: 'status human' })
  await page1.close()

  // Server must release lease / drop back to waiting_human (either via pagehide keepalive or leaseMs timeout)
  await waitFor(() => {
    const cur = app.hub.get(task.taskId)
    return cur && cur.status === 'waiting_human' && cur.controller === 'none'
  }, { timeoutMs: 8000, label: 'disconnect reverts to waiting_human' })

  // Reopen Web Workbench in same browser context (same localStorage)
  const page2 = await context.newPage()
  await page2.goto(app.origin, { waitUntil: 'domcontentloaded' })
  await page2.waitForFunction(({ taskId, runId }) => {
    const hud = document.getElementById('hud-ids')?.textContent || ''
    return hud.includes(`task=${taskId}`) && hud.includes(`run=${runId}`)
  }, { taskId: task.taskId, runId: task.runId }, { timeout: 8000 })

  // Verify no duplicate sequence numbers in timeline after SSE replay
  const seqs = await page2.evaluate(() => {
    return [...document.querySelectorAll('#event-timeline .timeline-item .mono:first-child')].map(el => el.textContent)
  })
  assert.ok(seqs.length > 0)
  assert.equal(new Set(seqs).size, seqs.length, 'Recovered timeline should not duplicate events')

  // Verify explicit drop & cancel via reopened UI
  await page2.waitForSelector('#btn-take:not([disabled])', { timeout: 8000 })
  await page2.click('#btn-take')
  await waitFor(() => app.hub.get(task.taskId)?.status === 'human', { timeoutMs: 8000, label: 're-take human' })

  await page2.click('#btn-drop')
  await waitFor(() => app.hub.get(task.taskId)?.status === 'waiting_human', { timeoutMs: 8000, label: 'explicit drop -> waiting_human' })

  await page2.click('#btn-cancel')
  const cancelled = await waitFor(() => {
    const cur = app.hub.get(task.taskId)
    return cur?.status === 'cancelled' ? cur : null
  }, { timeoutMs: 8000, label: 'task cancelled' })
  assert.equal(cancelled.receipt?.status, 'cancelled')

  // Late takeover after cancel must be rejected
  const lateTake = await apiReq(app.origin, '/api/take', {
    method: 'POST',
    body: { taskId: task.taskId, runId: task.runId, pageId: task.pageId },
  })
  assert.equal(lateTake.status, 409)

  await context.close()
})

test('Sensitive page triggers recording/preview pause, blocks takeover/return, and allows safe cancel', async t => {
  const root = mkdtempSync(join(tmpdir(), 'botgo-web-sensitive-'))
  const formHtml = readFileSync(new URL('../botgo/browser/form.html', import.meta.url), 'utf8')
  const browser = await launchTestBrowser(root)
  let triggerSensitive = null

  // Real Chromium pool wrapping form.html that exposes a hook to inject a password/data-sensitive element
  const sensitivePool = {
    async create({ onLost }) {
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN' })
      const pg = await ctx.newPage()
      await pg.route('**/*', route => {
        if (route.request().url() === 'http://botgo.test/proof' && route.request().isNavigationRequest()) {
          return route.fulfill({ status: 200, contentType: 'text/html;charset=utf-8', body: formHtml })
        }
        return route.abort()
      })
      await pg.goto('http://botgo.test/proof', { waitUntil: 'domcontentloaded' })
      const marker = await pg.evaluate(() => window.botgoFixture.marker)
      let active = true
      let halted = false
      const lost = () => {
        if (halted || !active) return
        halted = true
        onLost()
      }
      const verify = async () => {
        const ok = active && !halted && !pg.isClosed() && await pg.evaluate(id => {
          return window.botgoFixture?.marker === id
            && !document.querySelector('input,iframe,[data-sensitive],[autocomplete="current-password"]')
        }, marker).catch(() => false)
        if (!ok) {
          lost()
          throw Object.assign(new Error('原页面已改变，已停止预览与控制'), { safe: true, status: 409 })
        }
      }
      triggerSensitive = async () => {
        await pg.evaluate(() => {
          const pw = document.createElement('input')
          pw.type = 'password'
          pw.setAttribute('autocomplete', 'current-password')
          pw.setAttribute('data-sensitive', 'true')
          document.body.appendChild(pw)
        })
      }
      return {
        pageId: marker,
        async close() {
          if (!active) return
          active = false
          await ctx.close().catch(() => {})
        },
        async draft() {
          await verify()
          const text = '合成草稿 · ' + marker.slice(0, 6).toUpperCase()
          await pg.locator('#note').fill(text)
          return text
        },
        async read() {
          await verify()
          return pg.locator('#note').inputValue()
        },
        async submit(value) {
          await verify()
          return pg.evaluate(({ marker: m, value: v }) => {
            const f = window.botgoFixture
            return f.marker === m && f.confirm(v) && f.submissions === 1 ? { pageId: f.marker, submissions: 1 } : null
          }, { marker, value })
        },
        async capture() {
          await verify()
          return pg.screenshot({ type: 'jpeg', quality: 80, animations: 'disabled' })
        },
        async act() {
          await verify()
        },
      }
    },
    async close() {},
  }

  const app = await serve({ profile: root, dshFactory: createFakeDsh(), pool: sensitivePool })
  t.after(async () => {
    await app.close().catch(() => {})
    await browser.close().catch(() => {})
    rmSync(root, { recursive: true, force: true })
  })

  const uiContext = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  const uiPage = await uiContext.newPage()
  await uiPage.goto(app.origin, { waitUntil: 'domcontentloaded' })
  await uiPage.click('#btn-create-task')

  const task = await waitFor(() => {
    const x = app.hub.list().find(i => i.kind === 'browser')
    return x?.status === 'waiting_human' && x.pageId ? x : null
  }, { timeoutMs: 15000, label: 'sensitive test task waiting_human' })

  // Wait until preview is active
  await uiPage.waitForFunction(() => !document.getElementById('stage-frame')?.classList.contains('is-hidden'), { timeout: 10000 })

  // Inject sensitive password input into the target page -> next frame capture triggers verify() -> onLost() -> blocked
  assert.equal(typeof triggerSensitive, 'function')
  await triggerSensitive()

  await waitFor(() => app.hub.get(task.taskId)?.blocked === true, { timeoutMs: 10000, label: 'task blocked on sensitive page' })

  // Frame endpoint must now refuse streaming
  const frameRes = await apiReq(app.origin, `/api/frame?taskId=${task.taskId}&runId=${task.runId}&pageId=${task.pageId}`)
  assert.equal(frameRes.status, 409)

  // Web UI must show sensitive recording-paused banner, hide stage-frame, disable take/return, and keep cancel enabled
  await uiPage.waitForFunction(() => {
    const banner = document.getElementById('sensitive-banner')
    const frame = document.getElementById('stage-frame')
    const title = document.getElementById('placeholder-title')?.textContent || ''
    return banner?.classList.contains('is-blocked')
      && frame?.classList.contains('is-hidden')
      && title.includes('暂停')
      && document.getElementById('btn-take')?.disabled
      && !document.getElementById('btn-cancel')?.disabled
  }, { timeout: 10000 })

  // User safely cancels blocked task
  await uiPage.click('#btn-cancel')
  await waitFor(() => app.hub.get(task.taskId)?.status === 'cancelled', { timeoutMs: 8000, label: 'blocked task cancelled' })
  await uiContext.close()
})

test('Lightweight /takeover mode, /api/plaza/snapshot, /api/network/state, POST /api/network/route, and compact plaza panel', async t => {
  const root = mkdtempSync(join(tmpdir(), 'botgo-web-plaza-'))
  const app = await serve({ profile: root, dshFactory: createFakeDsh() })
  const browser = await launchTestBrowser(root)
  t.after(async () => {
    await browser.close().catch(() => {})
    await app.close().catch(() => {})
    rmSync(root, { recursive: true, force: true })
  })

  // 1. Verify GET /takeover serves HTML under strict CSP
  const takeoverRes = await fetch(`${app.origin}/takeover?mode=takeover`)
  assert.equal(takeoverRes.status, 200)
  assert.ok((takeoverRes.headers.get('content-type') || '').includes('text/html'))
  const csp = takeoverRes.headers.get('content-security-policy') || ''
  assert.match(csp, /default-src 'none'/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.equal(takeoverRes.headers.get('x-frame-options'), 'DENY')

  // 2. Seed persistent expert nodes, synaptic edge, and memories on hub.network
  app.hub.network.registerNode({
    botId: 'bot-router',
    displayName: 'Router Bot',
    domains: ['general'],
    status: 'online',
  })
  app.hub.network.registerNode({
    botId: 'bot-tax',
    displayName: 'Tax Specialist',
    domains: ['tax'],
    status: 'online',
  })
  app.hub.network.setEdge({
    fromBot: 'bot-router',
    toBot: 'bot-tax',
    domain: 'tax',
    weight: 0.92,
  })
  const sess = app.hub.network.bindSession({ sessionId: 'sess-tax-1', botId: 'bot-tax' })
  assert.equal(sess.botId, 'bot-tax')
  app.hub.network.distillTrajectory({
    botId: 'bot-tax',
    sessionId: 'sess-tax-1',
    domain: 'tax',
    pattern: 'vat-filing',
    steps: ['verify invoice totals', 'submit vat form'],
    verifiedAcceptance: true,
    executorId: 'bot-tax',
    acceptedBy: 'bot-auditor',
    authorizedShare: true,
  })
  app.hub.network.distillTrajectory({
    botId: 'bot-tax',
    sessionId: 'sess-tax-1',
    domain: 'tax',
    pattern: 'private-secret-draft',
    steps: ['SECRET_TAX_TOKEN_9999'],
    verifiedAcceptance: true,
    executorId: 'bot-tax',
    acceptedBy: 'bot-auditor',
    authorizedShare: false,
  })

  // 3. Verify GET /api/network/state and POST /api/network/route
  const netState = await apiReq(app.origin, '/api/network/state')
  assert.equal(netState.status, 200)
  assert.equal(netState.json.available, true)
  assert.ok(netState.json.bots.length >= 2)
  assert.ok(netState.json.edges.length >= 1)

  const badRoute = await apiReq(app.origin, '/api/network/route', { method: 'POST', body: {} })
  assert.equal(badRoute.status, 400)

  const routeRes = await apiReq(app.origin, '/api/network/route', {
    method: 'POST',
    body: { domain: 'tax', fromBot: 'bot-router', maxHops: 4 },
  })
  assert.equal(routeRes.status, 200)
  assert.equal(routeRes.json.available, true)
  assert.equal(routeRes.json.found, true)
  assert.equal(routeRes.json.matchedBot, 'bot-tax')
  assert.deepEqual(routeRes.json.path, ['bot-router', 'bot-tax'])

  // 4. Create a browser task so waiting_human appears in /api/plaza/snapshot
  const created = await apiReq(app.origin, '/api/new', {
    method: 'POST',
    body: { kind: 'browser', requestId: 'plaza-takeover-1' },
  })
  assert.equal(created.status, 201)
  const taskId = created.json.task.taskId
  const runId = created.json.task.runId
  await waitFor(() => {
    const cur = app.hub.get(taskId)
    return cur?.status === 'waiting_human' && cur.pageId ? cur : null
  }, { timeoutMs: 20000, label: 'plaza task waiting_human' })

  const snapRes = await apiReq(app.origin, '/api/plaza/snapshot')
  assert.equal(snapRes.status, 200)
  assert.equal(snapRes.json.nodeCard.protocol, 'botgo.peer/2')
  assert.equal(snapRes.json.nodeCard.runtime, 'dsh')
  assert.equal(snapRes.json.waitingHuman.length, 1)
  const takeoverUrl = snapRes.json.waitingHuman[0].takeoverUrl
  assert.ok(takeoverUrl.includes(`/takeover?taskId=${encodeURIComponent(taskId)}`))
  assert.ok(takeoverUrl.includes(`runId=${encodeURIComponent(runId)}`))
  assert.ok(takeoverUrl.includes('mode=takeover'))
  assert.equal(JSON.stringify(snapRes.json).includes('SECRET_TAX_TOKEN_9999'), false, 'Snapshot must never leak private memory')

  // 5. Standard workbench shows compact Bot Node & PeerNode Plaza badge/panel
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  const stdPage = await context.newPage()
  const stdErrors = []
  stdPage.on('pageerror', err => stdErrors.push(err.message))
  stdPage.on('console', msg => {
    if (msg.type() === 'error') stdErrors.push(msg.text())
  })
  await stdPage.goto(app.origin, { waitUntil: 'domcontentloaded' })
  await stdPage.waitForFunction(() => {
    const card = document.getElementById('network-plaza-card')
    const pill = document.getElementById('pill-network')
    return card && !card.classList.contains('is-hidden')
      && pill && !pill.classList.contains('is-hidden')
      && (document.getElementById('network-bots-list')?.textContent || '').includes('Tax Specialist')
  }, { timeout: 10000 })
  assert.deepEqual(stdErrors, [])
  await stdPage.close()

  // 6. Lightweight /takeover deep-link hides dashboard chrome and completes live takeover cleanly
  const tkPage = await context.newPage()
  const tkErrors = []
  tkPage.on('pageerror', err => tkErrors.push(err.message))
  tkPage.on('console', msg => {
    if (msg.type() === 'error') tkErrors.push(msg.text())
  })
  await tkPage.addInitScript(() => {
    window.__cspViolations = []
    document.addEventListener('securitypolicyviolation', e => {
      window.__cspViolations.push(`${e.violatedDirective}:${e.blockedURI}`)
    })
  })

  await tkPage.goto(takeoverUrl, { waitUntil: 'domcontentloaded' })
  await tkPage.waitForFunction(({ id, run }) => {
    const hud = document.getElementById('hud-ids')?.textContent || ''
    return document.body.classList.contains('mode-takeover')
      && hud.includes(`task=${id}`)
      && hud.includes(`run=${run}`)
  }, { id: taskId, run: runId }, { timeout: 10000 })

  const chromeCheck = await tkPage.evaluate(() => ({
    sidebarHidden: getComputedStyle(document.getElementById('workbench-sidebar')).display === 'none',
    timelineHidden: getComputedStyle(document.getElementById('timeline-card')).display === 'none',
    navHidden: getComputedStyle(document.querySelector('.nav-tabs')).display === 'none',
    panelStripHidden: getComputedStyle(document.querySelector('.panel-strip')).display === 'none',
    takeoverPillVisible: !document.getElementById('pill-takeover-mode').classList.contains('is-hidden'),
    fullLinkVisible: !document.getElementById('link-full-workbench').classList.contains('is-hidden'),
  }))
  assert.deepEqual(chromeCheck, {
    sidebarHidden: true,
    timelineHidden: true,
    navHidden: true,
    panelStripHidden: true,
    takeoverPillVisible: true,
    fullLinkVisible: true,
  })

  // Wait for live preview frame, take over, edit, return, and verify single submission
  await tkPage.waitForFunction(() => {
    const img = document.getElementById('stage-img')
    const frame = document.getElementById('stage-frame')
    return img && !frame.classList.contains('is-hidden') && img.src.startsWith('blob:') && img.naturalWidth > 0
  }, { timeout: 15000 })

  await tkPage.click('#btn-take')
  await tkPage.waitForFunction(() => !document.getElementById('ime-input')?.disabled, { timeout: 8000 })
  await tkPage.fill('#ime-input', '轻量接管确认')
  await tkPage.click('#btn-fill-text')
  await tkPage.waitForFunction(() => document.getElementById('takeover-telemetry')?.textContent?.includes('serial: 1'), { timeout: 8000 })
  await tkPage.click('#btn-return')

  const done = await waitFor(() => {
    const cur = app.hub.get(taskId)
    return cur?.status === 'completed' ? cur : null
  }, { timeoutMs: 20000, label: 'takeover mode task completed' })
  assert.equal(done.result.submissions, 1)
  assert.equal(done.result.verified, true)
  assert.equal(done.result.changed, true)

  const tkCsp = await tkPage.evaluate(() => window.__cspViolations)
  assert.deepEqual(tkCsp, [])
  assert.deepEqual(tkErrors, [])
  await context.close()
})
