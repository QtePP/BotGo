// Standalone test-only macOS fixture. No install, credentials, or DSH profile.
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'

if (process.platform !== 'darwin') throw Error('macOS required')
const base = realpathSync(mkdtempSync(join(tmpdir(), 'botgo-qa-')))
chmodSync(base, 0o700)
const app = join(base, 'BotGoFixture.app')
const dir = join(app, 'Contents')
mkdirSync(join(dir,'Resources'), { recursive: true })
mkdirSync(join(dir,'MacOS'))
writeFileSync(join(dir, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>BotGoFixture</string>
<key>CFBundleIdentifier</key><string>local.botgo.fixture.${randomUUID()}</string>
<key>CFBundleName</key><string>BotGoFixture</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSUIElement</key><true/>
</dict></plist>`)
writeFileSync(join(dir,'Resources','fixture.json'), JSON.stringify({
  node: process.execPath, script: join(import.meta.dirname, 'host.mjs'),
}))
execFileSync('/usr/bin/xcrun', ['swiftc', '-swift-version', '5', '-module-cache-path', join(base,'cache'),
  join(import.meta.dirname, 'Window.swift'), '-o', join(dir, 'MacOS', 'BotGoFixture')], { stdio: 'inherit' })
console.log(app)
