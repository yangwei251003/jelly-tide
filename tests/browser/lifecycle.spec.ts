import { expect, test, chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve, dirname, basename } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// Playwright automatically enables focus emulation on pages it controls.
// Launch its Chromium in a separate disposable profile so native visibility
// changes are delivered. Communication stays on inherited OS pipes.
test('真实切换 Chromium 标签页，战斗中自动暂停且不离线扣血', async ({ baseURL }, info) => {
  const parent = resolve(info.outputDir)
  await mkdir(parent, { recursive: true })
  const dir = await mkdtemp(resolve(parent, 'temporary-profile-'))
  const browser = spawn(
    chromium.executablePath(),
    [
      '--headless=new',
      '--disable-background-networking',
      '--disable-extensions',
      '--no-default-browser-check',
      '--no-first-run',
      '--ignore-gpu-blocklist',
      '--remote-debugging-pipe',
      `--user-data-dir=${dir}`,
      ...(process.platform !== 'win32' || process.env.SOFTWARE_GL
        ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
        : []),
      ...(process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true },
  )
  const ended = once(browser, 'exit')
  const input = browser.stdio[3] as NodeJS.WritableStream
  const output = browser.stdio[4] as NodeJS.ReadableStream
  let buffer = '',
    id = 0
  const pending = new Map<number, { resolve: (r: unknown) => void; reject: (e: Error) => void }>()
  function request<T = unknown>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const n = ++id
      pending.set(n, { resolve: (r) => resolve(r as T), reject })
      input.write(`${JSON.stringify({ method, params, sessionId, id: n })}\0`)
    })
  }
  const exceptions: string[] = []
  output.setEncoding('utf8')
  output.on('data', (chunk: string) => {
    const rows = (buffer + chunk).split('\0')
    buffer = rows.pop()!
    for (const row of rows) {
      if (!row) continue
      const res = JSON.parse(row)
      if (res.method === 'Runtime.exceptionThrown') exceptions.push(res.params.exceptionDetails.text)
      const task = pending.get(res.id)
      if (!task) continue
      pending.delete(res.id)
      if (res.error) task.reject(Error(JSON.stringify(res.error)))
      else task.resolve(res.result)
    }
  })
  try {
    const { targetInfos } = await request<{ targetInfos: { targetId: string; type: string }[] }>(
      'Target.getTargets',
    )
    const targetId = targetInfos.find((t) => t.type === 'page')!.targetId
    const { sessionId } = await request<{ sessionId: string }>('Target.attachToTarget', {
      targetId,
      flatten: true,
    })
    const js = async <T>(expression: string) => {
      const r = await request<{ result: { value: T }; exceptionDetails?: { text: string } }>(
        'Runtime.evaluate',
        { expression, awaitPromise: true, returnByValue: true },
        sessionId,
      )
      if (r.exceptionDetails) throw Error(r.exceptionDetails.text)
      return r.result.value
    }
    const until = async (condition: string) => {
      for (let i = 0; i < 180; i++) {
        if (await js<boolean>(condition)) return
        await delay(85)
      }
      throw Error(`没有达到预期状态 ${condition}`)
    }
    const click = async (action: string) => {
      const button = `document.querySelector('[data-act="${action}"]')`
      await until(`!!${button}`)
      await js(`${button}.click()`)
    }
    await request('Runtime.enable', {}, sessionId)
    await request('Page.navigate', { url: `${baseURL}/?qa` }, sessionId)
    await until('!!window.tide && !document.querySelector("#boot")')
    await click('new:survival')
    await click('create')
    await click('skip')
    const move = { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 }
    await request('Input.dispatchKeyEvent', { type: 'keyDown', ...move }, sessionId)
    await until('window.tide.state().threat')
    await request('Input.dispatchKeyEvent', { type: 'keyUp', ...move }, sessionId)
    await request('Target.createTarget', { url: 'about:blank', newWindow: false })
    await until('document.hidden && window.tide.state().screen==="pause"')
    const read = () =>
      js<{ clock: number; fraction: number; hp: number; threat: boolean; screen: string }>(
        `(()=>{const s=window.tide.state();return {clock:s.clock,fraction:s.fraction,hp:s.player.stats.hp,threat:s.threat,screen:s.screen}})()`,
      )
    const start = await read()
    expect(start.threat).toBe(true)
    await delay(2150)
    await request('Target.activateTarget', { targetId })
    await until('!document.hidden')
    const end = await read()
    console.log('切换前后', start, end)
    expect(end).toEqual(start)
    await click('back')
    await until(`window.tide.state().clock>${start.clock}`)
    expect(exceptions).toEqual([])
  } finally {
    if (browser.exitCode === null) {
      await request('Browser.close').catch(() => {})
      await ended
    }
    if (dirname(dir) === parent && basename(dir).startsWith('temporary-profile-')) {
      await rm(dir, { recursive: true, force: true, maxRetries: 4 })
    }
  }
})
