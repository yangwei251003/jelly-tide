import { btn, round } from './parts'
import { titleLogo, rose } from './title'
import { icon } from './icons'
export function homeScreen(muted: boolean, canResume: boolean) {
  const big = (action: string, title: string, ic: string, css = '') =>
    btn(action, title + icon('next', 17), ic, `launch ${css}`)
  return `<section class="cover">
 <div class="cover-actions">
   ${round('mute', muted ? 'mute' : 'sound', muted ? '打开声音' : '静音')}
   ${round('help', 'help', '操作帮助')}
   ${round('settings', 'gear', '设置')}
 </div>
 <div class="masthead">${rose()}<span>JELLY TIDE</span><i></i><small>第三卷</small></div>
 <div class="start-wrap">
  <div class="wordmark">
    <h1>${titleLogo()}</h1>
    <div class="epigraph"><span></span>孤岛求生<span></span></div>
  </div>
  <div class="start-choices">
    ${canResume ? big('resume', '继续旅程', 'play', 'ochre') : ''}
    ${big('new:survival', '生存探险', 'compass', canResume ? '' : 'ochre')}
    ${big('new:creative', '自由创造', 'brush')}
    <div class="start-links">${btn('slots', '我的存档', 'folder', 'link')}<i></i>${btn('album', '图鉴', 'book', 'link')}</div>
  </div>
 </div>
 <div class="version">雾海航记 <i></i> 3.1.0</div>
 <div class="pet-hint">${icon('hand', 17)} 按住潮团，拖动后松开</div>
 </section>`
}
