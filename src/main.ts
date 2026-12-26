import './ui/screen.css'
import { App } from './app'
import { Stage } from './render/scene'
import { attachProbe } from './probe'

const canvas = document.querySelector('canvas')!
canvas.tabIndex = -1
function unavailable(message: string) {
  const boot = document.getElementById('boot')!
  boot.querySelector('p')!.textContent = message
  const button = document.createElement('button')
  button.textContent = '重新加载'
  button.className = 'btn milk'
  button.onclick = () => location.reload()
  boot.firstElementChild?.append(button)
}
if (!canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })) {
  unavailable('当前浏览器没有可用的 WebGL 2。请打开硬件加速，或使用支持 WebGL 2 的浏览器再来。')
} else {
  try {
    const app = new App(new Stage(canvas, 'high'))
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) attachProbe(app)
  } catch (error) {
    unavailable('小岛未能载入。请检查硬件加速或重新加载；已有存档仍保留在浏览器中。')
    console.error(error)
  }
}
