import * as T from 'three'
import { clamp, lerp, tau } from '../core/math'
import type { World } from '../game/state'
import { findBy } from '../game/state'
import { groundY } from '../game/terrain'
import { asset } from './props'
import type { Stage } from './scene'
import type { Effects } from './effects'

function ray() {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { clock: { value: 0 }, power: { value: 1 }, tone: { value: new T.Color('#fff2ac') } },
    vertexShader: `varying vec2 tex;
    varying float face;
    void main(){
      tex=uv;
      face=dot(normalize(normalMatrix*normal),vec3(0.,0.,1.));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 tex;
    varying float face;
    uniform float clock,power;
    uniform vec3 tone;
    void main(){
      float softness=pow(max(face,0.),3.);
      float light=0.73+0.24*sin(tex.y*28.-clock*4.6+tex.x*12.);
      float fade=smoothstep(.0,.12,tex.y)*(1.-smoothstep(.48,1.,tex.y));
      gl_FragColor=vec4(mix(tone,vec3(1.),softness*softness),power*softness*light*fade);
    }`,
  })
  const geo = new T.CylinderGeometry(0.881, 0.087, 1, 36, 1, true)
  geo.translate(0, 0.5, 0)
  const mesh = new T.Mesh(geo, m)
  mesh.layers.set(1)
  mesh.renderOrder = 3
  return mesh
}

const up = new T.Vector3(0, 1, 0)
const way = new T.Vector3()
export class Finale {
  group = new T.Group()
  private beam = ray()
  private answer = ray()
  private ship: T.Mesh
  constructor(private stage: Stage) {
    this.ship = new T.Mesh(asset('boat', 3), stage.staticMat)
    this.group.add(this.beam, this.answer, this.ship)
    this.group.visible = false
    stage.scene.add(this.group)
    stage.dynamic.add(this.group)
  }
  hide() {
    this.group.visible = false
  }
  signal(w: World, fx: Effects, t: number) {
    const source = findBy(w, 'tower')
    if (!source) return
    const s = this.stage,
      origin = this.beam.position
    const h = groundY(w.ground, source.x, source.z)
    origin.set(source.x, h + 4.17 * source.scale, source.z)
    const fade = clamp(t * 0.91),
      phase = s.reduced ? 0 : s.time
    const echo = clamp((t - 1.18) * 1.28)
    const pulse = (0.52 + 0.48 * Math.cos(((t - 1.54) * tau) / 0.82)) ** 2
    this.group.visible = true
    this.beam.scale.set(1.48, lerp(1.7, 11.5, fade), 1.48)
    this.beam.material.uniforms.power.value = fade * 0.82
    this.beam.material.uniforms.clock.value = phase
    this.ship.position.set(
      5.65 + Math.max(0, 4 - t) * 0.57,
      0.14 + 0.076 * Math.sin(phase * 1.87),
      -27.94 + 0.24 * Math.cos(phase * 0.71),
    )
    this.ship.scale.setScalar(0.706)
    this.ship.rotation.set(0.037 * Math.sin(phase * 2.36), -0.853, 0.042 * Math.sin(phase * 2.165))
    this.answer.position.set(source.x, h + 3.09 * source.scale, source.z)
    way.copy(this.ship.position).sub(this.answer.position)
    way.y += 1.27
    this.answer.scale.set(0.83, way.length(), 0.83)
    this.answer.quaternion.setFromUnitVectors(up, way.normalize())
    this.answer.material.uniforms.clock.value = phase
    this.answer.material.uniforms.power.value = echo * (0.19 + pulse * 0.45)
    fx.glow.add(origin.x, origin.y + 0.36, origin.z, 4.9, '#fff296', fade * 0.849)
    fx.glow.add(
      this.ship.position.x,
      this.ship.position.y + 1.56,
      this.ship.position.z,
      2.2,
      '#fffaad',
      echo * (0.17 + 0.81 * pulse),
    )
    const spread = s.reduced ? 8 : 26
    for (let i = 0; i < spread; i++) {
      const v = (i / spread + phase * 0.24) % 1,
        a = i * 2.36 + v * 3.17,
        r = 0.289 + v * 1.28
      fx.bead(
        origin.x + Math.cos(a) * r,
        origin.y + v * 5.87,
        origin.z + Math.sin(a) * r,
        0.042 + (i % 3) * 0.015,
        i % 4 ? '#ffeda1' : '#fffde7',
        1.69,
      )
    }
    for (let i = 0; i < 3; i++) {
      const f = (i / 3 + phase * 0.286) % 1
      fx.mark(source, 0.42 + f * 3.24, '#fff7a0', (1 - f) * 0.48, 'ring', 0, 1, this.answer.position.y)
    }
  }
  boat(fx: Effects, t: number) {
    const k = clamp(t / 4)
    for (let i = 0; i < 9; i++) {
      const pos = Math.max(0, k - i * 0.031),
        wave = (i / 9 + t * 0.36) % 1
      fx.mark(
        { x: -2.264 - 4.16 * pos + i * 0.127, z: 17.62 + 6.46 * pos - i * 0.163 },
        0.457 + 0.099 * i + wave * 0.178,
        '#eeffff',
        (0.44 - i * 0.043) * (1 - 0.55 * wave),
        'ring',
        0,
        1,
        0.044,
      )
    }
  }
}
