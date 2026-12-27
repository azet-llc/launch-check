// Opens the app on an empty profile and passes once its window has drawn something.
//   node launch-check.mjs "<path to the .app>"
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const port = 9444
const profile = mkdtempSync(join(tmpdir(), 'launch-check-'))
spawn('open', [
  '-n', '-g',
  '--env', 'AZET_DESKTOP_TELEMETRY_DISABLED=1',
  '--env', 'AZET_DESKTOP_UPDATER_DISABLED=1',
  '-a', process.argv[2],
  '--args', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`
])
let drawn = 0
for (let i = 0; i < 90 && drawn < 20; i++) {
  await new Promise((r) => setTimeout(r, 2000))
  const pages = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => [])
  const page = pages.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
  if (!page) continue
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  drawn = await new Promise((resolve) => {
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: {
      expression: "document.body.innerText.trim() ? document.body.querySelectorAll('*').length : 0",
      returnByValue: true
    } }))
    ws.onmessage = (m) => resolve(JSON.parse(m.data).result?.result?.value ?? 0)
    ws.onerror = () => resolve(0)
    setTimeout(() => resolve(0), 5000)
  })
  ws.close()
}
console.log(`launch check: the window drew ${drawn} elements`)
process.exit(drawn < 20 ? 1 : 0)
