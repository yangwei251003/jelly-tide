import './ui/screen.css'
import { App } from './app'
import { touchDevice } from './core/device'
import { attachProbe } from './probe'
import { Stage } from './render/scene'

const boot = document.getElementById('boot')!
const notice = boot.querySelector('p')!
function unavailable(message: string) {
  notice.textContent = message
  if (boot.querySelector('button')) return
  const button = document.createElement('button')
  button.textContent = '重新加载'
  button.className = 'btn milk'
  button.onclick = () => location.reload()
  boot.firstElementChild?.append(button)
}

// Some drivers grant a WebGL context but lose it before the renderer can read
// its limits. Only retry before the App has attached inputs and loaded saves.
function start(canvas: HTMLCanvasElement, attempt = 0, recovering = false) {
  canvas.tabIndex = -1
  const touch = touchDevice()
  let gl: WebGL2RenderingContext | null = null
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      // Depth is resolved in our scene pass. Asking the default framebuffer
      // for multisampling as well forces a second full-screen colour resolve.
      antialias: false,
      powerPreference: !attempt ? 'high-performance' : attempt === 1 ? 'default' : 'low-power',
    })
  } catch {
    // A WebView may throw while its graphics process is restarting.
    recovering = true
  }
  const retry = (unused = true) => {
    const interrupted = recovering || !!gl?.isContextLost()
    // Unsupported WebGL fails fast. An interrupted driver can need several
    // seconds to restart. Never replace a running App or read a save twice.
    if (attempt >= (interrupted ? 4 : 2)) {
      unavailable(
        interrupted || gl
          ? '图形设备暂时无法启动。请关闭其他占用图形资源的页面后重新加载，已有存档会保留。'
          : '当前浏览器没有可用的 WebGL 2。请打开硬件加速，或使用支持 WebGL 2 的浏览器再来。',
      )
      return
    }
    notice.textContent = '正在重新连接图形设备…'
    const timeout = window.setTimeout(() => {
      if (!canvas.isConnected || !boot.isConnected) return
      const next = canvas.cloneNode(false) as HTMLCanvasElement
      canvas.replaceWith(next)
      start(next, attempt + 1, interrupted)
    }, [650, 1300, 2400, 4200][attempt])
    if (unused && gl?.isContextLost()) {
      // Give the browser a chance to restore this exact canvas first. Do
      // not reuse a canvas with listeners from a half-created renderer.
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { once: true })
      canvas.addEventListener(
        'webglcontextrestored',
        () => {
          if (!canvas.isConnected || !boot.isConnected || gl?.isContextLost()) return
          window.clearTimeout(timeout)
          start(canvas, attempt + 1, true)
        },
        { once: true },
      )
    }
  }
  if (
    !gl ||
    gl.isContextLost() ||
    !gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT) ||
    !gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
  ) {
    retry()
    return
  }
  let stage: Stage | undefined
  try {
    stage = new Stage(canvas, touch ? 'medium' : 'high')
    const app = new App(stage)
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        if (!boot.isConnected) return
        notice.textContent = '画面连接中断，正在恢复第一帧…'
        window.setTimeout(() => {
          if (boot.isConnected && gl?.isContextLost())
            unavailable('仍在等待图形设备恢复。可以重新加载，已有存档会保留。')
        }, 3000)
      },
      { once: true },
    )
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) attachProbe(app)
  } catch (error) {
    if (!stage && gl.isContextLost()) {
      retry(false)
      return
    }
    unavailable('小岛未能载入。请检查硬件加速或重新加载，已有存档仍保留在浏览器中。')
    console.error(error)
  }
}

if (!document.documentElement.hasAttribute('data-missing')) {
  boot.setAttribute('data-starting', '')
  boot.querySelector('button')?.remove()
  notice.textContent = '正在展开航图…'
  // An accepted context can still stop before the very first animation frame.
  // Keep a manual way back without reloading a recovering game automatically.
  window.setTimeout(() => {
    if (boot.isConnected && !boot.querySelector('button'))
      unavailable('还在等待第一帧画面。可以继续等，也可以重新加载。')
  }, 12000)
  start(document.querySelector('canvas')!)
}
