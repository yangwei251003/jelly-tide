import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { clamp, lerp, smooth, step, Spring } from '../core/math'
import type { Stage } from './scene'
import { islandFrame, islandPitch, islandYaw } from './framing'

// The sea, seabed and all structures are the active scene. In the island
// view the sea stops at the meniscus, with a thick, curved body below it.
const glassVertex = `
varying vec3 P,N;
void main(){
  N=normal;
  P=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`
const glassFragment = `
varying vec3 P,N;
uniform float uTime;
uniform vec3 eye,skyTint;
uniform vec2 screen;
uniform sampler2D glass;
uniform vec4 jewel;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.124,.167,.173));
 q+=dot(q,q.yzx+31.472);
 return fract(q.x*(q.y+q.z));
}
float specks(vec2 p,float scale){
 vec2 g=p*scale;
 vec2 at=floor(g);
 float a=hash(at);
 vec2 q=fract(g)-.18-hash(at.yx)*.46;
 float r=.011+.107*pow(a,4.);
 float s=length(q);
 float dot1=1.-smoothstep(r*.14,r*.56,length(q+vec2(r*.32,-r*.44)));
 float hair=1.-smoothstep(.008,.023,abs(s-r));
 return (dot1+.59*hair)*smoothstep(.62,.995,a);
}
void main(){
 vec3 n=normalize(N);
 if(n.y>.9996)discard;
 float h=P.y+26.;
 float d=1.-h/52.;
 vec2 uv=gl_FragCoord.xy/screen;
 float ndv=clamp(dot(n,eye),0.,1.);
 float trim=pow(1.-ndv,2.3);
 float front=abs(n.z);
 float side=mix(P.z,P.x,front);
 float time=jewel.z;
 float wave=sin(side*.56+h*.17+time*.62)*cos(h*.61-side*.14-time*.31);
 vec2 shift=(mat3(viewMatrix)*n).xy*.026;
 vec3 glimmer=texture2D(glass,clamp(uv-shift+.003*wave,.001,.999)).rgb;
 float seam=1.-smoothstep(.015,.077,abs(.094-d+.01*wave));
 float foot=smoothstep(.81,1.,d);
 float upper=1.-smoothstep(.031,.284,d);
 float tilt=smoothstep(.36,.93,front);
 vec3 body=mix(vec3(.001,.047,.067),vec3(.032,.279,.269),tilt*.41+upper*.31+foot*.59);
 float cloud=sin(.58*side+.25*h-wave)*.5+.5;
 float scatter=.14+.36*upper+.076*wave;
 vec3 gel=mix(body,glimmer*vec3(.27,.84,.78),scatter);
 gel+=vec3(.05,.23,.184)*(.087+.203*cloud+.13*wave)*(.57+.43*tilt);
 float arc=abs(n.x*n.z)*2.;
 gel+=vec3(.07,.36,.25)*(trim*.71+arc*.44+foot*.31);
 float rim=1.-smoothstep(.0,.093,d);
 vec3 R=reflect(-eye,n);
 float strip=pow(clamp(dot(R,normalize(vec3(.38,.66,-.64))),0.,1.),21.);
 float beam=pow(clamp(dot(R,normalize(vec3(-.81,.45,.3))),0.,1.),25.);
 float sparkle=pow(clamp(dot(R,normalize(vec3(.58,.807,-.025))),0.,1.),208.);
 float threads=pow(trim,2.)*.38+pow(arc,4.)*.094;
 float streak=side-19.+.038*h+.72*wave+.55*sin(h*.21);
 float stripe=pow(max(0.,1.-abs(streak)*.168),3.2)*.076*upper;
 stripe+=smoothstep(.72,.985,cloud)*.082*(.22+upper);
 vec2 grain=vec2(side,h-time*.37);
 float bubbles=specks(grain,.151)+.49*specks(grain+vec2(14.,-time*.28),.36);
 float insides=(1.-smoothstep(.92,1.,d))*smoothstep(.0,.074,d);
 gel+=vec3(.64,1.,.89)*(bubbles*insides*.97+threads+stripe+.063*seam);
 gel+=vec3(.66,.97,1.)*(.235*rim+.124*foot+strip*.46+beam*.37+sparkle*1.31);
 gel+=vec3(.96,1.,.88)*(.13*pow(rim,5.)+.41*pow(foot,14.));
 gel*=mix(vec3(.79,.92,1.),skyTint,.35);
 gl_FragColor=vec4(gel,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`
const wash = `
varying vec2 xy;
uniform vec4 jewel;
void main(){
 vec2 c=xy-vec2(.46,.572);
 float a=1.-smoothstep(.04,.79,length(c*.96));
 vec3 back=mix(vec3(.003,.013,.017),vec3(.052,.151,.145),a);
 float sky=1.-smoothstep(.016,.53,length(xy-vec2(.62,.74)));
 back+=vec3(.044,.066,.051)*sky;
 float foot=length((xy-vec2(.504,.178))*vec2(1.6,9.6));
 back*=1.-.72*exp(-foot*foot*5.);
 float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
 back*=.96+.08*grain;
 gl_FragColor=vec4(back,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`

type Look = 'intro' | 'high' | 'cube'
export class Islet {
  private case?: T.Mesh
  private sky?: T.Mesh
  private elapsed = 0
  private rest = 0
  private bounce = new Spring(124, 10.8)
  private normal = { yaw: 0, pitch: 0, zoom: 0, fly: 0, focus: new T.Vector3() }
  private factor = 1
  private width = 0
  private height = 0
  private baseZoom = 0
  private focus = new T.Vector3()
  mode?: Look
  progress = 0
  constructor(private s: Stage) {}
  private make() {
    if (this.case) return
    const s = this.s,
      uniforms = s.colours.shared
    this.case = new T.Mesh(
      new RoundedBoxGeometry(64, 52, 64, 7, 3.14),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: glassVertex,
        fragmentShader: glassFragment,
      }),
    )
    this.case.renderOrder = 1
    this.case.layers.set(1)
    this.case.frustumCulled = false
    this.sky = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        depthWrite: false,
        depthTest: false,
        vertexShader: `varying vec2 xy;void main(){xy=uv;gl_Position=vec4(position.xy,1.,1.);}`,
        fragmentShader: wash,
      }),
    )
    this.sky.renderOrder = -500
    this.sky.frustumCulled = false
    for (const el of [this.case, this.sky]) {
      s.dynamic.add(el)
      s.scene.add(el)
    }
  }
  private layout() {
    const s = this.s
    this.width = s.width
    this.height = s.height
    const a = s.width / s.height
    if (this.mode === 'high') {
      const v = islandFrame(s.ground.g, a)
      this.focus.set(v.x, 0.81, v.z)
      this.baseZoom = v.span * (a > 1.12 ? 1.29 : 1.061)
    } else {
      this.focus.set(0, s.ground.g.sea - 22.6, 0)
      this.baseZoom = Math.max(a > 1.23 && s.height < 510 ? 118 : 146, 102 / a)
    }
  }
  enter(mode: Look) {
    const s = this.s
    if (!this.mode)
      this.normal = { yaw: s.yaw, pitch: s.pitch, zoom: s.zoom, fly: s.fly, focus: s.focus.clone() }
    this.mode = mode
    this.make()
    this.elapsed = this.rest = this.progress = 0
    this.factor = 1
    this.bounce = new Spring(124, 10.8)
    if (!s.reduced && mode !== 'high') this.bounce.hit(mode === 'intro' ? -1.86 : -1.19)
    this.case!.visible = this.sky!.visible = mode !== 'high'
    this.layout()
    s.yaw = mode === 'high' ? islandYaw : 0.685
    s.pitch = mode === 'high' ? islandPitch : 0.606
    s.fly = 0
    this.draw(0)
  }
  leave() {
    if (!this.mode) return
    const s = this.s,
      n = this.normal
    this.mode = undefined
    this.case!.visible = this.sky!.visible = false
    s.colours.shared.jewel.value.set(0, 0, 0, 0)
    s.yaw = n.yaw
    s.pitch = n.pitch
    s.zoom = n.zoom
    s.fly = n.fly
    s.focus.copy(n.focus)
    s.positionCamera()
  }
  press(down: boolean) {
    if (this.mode !== 'cube' || this.s.reduced) return
    this.bounce.target = down ? -0.139 : 0
    this.bounce.hit(down ? -0.62 : 1.96)
  }
  zoom(factor: number) {
    this.factor = clamp(this.factor * factor, this.mode === 'cube' ? 0.48 : 0.22, 1.33)
  }
  draw(dt: number) {
    if (!this.mode) return false
    const s = this.s,
      n = this.normal,
      sea = s.ground.g.sea,
      entry = this.mode === 'intro'
    if (this.width !== s.width || this.height !== s.height) this.layout()
    this.elapsed += dt
    this.rest += dt
    while (this.rest >= step) {
      this.bounce.tick()
      this.rest -= step
    }
    const k = entry ? smooth(1.21, 3.42, this.elapsed) : 0
    if (entry) {
      this.progress = clamp(this.elapsed / 3.42)
      s.yaw = lerp(0.783 - 0.173 * smooth(0, 2, this.elapsed), n.yaw, k)
      s.pitch = lerp(0.546 + 0.093 * smooth(0, 1.54, this.elapsed), n.pitch, k)
    }
    const b = this.bounce.value
    const reform = entry ? smooth(1.32, 2.83, this.elapsed) : 0
    const sx =
      (1 + reform * Math.max(3, (3 * s.width) / s.height, (3 * s.height) / s.width)) / Math.sqrt(1 + b)
    const sy = 1 + b
    this.case!.scale.set(sx, sy, sx)
    this.case!.position.set(0, sea - 26 * sy, 0)
    s.colours.shared.jewel.value.set(this.mode === 'high' ? 0 : sx, sy, s.reduced ? 0 : s.time, 0)
    const span = this.baseZoom * this.factor
    s.zoom = span * (n.zoom / span) ** k
    s.focus.copy(this.focus)
    if (this.mode !== 'high') s.focus.y -= b * 21.6
    s.focus.lerp(n.focus, k)
    s.fly = n.fly * k
    s.positionCamera()
    return entry && this.progress >= 1
  }
}
