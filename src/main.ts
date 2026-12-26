import './ui/screen.css'
import { App } from './app'
import { touchDevice } from './core/device'
import { Stage } from './render/scene'
import { attachProbe } from './probe'

const boot = document.getElementById('boot')!
const notice = boot.querySelector('p')!
function unavailable(message: string) {
  notice.textContent = message
  const button = document.createElement('button')
  button.textContent = '重新加载'
  button.className = 'btn milk'
  button.onclick = () => location.reload()
  boot.firstElementChild?.append(button)
}

// Some drivers grant a WebGL context but lose it before the renderer can read
// its limits. Only retry before the App has attached inputs and loaded saves.
function start(canvas: HTMLCanvasElement, attempt = 0) {
  canvas.tabIndex = -1
  const touch = touchDevice()
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: !touch,
    powerPreference: 'high-performance',
  })
  if (!gl && !attempt) {
    unavailable('当前浏览器没有可用的 WebGL 2。请打开硬件加速，或使用支持 WebGL 2 的浏览器再来。')
    return
  }
  const retry = () => {
    if (attempt >= 2) {
      unavailable('图形设备暂时无法启动。请关闭其他占用图形资源的页面后重新加载，已有存档会保留。')
      return
    }
    notice.textContent = '正在重新连接图形设备…'
    window.setTimeout(
      () => {
        const next = canvas.cloneNode(false) as HTMLCanvasElement
        canvas.replaceWith(next)
        start(next, attempt + 1)
      },
      (attempt + 1) * 650,
    )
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
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) attachProbe(app)
  } catch (error) {
    if (!stage && gl.isContextLost()) {
      retry()
      return
    }
    unavailable('小岛未能载入。请检查硬件加速或重新加载，已有存档仍保留在浏览器中。')
    console.error(error)
  }
}

start(document.querySelector('canvas')!)
