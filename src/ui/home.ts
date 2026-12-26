import { btn, round } from './parts'
import { titleLogo, bubbles } from './title'
import { icon } from './icons'
export function homeScreen(muted: boolean, canResume: boolean) {
  const big = (action: string, title: string, ic: string, css: string) =>
    btn(action, title + icon('next', 18), ic, `start ${css}`)
  return `<section class="cover">
  ${bubbles()}
  <div class="cover-actions">
   ${round('mute', muted ? 'mute' : 'sound', muted ? '打开声音' : '静音')}
   ${round('help', 'help', '操作帮助')}
   ${round('settings', 'gear', '设置')}
  </div>
  <div class="start-wrap">
    <h1>${titleLogo()}</h1>
    <div class="start-choices">
      ${canResume ? big('resume', '继续旅程', 'play', 'coral') : big('new:survival', '生存探险', 'compass', 'coral')}
      ${canResume ? big('new:survival', '生存探险', 'compass', 'mint') : ''}
      ${big('new:creative', '自由创造', 'brush', canResume ? 'milk' : 'mint')}
      <div class="start-links">${btn('slots', '我的存档', 'folder', 'link')}<i></i>${btn('album', '图鉴', 'book', 'link')}</div>
    </div>
  </div>
  <div class="version">JELLY TIDE <b>·</b> 1.0</div>
  <div class="pet-hint">${icon('hand', 17)} 拖一拖小果冻</div>
 </section>`
}
