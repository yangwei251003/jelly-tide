import { it, expect } from 'vitest'
import { chartTerrain } from '../../src/game/islands'
import { N, half, spacing } from '../../src/game/terrain'
import { charts } from '../../src/data/charts'
import { islandFrame, islandPitch as pitch, islandYaw as yaw } from '../../src/render/framing'

it('群岛镜头能框住海岸，竖屏、方形和横屏均保留边距', () => {
  const row = [390 / 844, 1, 844 / 390, 16 / 9]
  for (const c of charts) {
    const g = chartTerrain(842719, c.id)
    for (const ratio of row) {
      const f = islandFrame(g, ratio)
      let extent = 0
      for (let k = 0; k < N * N; k++) {
        const y = g.height[k]
        if (y < g.sea) continue
        const x = ((k % N) - half) * spacing - f.x,
          z = (Math.floor(k / N) - half) * spacing - f.z
        const u = x * Math.cos(yaw) - z * Math.sin(yaw)
        const v = (y - 0.81) * Math.cos(pitch) - Math.sin(pitch) * (x * Math.sin(yaw) + z * Math.cos(yaw))
        extent = Math.max(extent, Math.abs(u) / (f.span * ratio), Math.abs(v) / f.span)
      }
      expect(extent, c.name).toBeGreaterThan(0.22)
      expect(extent, c.name).toBeLessThan(0.43)
    }
  }
})
