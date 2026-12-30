import * as T from 'three'
import { windSpectrum } from './capillary'
import soilAtlas from '../art/terrain.webp'
import previewSoil from '../art/terrain-preview.webp?inline'
import { extent, N, spacing } from '../game/terrain'

// A single small repeatable wave field replaces per-fragment hashing for
// surface detail, wet ground and wind. Cubic interpolation keeps crests smooth.
function makeField() {
  const data = new Uint8Array(256 * 256)
  let seed = 702011
  for (let i = 0; i < data.length; ++i) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    data[i] = seed >>> 24
  }
  const map = new T.DataTexture(data, 256, 256, T.RedFormat, T.UnsignedByteType)
  map.magFilter = map.minFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

// Gecko reports that filtering a comparison texture is implementation-defined.
// Sample the four surrounding texel centres there and interpolate the results
// explicitly. Keep hardware PCF on tested ANGLE and WebKit devices.
export const explicitPCF = typeof navigator !== 'undefined' && /\bGecko\/\d+/.test(navigator.userAgent)

const shared = `
${explicitPCF ? '#define EXPLICIT_PCF 1' : ''}
uniform vec3 sunDir, skyTint, lightTint, haze;
uniform float uTime, mist, darkness, sea, roughSea, cave, unease;
uniform mat4 lightSpace;
uniform vec2 screen;
uniform highp sampler2DShadow depths;
uniform float shadowStep;
float sat(float a) { return clamp(a,0.,1.); }
uniform sampler2D windField;
float noise(vec2 p) {
  vec2 f=fract(p);
  vec2 uv=floor(p)+f*f*(3.-2.*f)+.5;
  return textureLod(windField,uv/256.,0.).r;
}
float shade(vec3 p,vec3 n) {
  if(shadowStep<.000001)return 1.;
  vec3 t=(lightSpace*vec4(p+n*(.017+shadowStep*40.),1.)).xyz*.5+.5;
  if(max(abs(t.x-.5),abs(t.y-.5))>.49)return 1.;
  float z=t.z-.00041;
  #ifdef EXPLICIT_PCF
    vec2 uv=t.xy/shadowStep-.5;
    vec2 f=fract(uv),base=(floor(uv)+.5)*shadowStep;
    vec2 h=vec2(shadowStep,0.);
    float a=texture(depths,vec3(base,z));
    float b=texture(depths,vec3(base+h,z));
    float c=texture(depths,vec3(base+h.yx,z));
    float d=texture(depths,vec3(base+h.xx,z));
    return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
  #elif defined(SCENERY)
    // A bilinear hardware comparison already averages four occluders on
    // a leaf or a timber. Reserve the wider penumbra for large receivers.
    return texture(depths,vec3(t.xy,z));
  #elif defined(TERRAIN) || defined(WATER)
    // Two overlapping bilinear PCF footprints across the slope give an
    // eight-tap transition; no screen-space jitter while walking or zooming.
    vec2 delta=vec2(.52,-.38)*shadowStep;
    return .5*(texture(depths,vec3(t.xy+delta,z))+texture(depths,vec3(t.xy-delta,z)));
  #else
  vec2 u=vec2(.71,.36)*shadowStep;
  return .25*(texture(depths,vec3(t.xy+u,z))+texture(depths,vec3(t.xy-u,z))+
    texture(depths,vec3(t.xy+vec2(-u.y,u.x),z))+texture(depths,vec3(t.xy+vec2(u.y,-u.x),z)));
  #endif
}
vec3 air(vec3 c,vec3 p) {
  float progress=smoothstep(.16,1.1,gl_FragCoord.y/screen.y);
  float d=length(p.xz-vec2(0.,9.));
  vec3 result=mix(c,haze,mist*(progress*.68+sat(d*.018)*.32));
  if (unease<=.0001 && cave<=.0001)return result;
  float shadeEdge=smoothstep(.12,.68,length(gl_FragCoord.xy/screen-.5));
  // Ink-blue peripheral falloff, with room for the paths, hands and
  // telegraphs at the centre even during a blizzard in a cave.
  float gray=dot(result,vec3(.23,.6,.17));
  result=mix(result,vec3(gray)*vec3(.7,.97,1.04),unease*(.052+.235*shadeEdge));
  result*=mix(vec3(1.),vec3(.49,.61,.739),shadeEdge*unease);
  return result*mix(vec3(1.),vec3(.33,.4,.59),cave*(.24+shadeEdge*.51));
}
vec3 sky(vec3 r){
  // Procedural light tent with a warm strip and cool reflected horizon.
  float y=r.y*.5+.5;
  vec3 env=mix(vec3(.12,.37,.42),vec3(.58,.89,1.),y);
  float panel=smoothstep(.91,.982,dot(r,normalize(vec3(-.52,.68,.56))));
  float strip=smoothstep(.935,.989,dot(r,normalize(vec3(.54,.73,-.44))));
  return env*.6+vec3(1.,.99,.94)*(panel*1.4+strip*.98+.18*(1.-smoothstep(.02,.14,abs(y-.57))));
}
vec3 glints(vec3 n,vec3 v,float polish) {
  vec3 h=normalize(v+normalize(vec3(-.61,1.,.46)));
  float d=sat(dot(n,h));
  float second=sat(dot(n,normalize(vec3(.54,.58,-.61)+v)));
  float third=sat(dot(n,normalize(vec3(-.65,.08,.85)+v)));
  float spec=pow(d,24.)*.22+pow(d,165.)*1.07+pow(second,85.)*.46+pow(third,140.)*.42;
  return vec3(1.,.994,.975)*spec*polish;
}
`
const output = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`
const solidVert = `
attribute vec3 color;
#ifdef TERRAIN
 attribute vec4 weave;
 varying vec4 strata;
#endif
attribute vec2 coat;
varying vec3 P, Norm, Albedo, localP;
varying vec2 Coat;
uniform float uTime;
uniform vec4 dent;
uniform vec3 drag,flex;
uniform float breeze;
#ifdef FUR
 attribute vec4 joint;
 uniform vec4 stride;
#endif
#ifdef FRY
 uniform float marineTime;
#endif
uniform float blink;
void main(){
  vec3 p=position,n=normal;
  localP=p;
  #ifdef TERRAIN
   strata=weave;
  #endif
  #ifdef LIVING
    if(color.r<.065&&color.g<.087&&color.b<.13&&p.y>.64&&abs(p.x)>.11&&p.z>.37){
      float eyeY=position.z>.58?.826:.736;
      p.y=mix(p.y,eyeY+(p.y-eyeY)*.16,blink);
    }
    vec3 toDent=p-dent.xyz;
    float r2=dot(toDent,toDent);
    vec3 axis=dent.xyz-vec3(0.,.58,0.);
    vec3 delta=drag-axis*inversesqrt(max(.006,dot(axis,axis)))*dent.w;
    // Broaden the contact as the finger pulls. In the Gaussian's steepest
    // region the directional strain stays below 1, even on a hard flick.
    float radius=min(5.23,.88/max(.001,dot(delta,delta)));
    float base=1.-exp(-max(.0,p.y)/max(.095,-2.15*delta.y));
    float weight=exp(-r2*radius)*base;
    vec3 grad=-2.*radius*weight*toDent;
    vec3 deformed=p+weight*delta;
    n=normalize(n*(1.+dot(grad,delta))-grad*dot(n,delta));
    // Displaced gel fills the lip. The skirts and contained bubbles share
    // the same travelling impulse and retained lower attachment.
    float belly=1.-smoothstep(.15,1.01,abs(p.y-.476)*1.69);
    float radiusWave=length(toDent)-flex.x*3.76;
    float rim=flex.z*.356*belly;
    if(flex.x<.68&&abs(radiusWave)<.59){
      float arc=flex.y*exp(-3.41*flex.x-11.4*radiusWave*radiusWave);
      float wave=sin(radiusWave*10.1)*arc;
      deformed+=.036*wave*n*base;
      vec3 tang=toDent-dot(toDent,n)*n;
      n=normalize(n-.42*arc*cos(radiusWave*10.1)*tang);
    }
    deformed.xz*=1.+rim+.21*dent.w*exp(-12.*(r2-.33)*(r2-.33))*base;
    deformed.y=max(deformed.y,.0);
    p=deformed;
  #endif
  #ifdef FUR
    vec3 a=p-joint.xyz;
    float family=abs(joint.w);
    float phase=stride.x;
    float speed=stride.y;
    float aim=stride.z;
    float rush=stride.w;
    float side=sign(joint.w);
    float angle=0.;
    if(family==1.){
      angle=side*sin(phase)*speed*.57;
      float lift=max(0.,-side*cos(phase))*speed;
      p.y+=max(.0,-a.y)*lift*.197;
    }else if(family==2.){
      float flap=side*((.49+.31*speed)*sin(uTime*8.52+phase)-.17+aim*.66-.15*rush);
      float c=cos(flap),s=sin(flap);
      mat2 r=mat2(c,s,-s,c);
      p.xy=joint.xy+r*a.xy;
      n.xy=r*n.xy;
    }else if(family==3.){
      float q=-a.z;
      p.x+=q*(.21+.096*speed)*sin(q*3.21-uTime*4.23);
    }else if(family==4.)angle=.046*sin(uTime*3.93)+.21*aim-.167*rush;
    else if(family==5.){
      p.x+=(.04+.178*speed)*sin(p.z*6.3+uTime*(3.+5.*speed));
      p.y*=1.+.176*aim-.253*rush;
      p.z+=smoothstep(.32,.68,p.y)*(.044*sin(uTime*3.6)-.083*aim+.18*rush);
    }else if(family==6.)angle=.14*sin(uTime*4.17)-.39*aim+.48*rush;
    if(angle!=0.){
      float c=cos(angle),s=sin(angle);
      mat2 r=mat2(c,s,-s,c);
      p.yz=joint.yz+r*(p.yz-joint.yz);
      n.yz=r*n.yz;
    }
  #endif
  #ifdef FRY
    float flex=1.-smoothstep(-.38,.087,p.z);
    p.x+=.078*flex*sin(marineTime*12.5+p.z*7.6+instanceMatrix[3].x*2.);
  #endif
  vec4 w=vec4(p,1.);
  #ifdef USE_INSTANCING
    w=instanceMatrix*w;
    n=mat3(instanceMatrix)*n;
    #ifdef CANOPY
      // Anchor the root and move the crown with a travelling gust.
      float phase=dot(instanceMatrix[3].xz,vec2(.69,.25));
      float wave=sin(phase-uTime*(1.13+breeze*2.24))+.38*sin(phase*2.03-uTime*2.73);
      float stem=max(0.,p.y-.1);
      w.x+=(.63*wave+.55)*breeze*stem*stem*.051;
      w.z+=.013*breeze*stem*wave;
      n.y-=.06*breeze*stem*wave*n.x;
    #endif
  #endif
  w=modelMatrix*w;
  Norm=normalize(mat3(modelMatrix)*n);
  P=w.xyz; Albedo=color;Coat=coat;
  #ifdef USE_INSTANCING_COLOR
    Albedo*=instanceColor;
  #endif
  gl_Position=projectionMatrix*viewMatrix*w;
}
`

const solidFrag = `${shared}
varying vec3 P,Norm,Albedo,localP;
varying vec2 Coat;
uniform float alpha;
#ifdef GEL
  uniform mat4 projectionMatrix;
#endif
uniform sampler2D soilAtlas;
#ifdef TERRAIN
 varying vec4 strata;
#endif
vec3 fiber(vec2 p,vec2 cell){
 vec2 uv=abs(fract(p*.5)*2.-1.);
 return texture2D(soilAtlas,(cell+.018+uv*.964)*.5).rgb;
}
#ifdef TERRAIN
vec3 tile(vec2 p,vec2 cell,vec2 dx,vec2 dy,float scale){
 vec2 q=fract(p*(.5*scale))*2.-1.;
 vec2 dir=sign(q)*(.482*scale);
 return textureGrad(soilAtlas,(cell+.018+abs(q)*.964)*.5,dx*dir,dy*dir).rgb;
}
#endif
uniform vec3 flash;
uniform sampler2D glass;
uniform vec3 eye;
uniform vec3 firePos[4];
uniform int fireCount;
uniform float firePower;
uniform vec3 lampPos;
uniform float lampPower;
uniform float isCover;
uniform vec4 heroClear, rivalClear;
// Distances in the orthographic camera plane, independent of zoom and DPR.
// Only a surface in front of a combatant may open this window.
float sight(vec4 center) {
  vec3 d=P-center.xyz;
  float front=dot(d,eye);
  float r2=dot(d,d)-front*front;
  return smoothstep(.12,.51,front)*(1.-smoothstep(.43,1.2,r2/max(.001,center.w*center.w)))*step(.1,center.w);
}
float bubble(vec2 pt,vec2 a,float r) {
  vec2 offset=pt-a;
  float ring=1.-smoothstep(.03,.29,abs(length(offset)/r-1.));
  float dot1=1.-smoothstep(.12,.5,length(offset/r-vec2(-.52,.52)));
  return (ring*.53+dot1*.68)*smoothstep(.6,1.8,r/max(fwidth(pt.x),.001));
}
void main() {
  #ifdef SCENERY
    if(heroClear.w>0.) {
      float clear=sight(heroClear);
      if(rivalClear.w>.1)clear=max(clear,sight(rivalClear));
      // A static interleaved pattern preserves the opaque depth and shadow passes.
      float coverage=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
      if(coverage<clear)discard;
    }
  #endif
  vec3 n=normalize(Norm);
  vec3 v=eye;
  float ndv=sat(dot(n,v));
  float rim=pow(1.-ndv,2.);
  float sun=dot(n,sunDir);
  float vis=shade(P,n);
  vec3 tint=Albedo;
  float lambert=mix(.16,1.,smoothstep(-.72,.95,sun));
  float wrap=mix(.74,1.1,sat(n.y*.5+.5));
  float thickness=max(.08,ndv*1.9);
  #ifdef SCENERY
    vec3 atten=vec3(1.)/(1.+(1.-tint)*thickness*2.68);
  #else
    vec3 atten=exp(-(1.-tint)*thickness*1.7);
  #endif
  float coat=Coat.x;
  float rain=sat(roughSea);
  #ifndef GEL
    #ifndef TERRAIN
      float lightness=dot(tint,vec3(.27,.56,.17));
      #ifdef CANOPY
        // Thin overlapping needles need a band-limited vein, not the rock
        // atlas or its anisotropic footprint at every overdrawn sample.
        vec2 vein=localP.xz*vec2(.41,.067)+localP.y*vec2(.045,.22);
        float grain=texture2D(windField,vein).r;
        float stain=texture2D(windField,(P.xz+P.y*.51)*.024).r;
        float textureLight=.125+.118*(stain-.5);
      #else
        float grain=noise(localP.xz*vec2(33.,3.5)+localP.y*vec2(9.,19.));
      float stain=noise(P.xz*2.8+P.y*3.1);
      // Weathering follows the object. Raised edges catch light, ground-facing
      // seams gather damp earth and stay dark even under a hard sun.
      vec2 face=vec2(localP.x+.32*localP.z,localP.y+.47*localP.z);
      vec3 tex=fiber(face*.947,lightness>.22?vec2(0.,0.):vec2(0.,1.));
      float textureLight=dot(tex,vec3(.275,.58,.145));
      #endif
      tint=mix(vec3(lightness),tint,.81);
      tint*=clamp(.61+grain*.28+1.52*textureLight+.17*stain,.6,1.44);
      tint*=.79+.21*smoothstep(.01,.23,localP.y);
      tint*=1.-rain*.13;
      if(coat<1.)coat=coat*.29+rain*(.44+.24*stain);
    #endif
  #endif
  vec3 bounce=tint*(.59*vec3(.94,.98,1.10)*skyTint*wrap+.81*lightTint*lambert*(.24+.76*vis));
  float sss=Coat.y*(.04+.25*rim+.09*sat(-sun));
  vec3 c=bounce+sss*(atten+sqrt(tint)*.6)*skyTint;
  vec3 R=reflect(-v,n);
  float fres=.025+.42*pow(1.-ndv,3.);
  #ifdef SCENERY
    // Rough bark and canvas have one sun-facing sheen, without the
    // multi-light specular response used by wet skin and polished tools.
    float sheen=pow(sat(dot(n,normalize(eye+sunDir))),42.);
    vec3 spec=(vec3(.27,.48,.52)*fres*skyTint+lightTint*(.82*vis*sheen))*max(.0,coat);
  #else
    vec3 spec=sky(R)*fres*coat*skyTint+glints(n,v,coat)*lightTint*(.5+.5*vis);
  #endif
  #ifdef GEL
    // Absorption and a short, normal-directed path through the opaque layer.
    vec2 uv=gl_FragCoord.xy/screen;
    // Keep the refractive path proportional to apparent size. A distant
    // droplet should never borrow a palm from halfway across the screen.
    vec2 shift=(mat3(viewMatrix)*n).xy*vec2(screen.y/screen.x,1.)*min(.037,projectionMatrix[1][1]*.142)*thickness;
    vec3 through=texture2D(glass,clamp(uv-shift,.002,.998)).rgb;
    float belly=smoothstep(.43,.86,1.-localP.y);
    vec2 a=localP.xy;
    float beads=bubble(a,vec2(-.486,.415),.044)+bubble(a,vec2(-.405,.384),.022)
      +bubble(a,vec2(.436,.323),.056)+bubble(a,vec2(.53,.454),.024)
      +bubble(a,vec2(.593,.518),.037)+bubble(a,vec2(-.574,.865),.036)
      +bubble(a,vec2(.285,1.094),.03)+bubble(a,vec2(.369,1.132),.017);
    float inner=1.-rim;
    float crest=smoothstep(.72,1.17,localP.y);
    vec3 trans=through*exp(-vec3(.635,.18,.27)*thickness);
    vec3 scatter=mix(vec3(.42,.7,.64),tint,.51)*skyTint;
    float organ=1.-smoothstep(.15,.61,length((localP-vec3(0.,.48,.06))*vec3(1.,1.47,1.)));
    c=trans*(.71+.29*inner)+scatter*(.045+.128*belly+.075*crest);
    c+=vec3(.25,.42,.33)*inner*organ*.42;
    c+=beads*vec3(.34,.54,.47)*skyTint;
    c+=scatter*pow(1.-ndv,2.4)*.87;
    c+=sky(R)*(.015+.1*rim)*skyTint;
    float sunBead=pow(sat(dot(n,normalize(eye+sunDir))),138.);
    float caul=pow(sat(dot(R,normalize(vec3(-.5,.81,-.28)))),29.);
    vec3 warm=mix(skyTint,lightTint,.67);
    c+=warm*vec3(.16,.28,.23)*caul*(.46+.54*crest);
    spec=glints(n,v,.38)*lightTint+vec3(.29,.36,.32)*pow(rim,4.)+.754*warm*sunBead;
  #endif
  #ifdef TERRAIN
    float beach=1.-smoothstep(sea-.18,sea+.2,P.y);
    float wall=1.-smoothstep(.58,.91,n.y);
    float patches=noise(P.xz*.59);
    vec2 off=vec2(patches,noise(P.zx*.73))-.5;
    vec2 bed=mat2(.959,.284,-.284,.959)*(P.xz+off*.74+P.y*vec2(.36,.24));
    vec4 w=max(strata,vec4(0.));
    float submerged=1.-smoothstep(-.21,.08,P.y-sea);
    // Don't filter five anisotropic texture samples for a uniform patch.
    // Gradients are taken before the branches, including across tile seams.
    vec2 turf=(P.zx+off)*.47;
    vec2 dbx=dFdx(bed), dby=dFdy(bed);
    vec2 gx=dFdx(turf), gy=dFdy(turf);
    vec2 rock=bed+P.y*.28;
    vec2 rx=dFdx(rock), ry=dFdy(rock);
    vec3 sand=vec3(0.),grass=vec3(0.),stone=vec3(0.),dirt=vec3(0.);
    if(w.x+w.w+beach>.0001)sand=tile(bed,vec2(0.,0.),dbx,dby,.273);
    if(w.y>.0001)grass=mix(tile(bed,vec2(1.,0.),dbx,dby,.317),tile(turf,vec2(1.,0.),gx,gy,1.),.37);
    if(w.z+submerged>.0001)stone=tile(rock,vec2(0.,1.),rx,ry,.231);
    if(w.w>.0001)dirt=mix(tile(bed,vec2(1.,1.),dbx,dby,.257),sand,.35*patches+.22);
    vec3 detail=sand*w.x+grass*w.y+stone*w.z+dirt*w.w;
    detail=mix(detail,sand,beach*.73);
    // The stone beds remain part of the refracted scene. Broader, dark seams
    // mark the seabed and recede under the surface absorption term.
    float reef=smoothstep(.32,.77,patches+.09*noise(P.xz*3.7));
    detail=mix(detail,stone*mix(vec3(.68,.81,.77),vec3(.42,.58,.34),patches),submerged*(.29+.68*reef));
    if(wall>.04){
      vec2 slopeWeight=n.xz*n.xz;
      float seam=slopeWeight.x/max(.001,slopeWeight.x+slopeWeight.y);
      vec3 crag=mix(fiber(P.xy*vec2(.257,.354),vec2(0.,1.)),fiber(P.zy*vec2(.257,.354),vec2(0.,1.)),seam);
      detail=mix(detail,crag,wall*.947);
    }
    float light=dot(detail,vec3(.27,.57,.16));
    float luma=dot(tint,vec3(.27,.57,.16));
    float grain=sat(.5+1.98*(light-.195));
    vec3 tex=mix(tint,detail*(.93+luma*2.),.52);
    tex=mix(tex,vec3(.84,.90,.94)*(.72+grain*.55),smoothstep(.5,.68,luma)*.79);
    tex*=.695+grain*.54+patches*.151;
    float damp=max(rain*.73,1.-smoothstep(.05,.48,P.y-sea));
    float puddle=damp*smoothstep(.40,.72,patches+.1*grain)*smoothstep(.73,.96,n.y);
    tint=tex*(1.-damp*.24);
    vec3 lightbed=.46*skyTint*wrap+.93*lightTint*lambert*(.10+.90*vis);
    c=tint*lightbed*(.84+.19*vis);
    vec2 ripples=vec2(0.);
    float wetSpec=0.;
    if(damp>.01){
      ripples=vec2(noise(P.xz*vec2(8.,19.)+uTime*.59),noise(P.zx*13.-uTime*.56))-.5;
      vec3 wetN=normalize(n+vec3(ripples.x,0.,ripples.y)*.23);
      wetSpec=pow(sat(dot(normalize(eye+sunDir),wetN)),75.);
    }
    spec=skyTint*vec3(.74,.87,.96)*puddle*(.064+.23*rim+.076*rain)
      +lightTint*wetSpec*damp*vis*(.088+.164*grain);
    c*=.95+.05*smoothstep(.02,.15,abs(P.y-sea-.12));
  #endif
  if(coat>1.05)c+=Albedo*(coat-1.)*1.65;
  float glowFire=0.;
  for(int i=0;i<4;i++){
    if(i>=fireCount)break;
    vec3 offset=P-firePos[i];
    float atten=max(0.,1.-dot(offset,offset)*.0438);
    glowFire+=atten*atten*atten*atten;
  }
  c+=firePower*vec3(1.,.38,.1)*min(glowFire,.98)*(.22+tint);
  if(lampPower>.0001)c+=lampPower*vec3(.82,.75,.44)*pow(max(0.,1.-distance(P,lampPos)*.216),2.)*(.22+tint);
  if(unease>.001){
  float stressLight=unease*(.27+.73*darkness);
  float silhouette=max(1.-smoothstep(.05,1.86,distance(P,heroClear.xyz)),1.-smoothstep(.44,2.25,distance(P,rivalClear.xyz))*step(.15,rivalClear.w));
  c+=stressLight*silhouette*(.039+rim*.187)*vec3(.82,.96,1.12);
  }
  if(darkness>.0001 && heroClear.w>.1){
    float lanternEdge=1.-smoothstep(.32,1.9,distance(P,heroClear.xyz));
    c+=lanternEdge*darkness*(.116+.175*cave)*tint*vec3(1.45,1.18,.82);
  }
  c=air(c+spec+flash,P);
  c=mix(vec3(dot(c,vec3(.27,.57,.16))),c,.891);
  gl_FragColor=vec4(c,alpha);
${output}}
`

const embedded = soilAtlas.startsWith('data:')

function groundTexture(
  src: string,
  ready?: (texture: T.Texture<HTMLImageElement>) => void,
  failed?: () => void,
) {
  const texture = new T.TextureLoader().load(src, ready, undefined, failed)
  texture.flipY = false
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 1
  return texture
}

export class Palette {
  // Start with a scaled copy of all four materials, including the seabed. A
  // late or missing atlas never leaves an unbound sampler for the first walk.
  private soil = groundTexture(embedded ? soilAtlas : previewSoil)
  constructor() {
    if (embedded) return
    const upgrade = () => {
      groundTexture(
        soilAtlas,
        (next) => {
          const previous = this.soil
          this.soil = next
          this.shared.soilAtlas.value = next
          previous.dispose()
        },
        () => {
          // Keep the small sheet. Try the original again on the next reconnect.
          window.addEventListener('online', upgrade, { once: true })
        },
      )
    }
    if (document.readyState === 'complete') upgrade()
    else window.addEventListener('load', upgrade, { once: true })
  }
  shared = {
    soilAtlas: { value: this.soil },
    windField: { value: makeField() },
    slopes: { value: windSpectrum() },
    impacts: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4()] },
    isCover: { value: 0 },
    cave: { value: 0 },
    unease: { value: 0 },
    uTime: { value: 0 },
    sea: { value: 0 },
    cameraDepth: { value: null as T.DepthTexture | null },
    settingSun: { value: 0 },
    marineTime: { value: 0 },
    current: { value: new T.Vector4() },
    keel: { value: new T.Vector4() },
    jewel: { value: new T.Vector4() },
    seaView: { value: new T.Vector2() },
    reflectShore: { value: 1 },
    roughSea: { value: 0 },
    darkness: { value: 0 },
    breeze: { value: 0.052 },
    lightSpace: { value: new T.Matrix4() },
    shadowStep: { value: 0 },
    depths: { value: null as T.DepthTexture | null },
    sunDir: { value: new T.Vector3(-0.68, 1, -0.38).normalize() },
    eye: { value: new T.Vector3(0, 1, 1).normalize() },
    screen: { value: new T.Vector2(1, 1) },
    heroClear: { value: new T.Vector4(0, 0, 0, 0) },
    rivalClear: { value: new T.Vector4(0, 0, 0, 0) },
    skyTint: { value: new T.Color(1, 1, 1) },
    lightTint: { value: new T.Color(1, 1, 1) },
    haze: { value: new T.Color('#c8f6ff') },
    mist: { value: 0.028 },
    glass: { value: null as T.Texture | null },
    firePos: { value: Array.from({ length: 4 }, () => new T.Vector3(0, -30, 0)) },
    fireCount: { value: 0 },
    firePower: { value: 0 },
    lampPos: { value: new T.Vector3() },
    lampPower: { value: 0 },
  }
  solid(
    kind: 'plain' | 'scenery' | 'plant' | 'land' | 'gel' | 'fry' | 'fur' | 'face' | 'preview' = 'plain',
  ) {
    const gel = kind === 'gel',
      living = gel || kind === 'face',
      ghost = kind === 'preview'
    const mat = new T.ShaderMaterial({
      defines: {
        ...(kind === 'scenery' ? { SCENERY: 1 } : kind === 'plant' ? { SCENERY: 1, CANOPY: 1 } : {}),
        ...(living ? { LIVING: 1 } : {}),
        ...(gel ? { GEL: 1 } : {}),
        ...(kind === 'fry' ? { FRY: 1 } : {}),
        ...(kind === 'fur' ? { FUR: 1 } : {}),
        ...(kind === 'land' ? { TERRAIN: 1 } : {}),
      },
      uniforms: {
        ...this.shared,
        stride: { value: new T.Vector4() },
        dent: { value: new T.Vector4(0, 1, 0, 0) },
        drag: { value: new T.Vector3() },
        flex: { value: new T.Vector3(2, 0, 0) },
        blink: { value: 0 },
        flash: { value: new T.Color(0, 0, 0) },
        alpha: { value: ghost ? 0.56 : 1 },
      },
      transparent: ghost,
      depthWrite: !ghost,
      vertexShader: solidVert,
      fragmentShader: solidFrag,
    })
    return mat
  }
  water(map: T.Texture) {
    return new T.ShaderMaterial({
      defines: { WATER: 1 },
      uniforms: { ...this.shared, field: { value: map }, title: { value: 0 } },
      vertexShader: `varying vec3 P;void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
      fragmentShader: waterFrag,
    })
  }
}
const waterFrag = `${shared}
uniform sampler2D field,glass,cameraDepth,slopes;
uniform vec4 impacts[3];
uniform vec4 current,keel,jewel;
uniform vec2 seaView;
uniform float marineTime,settingSun,reflectShore;
uniform mat4 projectionMatrix;
uniform vec3 eye;
uniform float title;
varying vec3 P;
float terrain(vec2 xy) {
  vec2 uv=xy/${N * spacing}+0.5;
  if(max(abs(xy.x),abs(xy.y))>${extent})return -2.4;
  float h=textureLod(field,uv,0.).r*12.-4.;
  return mix(h,-2.4,smoothstep(24.4,28.7,max(abs(xy.x),abs(xy.y))));
}
// Trace the compressed bands on the floor, not the flat plane of the
// surface. Crossing waves focus a net of light which moves under the fish.
float seaLight(vec2 p,float t,float lod,vec2 drift) {
  vec2 ray=vec2(.071*p.x+.025*p.y,.074*p.y-.019*p.x);
  vec4 sun=textureLod(slopes,ray+vec2(.012,-.027)*t+drift*.016,lod);
  vec4 crosswind=textureLod(slopes,ray.yx*1.29+vec2(-.019,.013)*t+.039*sun.rg,lod);
  float focus=.5*(sun.a+crosswind.a)+.23*(sun.b+crosswind.b-1.);
  float lines=1.-smoothstep(.016,.088,abs(sun.b-crosswind.b+.27*(sun.g-.5)));
  return (lines*.58+smoothstep(.67,.975,focus))*smoothstep(.29,.87,sun.r+crosswind.g*.47);
}
// Trace a short reflected ray against the opaque depth buffer. An admissible
// hit must protrude above the water plane. Samples outside the view fade
// back into the sky, keeping the bottom and silhouettes independent.
vec4 mirrorBank(vec2 uv,vec3 n) {
  vec3 ray=reflect(-eye,normalize(mix(vec3(0.,1.,0.),n,.46)));
  vec3 stepView=mat3(viewMatrix)*ray;
  vec2 stride=.5*stepView.xy*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  float depthSlope=-stepView.z;
  float best=0.;
  vec2 hit=uv;
  for(int k=0;k<3;k++){
    float travel=.24+.33*float(k)+.277*float(k*k);
    vec2 t=uv+travel*stride;
    float depth=(textureLod(cameraDepth,t,0.).r-gl_FragCoord.z)*seaView.x;
    float delta=depthSlope*travel-depth;
    float h=travel*ray.y+delta*eye.y;
    float edge=max(abs(t.x-.5),abs(t.y-.5));
    float weight=smoothstep(-.09,.11,delta)*(1.-smoothstep(.27,.73+.21*travel,delta));
    weight*=smoothstep(.09,.38,h)*(1.-smoothstep(.449,.498,edge));
    weight*=1.-.164*travel;
    if(weight>best){best=weight;hit=t;}
  }
  return vec4(textureLod(glass,hit,0.).rgb,best);
}
void main() {
  vec2 uv=gl_FragCoord.xy/screen;
  vec2 p=P.xz;
  // Once colour and depth have identical resolution, dry pixels can leave
  // immediately. Compute the footprint before any divergent branches.
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float s0=(textureLod(cameraDepth,uv,0.).r-gl_FragCoord.z)*seaView.x;
  if(s0<-.0002)discard;
  if(jewel.x>.0){
    vec2 border=abs(p)/jewel.x;
    if(max(border.x,border.y)>29.18)discard;
  }
  float t=marineTime*(.86+roughSea*.46);
  float chop=1.+roughSea*.68;
  vec2 ocean=vec2(.94*p.x-.33*p.y,.33*p.x+.94*p.y);
  float swell=noise(ocean*vec2(.86,1.26)+vec2(.25,-.31)*t);
  // Reduce sub-pixel glitter as the camera pulls up to the archipelago view.
  float farView=smoothstep(.024,.087,footprint);
  float broad=noise(ocean*vec2(.161,.249)+vec2(.06,-.09)*t);
  vec2 q=ocean*vec2(1.41,3.32)+vec2(swell*.77,swell*1.43);
  float lod=max(.0,log2(max(.01,footprint*12.)));
  vec2 drift=vec2(.012,-.043)*t;
  vec2 undulation=ocean*vec2(.064,.089)+swell*.051+drift;
  vec4 rollers=textureLod(slopes,undulation,lod);
  vec2 curlUV=vec2(.81*ocean.x+.59*ocean.y,-.59*ocean.x+.81*ocean.y);
  vec4 cap=textureLod(slopes,curlUV*vec2(.146,.249)+vec2(-.04,.072)*t+rollers.rg*.04,lod+.52);
  vec4 facets=textureLod(slopes,ocean*vec2(.26,.61)+vec2(.061,-.131)*t+cap.rg*.062,lod+1.06);
  float a=rollers.b,b=cap.b,l=facets.b;
  float edge=sea-terrain(p+.079*vec2(a-.5,swell-.5))+.126*(swell-.5);
  vec2 rip=(rollers.rg-.5)*vec2(.86,1.04)+
    mat2(.81,.59,-.59,.81)*(cap.rg-.5)*vec2(.62,.81)+(facets.rg-.5)*vec2(.29,.56);
  rip=mat2(.94,-.33,.33,.94)*rip*chop*(1.-.56*farView);
  float froth=0.;
  // Impulses stay attached to the tapped patch when the camera follows a
  // swimmer. Skip all trigonometry outside the expanding pair of wave fronts.
  for(int i=0;i<3;i++){
    vec4 wave=impacts[i];
    if(wave.w<=0.)continue;
    vec2 offset=p-wave.xy;
    float r=length(offset);
    float track=r-wave.z*2.53;
    if(track<-.84||track>.32)continue;
    float envelope=(1.-smoothstep(.0,.41,abs(track+.11)))*wave.w;
    rip+=offset/max(.058,r)*(.73*sin(track*19.4)*envelope);
    froth+=.48*(1.-smoothstep(.0,.061,abs(track)))*envelope;
  }
  // Froth and the two oblique waves of the bow share the hull's heading.
  // Keep the fast branch uniform over an entire draw when the coast is dry.
  if(current.w+keel.w>.01){
    vec4 track=keel.w>.01?keel:current;
    float hull=step(.01,keel.w);
    vec2 ahead=vec2(sin(track.z),cos(track.z));
    vec2 delta=p-track.xy;
    vec2 course=vec2(dot(delta,vec2(ahead.y,-ahead.x)),dot(delta,ahead));
    if(hull>.5&&abs(course.y)<1.928){
      float u=clamp(.5+course.y/3.944,.0,1.);
      float beam=(.716+.24*sin(3.14159*u))*pow(1.-pow(u,4.),.687);
      if(abs(course.x)<.619*beam)discard;
    }
    course/=mix(1.,2.,hull);
    float aft=-course.y;
    float lane=mix(.24,.42,hull)+mix(.32,.214,hull)*aft+.058*(b-.5);
    float r=abs(course.x)-lane;
    float fade=smoothstep(-.83,-.15,aft)*(1.-smoothstep(.2,2.76,aft));
    float bow=(1.-smoothstep(.008,mix(.097,.048,hull),abs(r)))*fade;
    float side=sin(r*27.+t*2.)*exp(-abs(r)*6.6)*fade;
    float wave=length(course*vec2(1.,.8)+vec2(.0,-.15))-.31;
    float ring=1.-smoothstep(.015,.056,abs(wave));
    float plume=(1.-smoothstep(.08,max(.12,.5+.21*aft),abs(course.x)))*
      smoothstep(-.4,.14,aft)*(1.-smoothstep(.4,2.5,aft));
    float bob=sin(wave*19.-marineTime*6.5)*exp(-abs(wave)*2.85);
    rip+=track.w*(side*vec2(sign(course.x),.45)+bob*.73*course+plume*rip*.54);
    froth+=track.w*(bow*(.28+.85*a)+ring*.57+pow(l,3.)*plume);
  }
  vec3 n=normalize(vec3(.268*rip.x,1.,.304*rip.y));
  float fres=pow(1.-sat(dot(n,eye)),3.);
  vec2 shift=(mat3(viewMatrix)*vec3(rip.x,0.,rip.y)).xy;
  // Both passes share an orthographic camera. The z difference gives the
  // path down to the first actual surface, including a fin or the player's
  // sleeve above a deep bottom. Never smear a dry object across the water.
  vec2 refracted=clamp(uv+shift*(.0029+.008*smoothstep(.03,1.35,s0))*(1.-.63*farView),.001,.999);
  float s1=(textureLod(cameraDepth,refracted,0.).r-gl_FragCoord.z)*seaView.x;
  float wet=smoothstep(.0,.08,s1);
  float visible=mix(s0,s1,wet);
  float d=max(.0,visible*mix(eye.y,1.,.27));
  // Feather the submerged grid into open sea along the *refracted* ray.
  // The visible coast is independent of the rectangular simulation border.
  vec2 bedXY=abs(p-eye.xz*visible);
  float radius=mix(max(bedXY.x,bedXY.y),length(bedXY),.56);
  float slope=smoothstep(15.27,27.5,radius+3.1*(broad-.5)+.82*(swell-.5));
  if(keel.w<.01)d+=slope*2.48*smoothstep(.15,1.17,d)+smoothstep(.87,1.98,d)*.52;
  vec3 bottom=textureLod(glass,mix(uv,refracted,wet),0.).rgb;
  float nets=.0;
  if(d<2.38&&farView<.98)
    nets=seaLight(p-eye.xz*visible+shift*.51,t,lod,rip);
  float shadow=.41+.59*shade(P,n);
  float lit=shadow*(1.-.87*darkness)*(1.-.72*sat(roughSea));
  float focus=smoothstep(.012,.28,d)*(1.-smoothstep(1.1,2.4,d));
  bottom*=.82+.24*swell+nets*1.16*lit*focus*(1.-farView*.69);
  float turb=smoothstep(.14,.91,broad*.71+swell*.25+.095*a);
  vec3 deep=mix(vec3(.001,.023,.047),vec3(.004,.076,.117),turb);
  vec3 jade=mix(vec3(.002,.131,.151),vec3(.008,.276,.258),turb);
  vec3 medium=mix(jade,deep,smoothstep(.45,2.67,d));
  // Less red reaches the eye on a long path. The grazing angle and
  // refraction above also factor in the arm of a swimmer in deep water.
  vec3 path=exp(-vec3(1.47,.734,.636)*d);
  path*=1.-smoothstep(1.38,2.92,d);
  vec3 skyLight=mix(skyTint,lightTint,.19);
  vec3 c=path*bottom*mix(vec3(1.),vec3(.67,.983,1.),smoothstep(.03,.7,d))+(1.-path)*medium*skyLight*shadow;
  vec3 reflected=reflect(-eye,n);
  float horizon=1.-smoothstep(.015,.92,reflected.y);
  vec3 reflection=mix(vec3(.121,.315,.416),vec3(.62,.786,.822),horizon)*skyLight;
  float crest=(a-.5)*.81+(b-.5)*.54+.28*(l-.5);
  c=mix(c,reflection,sat(.036+.036*horizon+.66*fres+.107*crest*(1.-.82*farView)));
  if(reflectShore>.01 && farView<.82 && edge<1.43 && d<1.92){
    vec4 bank=mirrorBank(uv,n);
    float weight=bank.a*(1.-smoothstep(.44,.82,farView))*(1.-smoothstep(.82,1.43,edge))*(1.-smoothstep(1.41,1.92,d));
    weight*=smoothstep(.015,.18,d)*(1.-.51*sat(roughSea))*reflectShore;
    c=mix(c,bank.rgb*vec3(.81,.95,1.),weight*(.38+.35*horizon+.22*fres));
  }
  float foamNoise=clamp(l*.59+b*.37+swell*.24,0.,1.);
  float curl=.1+.082*sin(t*1.39+p.x*1.46+p.y*.49+swell*1.8)+.09*(swell-.45)+.074*crest;
  float lace=1.-smoothstep(.012,.082+footprint*.39,abs(edge-curl));
  float strip=1.-smoothstep(.012,.042+footprint*.23,abs(edge-.191-curl*.86));
  float foam=(lace+.42*strip)*smoothstep(.21,.94,foamNoise);
  foam+=smoothstep(.72,.99,foamNoise)*(1.-smoothstep(.0,.51,max(0.,edge)))*.62;
  foam+=min(froth,1.)*(.7+.6*foamNoise);
  // A broken solar path follows the sun in camera space, while the individual
  // glints come from the small wave normals and travel through world space.
  vec3 skySun=mat3(viewMatrix)*sunDir;
  float channel=uv.x-.5-.315*skySun.x+.12*skySun.x*(uv.y-.5)+.078*(broad-.5);
  float band=exp(-channel*channel*36.);
  float sunPatch=smoothstep(.23,.94,.37*swell+.32*broad+.445*band);
  vec3 halfWay=normalize(eye+sunDir);
  float spar=pow(sat(dot(n,halfWay)),211.)*sunPatch;
  float ridge=dot(rip,normalize(halfWay.xz+vec2(.01,.038)))*.6+crest*.63+(facets.a-.5)*.71;
  float cut=.576-.168*sunPatch;
  float spark=smoothstep(cut-.016,cut+.097,ridge)*sunPatch;
  float flake=smoothstep(.62,.9,facets.a)*smoothstep(.49,.83,cap.g+.22*(rollers.r-.5));
  float glitterStrength=lit*(1.-.93*farView)*seaView.y*(.43+.57*smoothstep(.044,.67,d));
  vec3 flares=mix(vec3(1.14,1.36,1.45),vec3(2.1,1.15,.39),settingSun);
  float streak=pow(sat(.59+.78*ridge),6.)*sunPatch;
  c+=glitterStrength*mix(flares,lightTint,.14)*(spar*.57+spark*1.29+flake*(.215+.99*band)+.204*streak);
  float warm=settingSun*lit*(.033+.371*band)*(.24+.76*sunPatch+1.08*streak);
  c+=warm*vec3(1.,.346,.064);
  c+=vec3(.124,.23,.31)*darkness*band*flake*seaView.y;
  if(roughSea>.68){
    float crest=noise(q*.78+vec2(-.63,.96)*t);
    foam+=smoothstep(.73,.96,crest)*smoothstep(.45,1.,d)*roughSea*.69;
  }
  c=mix(c,vec3(.83,.89,.85)*skyLight*shadow,sat(foam*.89));
  c=air(c,P);
  gl_FragColor=vec4(c,1.);
${output}}
`
