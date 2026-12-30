import type { App } from './app'
import type { Point } from './core/math'
import { threat } from './game/actions'

// Local acceptance readers. No setters, transport, save editing or skipped game time.
export function attachProbe(app: App) {
  const s = app.stage
  const qa = {
    world: () => structuredClone(app.game?.w),
    state: () => {
      const g = app.game,
        e = app.editor
      return {
        screen: app.overlays.screen ?? '',
        playing: app.playing,
        slot: app.slot,
        clock: g?.w.clock,
        lesson: g?.w.lesson,
        mode: g?.w.mode,
        fraction: g?.w.fraction,
        player: g && structuredClone(g.w.player),
        path: g?.path.length,
        threat: g && threat(g.w),
        alarm: !!g?.alarm,
        destination: g?.destination,
        photo: app.photo,
        tool: e?.tool,
        undo: e?.history.undo.length,
        redo: e?.history.redo.length,
        selected: e?.selected,
        yaw: s.yaw,
        pitch: s.pitch,
        zoom: s.zoom,
        audio: app.sound.running,
        score: app.sound.score,
        quality: s.quality,
        preview: app.view.preview ? structuredClone(app.view.preview) : null,
      }
    },
    dive: () => {
      const d = app.plunge?.d
      return d
        ? {
            id: d.id,
            x: d.x,
            depth: d.depth,
            air: d.air,
            age: d.age,
            sites: structuredClone(d.sites),
            buoy: d.buoy,
            charted: d.charted,
            success: [...d.recovered],
            heading: d.heading,
            at: d.actionAt,
            safe: d.safe,
            comingUp: d.comingUp,
          }
        : null
    },
    terrainDelta: () => {
      const { positions, g, lastWave } = s.ground,
        bed = app.editor?.bed
      let offset = 0
      for (let i = 0; i < g.height.length; i++) {
        const target = Math.fround(g.height[i] + (bed?.y[i] ?? 0))
        offset = Math.max(offset, Math.abs(positions[i * 3 + 1] - target))
      }
      return { live: !!bed?.moving, offset, lastWave, wave: bed?.revision }
    },
    expedition: () => ({
      crossing: app.crossing,
      lens: app.view.islet.mode,
      rowing: !!app.view.skiff?.active,
      magnify: app.view.islet.progress,
      cube: app.stage.colours.shared.jewel.value.y,
      fish: app.stage.lagoon.fish.count,
      chart: app.game?.w.atlas.current,
      bed: app.editor?.bed.moving ?? false,
      stroke: app.editor?.painting ?? false,
      pressing: app.stage.pressed?.type,
      displacement: app.editor ? Array.from(app.editor.bed.y) : null,
      spray: app.view.fx.sparks.count,
      rings: app.view.fx.rings.count,
      drops: app.view.fx.drops.count,
      tension: app.stage.colours.shared.unease.value,
      night: app.stage.colours.shared.darkness.value,
      wet: app.stage.colours.shared.roughSea.value,
    }),
    swimmer: () => {
      const rig = s.bodies.get('player')?.ranger
      if (!rig) return []
      const spot = (part: typeof rig.torso, h: number) => {
        const at = part.position.clone().set(0, h, 0).applyMatrix4(part.matrixWorld)
        return s.project(at, 0, at.y)
      }
      return [spot(rig.torso, 1.67), spot(rig.torso, 1.19), ...rig.legs.map((b) => spot(b.ankle, 0))]
    },
    project: (p: Point, h = 0) => s.project(p, h),
    pick: (x: number, y: number) => s.pick(x, y)?.id,
    point: (x: number, y: number) => s.world(x, y),
    id: (id: string, h = 0.51) => {
      const b = s.bodies.get(id)?.root.position ?? app.game?.w.objects.find((o) => o.id === id)
      if (!b) return null
      return s.project(b, h)
    },
    deformation: (id: string) => {
      const b = s.bodies.get(id)
      return b ? { dent: b.dent.value, pull: b.pull.map((v) => v.value), squish: b.squish.value } : null
    },
    perf: () => ({
      calls: s.renderer.info.render.calls,
      triangles: s.renderer.info.render.triangles,
      geometries: s.renderer.info.memory.geometries,
      textures: s.renderer.info.memory.textures,
    }),
  }
  Object.defineProperty(window, 'tide', { value: qa, configurable: true })
  return qa
}
declare global {
  interface Window {
    tide: ReturnType<typeof attachProbe>
  }
}
