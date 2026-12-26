import * as T from 'three'
import type { Quality } from './scene'

const vertexShader = `
varying vec2 tex;
void main(){
 tex=uv;
 gl_Position=vec4(position.xy,0.,1.);
}
`

// The opaque refraction pass is linear and already contains the island's brightest
// highlights. Extract those pixels, then apply a separable, quarter-scale blur.
export class Bloom {
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private scene = new T.Scene()
  private a = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private b = this.a.clone()
  private texel = new T.Vector2()
  private pass = new T.ShaderMaterial({
    vertexShader,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      map: { value: null as T.Texture | null },
      delta: { value: new T.Vector2() },
      extract: { value: 0 },
    },
    fragmentShader: `
  varying vec2 tex;
  uniform sampler2D map;
  uniform vec2 delta;
  uniform float extract;
  vec3 fetchLight(vec2 uv){
    vec3 col=texture2D(map,uv).rgb;
    float peak=dot(col,vec3(.275,.589,.136));
    return col*mix(1.,smoothstep(.83,.997,peak),extract);
  }
  void main(){
    vec3 col=.227027*fetchLight(tex);
    col+=.316216*(fetchLight(tex+delta*1.384615)+fetchLight(tex-delta*1.384615));
    col+=.070270*(fetchLight(tex+delta*3.230769)+fetchLight(tex-delta*3.230769));
    gl_FragColor=vec4(col,1.);
  }`,
  })
  private blend = new T.ShaderMaterial({
    vertexShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { light: { value: this.b.texture }, strength: { value: 0.079 } },
    fragmentShader: `
    uniform sampler2D light;
    uniform float strength;
    varying vec2 tex;
    void main(){gl_FragColor=vec4(texture2D(light,tex).rgb,strength);}
   `,
  })
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.pass)
  enabled = true
  constructor() {
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }
  resize(width: number, height: number, q: Quality) {
    this.enabled = q !== 'low'
    const scale = q === 'high' ? 0.256 : 0.172
    const w = Math.max(1, Math.round(width * scale)),
      h = Math.max(1, Math.round(height * scale))
    this.a.setSize(w, h)
    this.b.setSize(w, h)
    this.texel.set(1 / w, 1 / h)
    this.blend.uniforms.strength.value = q === 'high' ? 0.077 : 0.054
  }
  filter(r: T.WebGLRenderer, source: T.Texture) {
    if (!this.enabled) return
    const u = this.pass.uniforms
    this.quad.material = this.pass
    u.map.value = source
    u.delta.value.set(this.texel.x * 1.4, 0)
    u.extract.value = 1
    r.setRenderTarget(this.a)
    r.render(this.scene, this.camera)
    u.map.value = this.a.texture
    u.delta.value.set(0, this.texel.y * 1.4)
    u.extract.value = 0
    r.setRenderTarget(this.b)
    r.render(this.scene, this.camera)
  }
  composite(r: T.WebGLRenderer) {
    if (!this.enabled) return
    const clear = r.autoClear
    this.quad.material = this.blend
    r.autoClear = false
    r.render(this.scene, this.camera)
    r.autoClear = clear
  }
}

function halo() {
  const n = 96,
    rgba = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const dx = ((i % n) + 0.5) / n - 0.5,
      dy = (Math.floor(i / n) + 0.5) / n - 0.5
    const r = Math.min(1, Math.hypot(dx, dy) * 2)
    const v = (1 - r * r) ** 4 * (0.34 + 0.66 * Math.exp(-11 * r * r))
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255
    rgba[i * 4 + 3] = Math.round(v * 255)
  }
  const map = new T.DataTexture(rgba, n, n)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
const soft = halo()
export class Halos {
  private index = 0
  private pool: T.Sprite[] = []
  constructor(private group: T.Group) {}
  begin() {
    for (const s of this.pool) s.visible = false
    this.index = 0
  }
  add(x: number, y: number, z: number, diameter: number, colour: string, power: number) {
    if (power < 0.007) return
    let s = this.pool[this.index]
    if (!s) {
      s = new T.Sprite(
        new T.SpriteMaterial({
          map: soft,
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          depthTest: true,
          toneMapped: false,
        }),
      )
      s.layers.set(1)
      this.pool.push(s)
      this.group.add(s)
    }
    this.index++
    s.visible = true
    s.position.set(x, y, z)
    s.scale.set(diameter, diameter, 1)
    s.material.color.set(colour)
    s.material.opacity = power
  }
}
