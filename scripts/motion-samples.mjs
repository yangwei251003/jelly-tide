// Exercise the packaged game exclusively through trusted touch events.
// CDP adds transport cost. The frame counts describe this browser and host.
import assert from 'node:assert/strict'

export async function exerciseTouch(page, sample) {
  const button = (key) => page.locator(`[data-act="${key}"]:not([inert] *)`).first()
  const play = async (...keys) => {
    for (const key of keys) await button(key).tap()
  }
  const session = await page.context().newCDPSession(page)
  const send = (type, xy) =>
    session.send('Input.dispatchTouchEvent', {
      type: `touch${type}`,
      touchPoints: xy ? [{ id: 16, x: xy[0], y: xy[1], force: 0.7, radiusX: 4, radiusY: 4 }] : [],
    })
  const phase = async (scene, selector, position, target = 30) => {
    const el = page.locator(selector).first()
    await el.waitFor()
    const box = await el.boundingBox()
    assert(box)
    const coords = (t) => position(box.x + box.width / 2, box.y + box.height / 2, t)
    const count = await el.evaluateHandle((node) => {
      const state = { starts: 0, moves: 0, ends: 0, cancels: 0, untrusted: 0 }
      // The dive surface takes pointer capture on behalf of the stick.
      // Follow the exact pointer that started there, across target changes.
      const lifetime = new AbortController()
      let id
      for (const [type, key] of [
        ['pointerdown', 'starts'],
        ['pointermove', 'moves'],
        ['pointerup', 'ends'],
        ['pointercancel', 'cancels'],
      ]) {
        window.addEventListener(
          type,
          (e) => {
            if (type === 'pointerdown' && node.contains(e.target)) id = e.pointerId
            if (id !== e.pointerId) return
            state[key]++
            if (type === 'pointerup' || type === 'pointercancel') lifetime.abort()
            if (!e.isTrusted || e.pointerType !== 'touch') state.untrusted++
          },
          { capture: true, signal: lifetime.signal },
        )
      }
      return state
    })
    const first = coords(0)
    assert(await el.evaluate((node, [x, y]) => node.contains(document.elementFromPoint(x, y)), first))
    await send('Start', first)
    let done = false
    try {
      // Keep dragging during the whole measurement, including warm-up.
      const start = performance.now()
      const drag = async () => {
        while (!done) {
          await send('Move', coords((performance.now() - start) / 1000))
          await page.waitForTimeout(10)
        }
      }
      const [row] = await Promise.all([
        sample(scene, 6000).finally(() => {
          done = true
        }),
        drag(),
      ])
      await send('End')
      row.pointer = await count.jsonValue()
      assert.equal(row.pointer.starts, 1)
      assert.equal(row.pointer.ends, 1)
      assert.equal(row.pointer.cancels, 0)
      assert.equal(row.pointer.untrusted, 0)
      assert(row.pointer.moves > 15)
      assert(row.painted > 0)
      row.target = target
      row.metTarget = row.fps >= target
    } finally {
      done = true
      await count.dispose()
    }
  }
  await play('new:creative')
  await page.locator('[data-field=seed]').fill('842719')
  await play('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await play('land')
  await play('world', 'weather:3', 'time:3', 'back', 'tool:raise', 'foldBrush')
  await page.locator('.unfold').waitFor()
  assert(await button('undo').isDisabled())
  await phase('sculpt-storm', '#sea', (x, y, t) => [
    x - 68 * Math.cos(3.2 * t),
    y - 6 - 44 * Math.sin(5.2 * t),
  ])
  await page.waitForFunction(() => document.querySelector('[data-act=undo]')?.disabled === false)
  await play('undo')
  await page.waitForFunction(() => document.querySelector('[data-act=undo]')?.disabled === true)
  await play('redo')
  assert(await button('undo').isEnabled())
  await play('toggleWalk')
  await phase('joystick-storm', '[data-joy]', (x, y, t) => [
    x + 27 * Math.cos(2.6 * t),
    y + 27 * Math.sin(2.6 * t),
  ])
  await play('map', 'reef', 'submerge')
  await page.locator('.submerged').waitFor()
  const depth = () => page.locator('.depth-label').innerText()
  const entry = await depth()
  await phase('dive-swim', '.dive-stick', (x, y, t) => [
    x + 22 * Math.cos(1.8 * t),
    y + 17 + 13 * Math.sin(2.1 * t),
  ])
  assert.notEqual(await depth(), entry)
  await play('riseDive')
  await page.locator('.reef-plate').waitFor()
}
