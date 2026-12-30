import { expect, it } from 'vitest'
import * as T from 'three'
import { point } from '../../src/core/math'
import { Editor } from '../../src/game/editor'
import { makeWorld, type World } from '../../src/game/state'
import { Stage } from '../../src/render/scene'
import { WorldView } from '../../src/render/world'

// Use actual prop geometry, model transforms, buffer packing and culling. WebGL
// and the decorative scene outside the tested model batches are unnecessary.
function fixture(w: World) {
  const camera = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 90)
  const stage = Object.assign(Object.create(Stage.prototype), {
    camera,
    frustum: new T.Frustum(),
    projectionView: new T.Matrix4(),
    culledView: new T.Matrix4(),
    boundsChanged: true,
    bounds: new T.Sphere(),
    pose: new T.Matrix4(),
    swap: new T.Matrix4(),
    models: new T.Group(),
    lagoon: { clear() {} },
    batches: new Map(),
    overrides: new Map(),
    fires: [],
    bodies: new Map(),
    plantMat: new T.MeshBasicMaterial(),
    sceneryMat: new T.MeshBasicMaterial(),
    contact: new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial(), 32),
    ground: { update() {} },
  }) as Stage
  const view = Object.assign(Object.create(WorldView.prototype), {
    stage,
    game: { w },
    active: new Set(),
  }) as WorldView
  view.sync()
  return view
}

function state(view: WorldView) {
  const s = view.stage
  return [...s.overrides].map(([id, { mesh, index, disc, flame }]) => {
    const matrix = new T.Matrix4()
    mesh.getMatrixAt(index, matrix)
    const shadow = new T.Matrix4()
    if (disc >= 0) s.contact.getMatrixAt(disc, shadow)
    return {
      id,
      pos: matrix.toArray(),
      shadow: disc < 0 ? null : shadow.toArray(),
      flame: flame?.toArray(),
    }
  })
}

it('连续塑形只间隔更新太阳投影，按下、释放和静止帧立即刷新', () => {
  for (const quality of ['low', 'medium', 'high'] as const) {
    const stage = Object.assign(Object.create(Stage.prototype), {
      quality,
      time: 0,
      shadowTime: 0,
      sculpting: false,
      shadowDirty: false,
    }) as Stage
    const frame = (time: number, moving: boolean, down: boolean) => {
      stage.time = time
      stage.terrainShadow(moving, down)
      const changed = stage.shadowDirty
      stage.shadowDirty = false
      return changed
    }
    expect(frame(0, true, true)).toBe(true)
    let count = 0
    for (let i = 1; i <= 120; i++) if (frame(i / 120, true, true)) count++
    expect(count).toBe(quality === 'high' ? 30 : 12)
    expect(frame(1.001, true, false)).toBe(true)
    expect(frame(1.003, true, false)).toBe(false)
    stage.shadowDirty = true
    expect(frame(1.004, true, false)).toBe(true)
    expect(frame(1.005, false, false)).toBe(true)
    expect(frame(1.007, true, true)).toBe(true)
  }
})

it('笔刷下的桥面、浮舟、火焰和接触阴影在视野重排后仍与全量重建一致', () => {
  const w = makeWorld('creative', 842719)
  w.ground.height.fill(1.42)
  w.objects = [
    ['pine', 14, 0],
    ['pine', 1, 1],
    ['pine', -14, -1],
    ['pine', 2, 0],
    ['fire', -10, 0],
    ['fire', 0, 2.4],
    ['bridge', 0, 0],
    ['boat', 2, 1],
    ['rock', 0.3, 2],
  ].map(([kind, x, z], i) => ({
    id: `prop${i}`,
    kind: String(kind),
    x: Number(x),
    z: Number(z),
    level: 1,
    scale: 1 + i / 100,
    angle: i === 6 ? 0 : 0.16,
    stock: 1,
    next: 0,
  }))
  const view = fixture(w),
    reference = fixture(w)
  const { stage } = view,
    e = new Editor(w)
  const start = state(view)
  let frames = 0
  function compare(x = 0) {
    const { camera } = stage
    camera.position.set(x, 21, 0.05)
    camera.lookAt(x, 0, 0)
    camera.updateMatrixWorld()
    // Exercise only the packing and support phases, without a WebGL renderer.
    Reflect.get(stage, 'visibleInstances').call(stage)
    Reflect.get(view, 'resettle').call(view, w)
    reference.sync()
    expect(state(view)).toEqual(state(reference))
    frames++
  }
  compare()
  expect(stage.overrides.get('prop1')?.index).toBe(0)
  const visible = () => Array.from(stage.batches.values(), ({ mesh }) => mesh.count)
  const initial = visible()
  // The cached frame is safe until the next repack, even if the camera has not moved.
  Reflect.get(stage, 'visibleInstances').call(stage)
  expect(visible()).toEqual(initial)
  view.sync()
  expect(Reflect.get(stage, 'boundsChanged')).toBe(true)
  Reflect.get(stage, 'visibleInstances').call(stage)
  expect(visible()).toEqual(initial)
  e.setTool('raise')
  e.begin(point(0.15, 2.55), 0.85)
  for (let k = 0; k < 12; k++) {
    e.advance(0.046)
    compare(k % 3 === 1 ? 14 : k % 3 === 2 ? -10 : 0)
  }
  const bent = state(view)
  expect(bent[5].flame).not.toEqual(start[5].flame)
  expect(bent[5].shadow).not.toEqual(start[5].shadow)
  expect(bent[6].pos[9]).not.toEqual(start[6].pos[9])
  e.drag(point(-14, -1))
  e.end()
  for (let k = 0; k < 24; k++) {
    e.advance(0.1)
    compare(k % 2 ? 0 : -13)
  }
  expect(e.bed.moving).toBe(false)
  e.sea(2.6)
  e.end()
  compare()
  expect(state(view)[7].pos[13]).toBeCloseTo(2.627)
  expect(frames).toBe(38)
})
