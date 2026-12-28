// Deterministic rig probes, in metres. Sampling the actual Three.js hierarchy
// avoids relying on pixel alignment or on a separate copy of the gait solver.
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import * as T from 'three'
import { writeFile, mkdir } from 'node:fs/promises'
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
try {
  const get = (name) => server.ssrLoadModule(`/src/${name}.ts`)
  const { Ranger } = await get('render/ranger')
  const { manSkiff, strokePose } = await get('render/skiff')
  const { FixedClock } = await get('core/math')
  const scene = new T.Group(),
    mat = new T.MeshBasicMaterial()
  const check = [],
    probe = new T.Vector3()
  const points = new Map()
  const vertices = (mesh) => {
    const { geometry } = mesh
    if (points.has(geometry)) return points.get(geometry)
    const attr = geometry.getAttribute('position'),
      unique = new Map()
    for (let i = 0; i < attr.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(attr, i)
      unique.set(p.toArray().join(','), p)
    }
    const result = [...unique.values()]
    points.set(geometry, result)
    return result
  }
  const cases = [
    ['walk', 3.56, 0],
    ['run', 5.54, 0],
    ['wade', 2.41, 0.49],
    ['swim', 2.42, 2],
    ['afloat', 0, 2],
    ...[2.5, 0].flatMap((v) =>
      Array.from({ length: 9 }, (_, i) => [`${v ? 'swim' : 'tread'}-${i}`, v, 0.54 + 0.083 * i]),
    ),
    ['sprint', 3.48, 2],
    ['shoal', 2.41, ({ z, x }) => 0.973 + 0.864 * Math.cos(z * 0.493) + 0.03 * x],
    ['incline', 3.56, ({ z, x }) => -1.5 + 0.47 * Math.sin(z * 0.75) + x * 0.09],
  ]
  const round = (v) => Math.round(v * 1e6) / 1e6
  for (const hz of [30, 60, 90, 120])
    for (const [name, v, depth] of cases) {
      const root = new T.Group(),
        pivot = new T.Group()
      root.add(pivot)
      const r = new Ranger(pivot, mat)
      root.scale.setScalar(1.056)
      const dt = 1 / hz,
        floor = (p) => (typeof depth === 'number' ? -depth : -depth(p))
      let pos = 0,
        prev = 0,
        minGap = 99,
        finGap = 99,
        finFrames = 0,
        slip = 0,
        bootMesh = 99,
        finMesh = 99,
        support = 0,
        clearance = 99,
        peakLift = 0,
        maxStep = 0
      const ticks = new FixedClock(),
        cycle = new FixedClock(),
        last = []
      for (let j = 0; j < hz * 12; j++) {
        const time = j / hz
        const alpha = ticks.update(dt, true, () => {
          prev = pos
          pos += v / 60
        })
        root.position.z = prev + (pos - prev) * alpha
        r.drive(root.position.z, -floor(root.position), v > 4, time)
        r.follow(root, pivot, 0, dt, true, floor)
        cycle.update(dt, true, () => r.step(v))
        r.pose(time)
        const lift = r.settle(root, floor, dt)
        // Fin extension changes after the probes have run. Sample world matrices
        // at the same stage as the renderer, after committing the final scale.
        root.updateMatrixWorld()
        peakLift = Math.max(lift, peakLift)
        const gap = (mesh, x, y, z) => {
          probe.set(x, y, z).applyMatrix4(mesh.matrixWorld)
          const d = probe.y - floor(probe)
          assert(Number.isFinite(d))
          return d
        }
        for (const [i, { ankle }] of r.legs.entries()) {
          const fin = r.fins[i]
          for (const side of [-1, 1]) {
            minGap = Math.min(
              minGap,
              gap(ankle, side * 0.077, -0.131, -0.091),
              gap(ankle, side * 0.077, -0.131, 0.202),
            )
            if (fin.visible)
              finGap = Math.min(finGap, gap(fin, 0.156 * side, -0.082, 0.551), gap(fin, 0, -0.137, 0.32))
          }
          for (const p of vertices(ankle)) bootMesh = Math.min(bootMesh, gap(ankle, p.x, p.y, p.z))
          if (fin.visible) {
            finFrames++
            for (const p of vertices(fin)) finMesh = Math.min(finMesh, gap(fin, p.x, p.y, p.z))
          }
          const contact = (r.phase + i * 0.5) % 1 < 0.52 - (0.52 - 0.302) * r.run
          const z = ankle.getWorldPosition(probe).z,
            y = probe.y
          if (j > 2 * hz && contact && last[i].contact && depth === 0) {
            slip = Math.max(slip, Math.abs(z - last[i].z))
            support++
          }
          if (j > 2 * hz) maxStep = Math.max(maxStep, Math.abs(y - last[i].y))
          last[i] = { z, y, contact }
        }
        if (j > 2 * hz && depth === 2) {
          r.torso.localToWorld(probe.set(0, 1.686, 0.17))
          clearance = Math.min(clearance, probe.y)
        }
      }
      check.push({
        hz,
        name,
        frames: hz * 12,
        bootMesh: round(bootMesh),
        finMesh: finFrames ? round(finMesh) : null,
        soles: round(minGap),
        fin: finFrames ? round(finGap) : null,
        finFrames,
        slip: round(slip),
        support,
        lift: round(peakLift),
        maxStep: round(maxStep),
        eyes: clearance === 99 ? null : round(clearance),
      })
    }
  const { captain, arms } = manSkiff(scene, mat)
  let hand = 0,
    sole = 99,
    deep = 99,
    high = -99
  const count = 900
  for (let i = 0; i < count; i++) {
    const t = i / 120
    scene.rotation.set(0.04 * Math.sin(t * 7), 2.58, 0.12 * Math.cos(t * 4), 'YXZ')
    scene.position.set(t * 0.31, 0, 39.42)
    strokePose(captain, arms, t)
    for (const [j, m] of arms.entries()) {
      const limb = captain.legs[j]
      const grip = m.localToWorld(new T.Vector3(-0.602, 0, 0))
      hand = Math.max(hand, limb.hand.getWorldPosition(probe).distanceTo(grip))
      const blade = m.localToWorld(probe.set(1.61, 0, 0)).y
      high = Math.max(high, blade)
      deep = Math.min(deep, blade)
      sole = Math.min(sole, scene.worldToLocal(limb.ankle.localToWorld(probe.set(0, -0.131, 0))).y)
    }
  }
  const row = { count, hand, sole: round(sole), deep: round(deep), high: round(high) }
  const result = {
    count: check.reduce((a, b) => a + b.frames, 0),
    bootMesh: Math.min(...check.map((f) => f.bootMesh)),
    finMesh: Math.min(...check.map((f) => f.finMesh ?? 99)),
    foot: Math.min(...check.map((f) => f.soles)),
    tip: Math.min(...check.map((f) => f.fin ?? 99)),
    slip: Math.max(...check.map((f) => f.slip)),
    eyes: Math.min(...check.map((f) => f.eyes ?? 99)),
    lift: Math.max(...check.map((f) => f.lift)),
    row,
  }
  console.log(result)
  await mkdir('.local', { recursive: true })
  await writeFile('.local/motion.json', JSON.stringify({ result, check }, null, 2))
  for (const frame of check) {
    const label = `${frame.name} at ${frame.hz} Hz`
    assert(frame.bootMesh >= 0 && frame.soles >= 0, `shoe clips floor: ${label}`)
    assert(frame.finMesh === null || (frame.finMesh > 0 && frame.fin >= 0.015), `fin clips floor: ${label}`)
    if (frame.name === 'run' || frame.name === 'walk') {
      assert(frame.support > frame.frames * 0.25, `too few planted steps: ${label}`)
      assert(frame.slip <= 0.0005, `foot slide: ${label}`)
    }
    if (frame.eyes !== null) {
      assert(frame.finFrames > frame.frames, `fins missing in deep water: ${label}`)
      assert(frame.eyes > 0.02, `immersed for too long: ${label}`)
    }
    assert(frame.lift < 0.34 && frame.maxStep < 0.28, `discontinuity: ${label}`)
  }
  assert(hand < 0.0001 && sole > 0 && deep < -0.2 && high > 0.2, 'rowing contact or recovery')
} finally {
  await server.close()
}
