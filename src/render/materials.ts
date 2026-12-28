import * as T from 'three'
import soilAtlas from '../art/terrain.webp'
import { extent, N, spacing } from '../game/terrain'

const shared = `
uniform vec3 sunDir, skyTint, lightTint, haze;
uniform float uTime, mist, darkness, sea, roughSea, cave, unease;
uniform mat4 lightSpace;
uniform vec2 screen;
uniform sampler2D depths;
uniform float shadowStep;
float sat(float a) { return clamp(a,0.,1.); }
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103, .0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 f=fract(p), i=floor(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float shade(vec3 p,vec3 n) {
  if(shadowStep<.000001)return 1.;
  vec3 t=(lightSpace*vec4(p+n*(.017+shadowStep*40.),1.)).xyz*.5+.5;
  if(max(abs(t.x-.5),abs(t.y-.5))>.49)return 1.;
  float q=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) {
    float z=textureLod(depths,t.xy+vec2(float(i),float(j))*shadowStep*1.1,0.).r;
    q+=smoothstep(-.00042,.00008,z-t.z+.00035);
  }
  return q/9.;
}
vec3 air(vec3 c,vec3 p) {
  float progress=smoothstep(.16,1.1,gl_FragCoord.y/screen.y);
  float d=length(p.xz-vec2(0.,9.));
  vec3 result=mix(c,haze,mist*(progress*.68+sat(d*.018)*.32));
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
uniform vec3 drag;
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
    float weight=exp(-dot(toDent,toDent)*5.3)*smoothstep(.01,.24,p.y);
    vec3 delta=(drag-normalize(dent.xyz-vec3(0.,.58,0.))*dent.w);
    p+=weight*delta;
    n=normalize(n+10.6*weight*dot(n,delta)*toDent);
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
uniform sampler2D soilAtlas;
#ifdef TERRAIN
 varying vec4 strata;
#endif
vec3 fiber(vec2 p,vec2 cell){
 vec2 uv=abs(fract(p*.5)*2.-1.);
 return texture2D(soilAtlas,(cell+.018+uv*.964)*.5).rgb;
}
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
      float clear=max(sight(heroClear),sight(rivalClear));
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
  vec3 atten=exp(-(1.-tint)*thickness*1.7);
  float coat=Coat.x;
  float rain=sat(roughSea);
  #ifndef GEL
    #ifndef TERRAIN
      float lightness=dot(tint,vec3(.27,.56,.17));
      float grain=noise(localP.xz*vec2(33.,3.5)+localP.y*vec2(9.,19.));
      float stain=noise(P.xz*2.8+P.y*3.1);
      // Weathering follows the object. Raised edges catch light, ground-facing
      // seams gather damp earth and stay dark even under a hard sun.
      vec2 face=vec2(localP.x+.32*localP.z,localP.y+.47*localP.z);
      vec3 tex=fiber(face*.947,lightness>.22?vec2(0.,0.):vec2(0.,1.));
      float textureLight=dot(tex,vec3(.275,.58,.145));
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
  vec3 spec=sky(R)*fres*coat*skyTint+glints(n,v,coat)*lightTint*(.5+.5*vis);
  #ifdef GEL
    // Absorption and a short, normal-directed path through the opaque layer.
    vec2 uv=gl_FragCoord.xy/screen;
    vec2 shift=(mat3(viewMatrix)*n).xy*.028*thickness;
    vec3 through=texture2D(glass,clamp(uv-shift,.002,.998)).rgb;
    float belly=smoothstep(.43,.86,1.-localP.y);
    vec2 a=localP.xy;
    float beads=bubble(a,vec2(-.486,.415),.044)+bubble(a,vec2(-.405,.384),.022)
      +bubble(a,vec2(.436,.323),.056)+bubble(a,vec2(.53,.454),.024)
      +bubble(a,vec2(.593,.518),.037)+bubble(a,vec2(-.574,.865),.036)
      +bubble(a,vec2(.285,1.094),.03)+bubble(a,vec2(.369,1.132),.017);
    float inner=1.-rim;
    float crest=smoothstep(.72,1.17,localP.y);
    vec3 trans=through*exp(-vec3(.72,.19,.28)*thickness);
    vec3 scatter=mix(vec3(.42,.7,.64),tint,.51)*skyTint;
    float organ=1.-smoothstep(.15,.61,length((localP-vec3(0.,.48,.06))*vec3(1.,1.47,1.)));
    c=trans*(.71+.29*inner)+scatter*(.045+.128*belly+.075*crest);
    c+=vec3(.25,.42,.33)*inner*organ*.42;
    c+=beads*vec3(.34,.54,.47)*skyTint;
    c+=scatter*pow(1.-ndv,2.4)*.87;
    c+=sky(R)*(.015+.1*rim)*skyTint;
    spec=glints(n,v,.41)*lightTint+vec3(.32,.39,.34)*pow(rim,4.);
  #endif
  #ifdef TERRAIN
    float beach=1.-smoothstep(sea-.18,sea+.2,P.y);
    float wall=1.-smoothstep(.58,.91,n.y);
    float patches=noise(P.xz*.59);
    vec2 off=vec2(patches,noise(P.zx*.73))-.5;
    vec2 bed=mat2(.959,.284,-.284,.959)*(P.xz+off*.74+P.y*vec2(.36,.24));
    vec3 sand=fiber(bed*.273,vec2(0.,0.));
    vec3 grass=mix(fiber(bed*.317,vec2(1.,0.)),fiber((P.zx+off)*.47,vec2(1.,0.)),.37);
    vec3 stone=fiber((bed+P.y*.28)*.231,vec2(0.,1.));
    vec3 dirt=mix(fiber(bed*.257,vec2(1.,1.)),sand,.35*patches+.22);
    vec4 w=max(strata,vec4(0.));
    vec3 detail=sand*w.x+grass*w.y+stone*w.z+dirt*w.w;
    detail=mix(detail,sand,beach*.73);
    // The stone beds remain part of the refracted scene. Broader, dark seams
    // mark the seabed and recede under the surface absorption term.
    float submerged=1.-smoothstep(-.21,.08,P.y-sea);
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
    vec2 ripples=vec2(noise(P.xz*vec2(8.,19.)+uTime*.59),noise(P.zx*13.-uTime*.56))-.5;
    vec3 wetN=normalize(n+vec3(ripples.x,0.,ripples.y)*.23);
    float wetSpec=pow(sat(dot(normalize(eye+sunDir),wetN)),75.);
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
  c+=lampPower*vec3(.82,.75,.44)*pow(max(0.,1.-distance(P,lampPos)*.216),2.)*(.22+tint);
  float stressLight=unease*(.27+.73*darkness);
  float silhouette=max(1.-smoothstep(.05,1.86,distance(P,heroClear.xyz)),1.-smoothstep(.44,2.25,distance(P,rivalClear.xyz))*step(.15,rivalClear.w));
  c+=stressLight*silhouette*(.039+rim*.187)*vec3(.82,.96,1.12);
  float lanternEdge=1.-smoothstep(.32,1.9,distance(P,heroClear.xyz));
  c+=lanternEdge*darkness*(.116+.175*cave)*tint*vec3(1.45,1.18,.82)*step(.1,heroClear.w);
  c=air(c+spec+flash,P);
  c=mix(vec3(dot(c,vec3(.27,.57,.16))),c,.891);
  gl_FragColor=vec4(c,alpha);
${output}}
`

export class Palette {
  private soil = new T.TextureLoader().load(soilAtlas)
  constructor() {
    this.soil.flipY = false
    this.soil.colorSpace = T.SRGBColorSpace
    this.soil.anisotropy = 2
  }
  shared = {
    soilAtlas: { value: this.soil },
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
      uniforms: { ...this.shared, field: { value: map }, title: { value: 0 } },
      vertexShader: `varying vec3 P;void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
      fragmentShader: waterFrag,
    })
  }
}
const waterFrag = `${shared}
uniform sampler2D field,glass,cameraDepth;
uniform vec4 current,keel,jewel;
uniform vec2 seaView;
uniform float marineTime,settingSun;
uniform vec3 eye;
uniform float title;
varying vec3 P;
float terrain(vec2 xy) {
  vec2 uv=xy/${N * spacing}+0.5;
  if(max(abs(xy.x),abs(xy.y))>${extent})return -2.4;
  float h=textureLod(field,uv,0.).r*12.-4.;
  return mix(h,-2.4,smoothstep(24.4,28.7,max(abs(xy.x),abs(xy.y))));
}
float caustic(vec2 x,float t) {
  vec2 p=x;
  p+=.24*vec2(sin(p.y*2.+t)+cos(p.x*1.7-t*.62),cos(p.x*2.3+t*.7)+sin(p.y*1.8+t*.63));
  float d=abs(.63*sin(p.x*2.1+p.y*.45)+.61*cos(p.y*2.35-p.x*.25)+.28*sin(p.y*2.1+p.x*2.15+t));
  return 1.-smoothstep(.015,.109,d);
}
void main() {
  vec2 uv=gl_FragCoord.xy/screen;
  vec2 p=P.xz;
  if(jewel.x>.0){
    vec2 border=abs(p)/jewel.x;
    if(max(border.x,border.y)>29.18)discard;
  }
  float t=marineTime*(.86+roughSea*.46);
  float chop=1.+roughSea*.68;
  vec2 ocean=vec2(.94*p.x-.33*p.y,.33*p.x+.94*p.y);
  float swell=noise(ocean*vec2(.86,1.26)+vec2(.25,-.31)*t);
  // Reduce sub-pixel glitter as the camera pulls up to the archipelago view.
  float farView=smoothstep(.024,.087,max(length(dFdx(p)),length(dFdy(p))));
  float broad=noise(ocean*vec2(.161,.249)+vec2(.06,-.09)*t);
  vec2 q=ocean*vec2(1.41,3.32)+vec2(swell*.77,swell*1.43);
  float a=noise(q+vec2(.46,-.83)*t);
  float b=noise(q*1.8+vec2(-.75,.47)*t);
  float l=noise(q*3.94+vec2(t,-.5*t));
  float edge=sea-terrain(p+.073*vec2(a-.5,swell-.5))+.126*(swell-.5);
  vec2 rip=vec2(a+b*.51-.75,b+l*.63-.81)*chop*(1.-.56*farView);
  float froth=0.;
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
    froth=track.w*(bow*(.28+.85*a)+ring*.57+pow(l,3.)*plume);
  }
  vec3 n=normalize(vec3(.268*rip.x,1.,.304*rip.y));
  float fres=pow(1.-sat(dot(n,eye)),3.);
  vec2 shift=(mat3(viewMatrix)*vec3(rip.x,0.,rip.y)).xy;
  // Both passes share an orthographic camera. The z difference gives the
  // path down to the first actual surface, including a fin or the player's
  // sleeve above a deep bottom. Never smear a dry object across the water.
  float s0=(texture2D(cameraDepth,uv).r-gl_FragCoord.z)*seaView.x;
  vec2 refracted=clamp(uv+shift*(.0029+.008*smoothstep(.03,1.35,s0))*(1.-.63*farView),.001,.999);
  float s1=(texture2D(cameraDepth,refracted).r-gl_FragCoord.z)*seaView.x;
  float wet=smoothstep(.0,.08,s1);
  float visible=mix(s0,s1,wet);
  float d=max(.0,visible*mix(eye.y,1.,.27));
  // Feather the submerged grid into open sea along the *refracted* ray.
  // The visible coast is independent of the rectangular simulation border.
  vec2 bedXY=abs(p-eye.xz*visible);
  float radius=mix(max(bedXY.x,bedXY.y),length(bedXY),.56);
  float slope=smoothstep(15.27,27.5,radius+3.1*(broad-.5)+.82*(swell-.5));
  if(keel.w<.01)d+=slope*2.48*smoothstep(.15,1.17,d)+smoothstep(.87,1.98,d)*.52;
  vec3 bottom=texture2D(glass,mix(uv,refracted,wet)).rgb;
  float nets=caustic(p*1.52,t*.66)*.62+caustic(p*.86,-t*.47)*.38;
  float shadow=.51+.49*shade(P,n);
  bottom*=.78+.26*swell+nets*.69*shadow*(1.-farView*.69);
  float turb=smoothstep(.14,.91,broad*.71+swell*.25+.095*a);
  vec3 deep=mix(vec3(.001,.036,.060),vec3(.006,.089,.138),turb);
  vec3 jade=mix(vec3(.003,.119,.157),vec3(.006,.235,.257),turb);
  vec3 medium=mix(jade,deep,smoothstep(.32,2.52,d));
  vec3 path=exp(-vec3(1.52,.83,.72)*d);
  path*=1.-smoothstep(1.34,2.8,d);
  vec3 skyLight=mix(skyTint,lightTint,.2);
  vec3 c=path*bottom*mix(vec3(1.),vec3(.70,.97,1.),smoothstep(.03,.7,d))+(1.-path)*medium*skyLight*shadow;
  vec3 reflection=vec3(.27,.44,.52)*skyLight;
  float horizon=smoothstep(.44,1.,uv.y);
  c=mix(c,reflection,sat(.033+.079*horizon+.58*fres+.119*(a-.5)*(1.-.86*farView)));
  float foamNoise=clamp(l*.62+b*.34+swell*.24,0.,1.);
  float curl=.09+.076*sin(t*1.39+p.x*1.46+p.y*.49+swell*1.8)+.09*(swell-.45);
  float lace=1.-smoothstep(.017,.105,abs(edge-curl));
  float strip=1.-smoothstep(.016,.061,abs(edge-.177-curl*.86));
  float foam=(lace+.54*strip)*smoothstep(.25,.89,foamNoise);
  foam+=smoothstep(.68,.94,foamNoise)*(1.-smoothstep(.0,.59,max(0.,edge)))*.76;
  foam+=min(froth,1.)*(.7+.6*foamNoise);
  // The sun breaks up on ridges whose crest is close to the specular
  // slope. A second, narrower patch picks up the changing evening sky.
  float spar=pow(sat(dot(n,normalize(eye+sunDir))),168.)*smoothstep(.17,.86,broad+.18*a);
  float channel=dot(uv-.5,vec2(.85,-.23))-.21*sunDir.x;
  float band=exp(-channel*channel*31.);
  float sunPatch=smoothstep(.47,.86,.54*swell+.41*broad+.29*band);
  float ridge=.46*a+.4*b+.26*l+.11*rip.y;
  float cut=.984-.124*sunPatch;
  float spark=smoothstep(cut-.034,cut+.062,ridge)*sunPatch;
  float glitter=smoothstep(.91,.988,l)*smoothstep(.58,.86,a);
  float glitterStrength=shadow*(1.-.94*farView)*(1.-.81*sat(roughSea))*(1.-.91*darkness)*seaView.y;
  vec3 flares=mix(vec3(1.09,1.35,1.39),vec3(1.86,1.07,.366),settingSun);
  float blaze=pow(sat(ridge/cut),12.)*.105*sunPatch;
  c+=glitterStrength*mix(flares,lightTint,.23)*(spar*.69+spark*2.26+glitter+.63*blaze);
  c+=settingSun*shadow*(.031+.25*band)*vec3(1.,.46,.112)*(.38+.62*sunPatch);
  if(roughSea>.68){
    float crest=noise(q*.78+vec2(-.63,.96)*t);
    foam+=smoothstep(.73,.96,crest)*smoothstep(.45,1.,d)*roughSea*.69;
  }
  c=mix(c,vec3(.83,.89,.85)*skyLight*shadow,sat(foam*.89));
  c=air(c,P);
  gl_FragColor=vec4(c,1.);
${output}}
`
