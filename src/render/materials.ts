import * as T from 'three'
import soilAtlas from '../art/terrain.webp'
import { extent, N, spacing } from '../game/terrain'

const shared = `
uniform vec3 sunDir, skyTint, lightTint, haze;
uniform float uTime, mist, darkness, sea, roughSea, cave;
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
  return result*mix(vec3(1.),vec3(.26,.29,.56),cave*(.31+shadeEdge*.56));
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
    detail=mix(detail,stone,wall*.92);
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
    uTime: { value: 0 },
    sea: { value: 0 },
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
  solid(kind: 'plain' | 'scenery' | 'plant' | 'land' | 'gel' | 'face' | 'preview' = 'plain') {
    const gel = kind === 'gel',
      living = gel || kind === 'face',
      ghost = kind === 'preview'
    const mat = new T.ShaderMaterial({
      defines: {
        ...(kind === 'scenery' ? { SCENERY: 1 } : kind === 'plant' ? { SCENERY: 1, CANOPY: 1 } : {}),
        ...(living ? { LIVING: 1 } : {}),
        ...(gel ? { GEL: 1 } : {}),
        ...(kind === 'land' ? { TERRAIN: 1 } : {}),
      },
      uniforms: {
        ...this.shared,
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
uniform sampler2D field,glass;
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
  float t=uTime*(.72+roughSea*.53);
  float chop=1.+roughSea*.68;
  vec2 ocean=vec2(.94*p.x-.33*p.y,.33*p.x+.94*p.y);
  float swell=noise(ocean*vec2(.86,1.26)+vec2(.25,-.31)*t);
  // Reduce sub-pixel glitter as the camera pulls up to the archipelago view.
  float farView=smoothstep(.024,.103,max(length(dFdx(p)),length(dFdy(p))));
  float broad=noise(ocean*vec2(.161,.249)+vec2(.06,-.09)*t);
  vec2 q=ocean*vec2(1.23,3.08)+swell*.77;
  float a=noise(q+vec2(.46,-.83)*t);
  float b=noise(q*1.8+vec2(-.75,.47)*t);
  float l=noise(q*3.94+vec2(t,-.5*t));
  float d=max(.0,sea-terrain(p+.073*vec2(a-.5,swell-.5))+.126*(swell-.5));
  vec2 rip=vec2(a+b*.51-.75,b+l*.63-.81)*chop*(1.-.52*farView);
  vec3 n=normalize(vec3(.219*rip.x,1.,.266*rip.y));
  float fres=pow(1.-sat(dot(n,eye)),3.);
  vec2 shift=(mat3(viewMatrix)*vec3(rip.x,0.,rip.y)).xy;
  vec3 bottom=texture2D(glass,clamp(uv+shift*(.004+.011*smoothstep(.07,1.3,d)),.002,.998)).rgb;
  float nets=caustic(p*1.34,t*.66)*.68+caustic(p*.83,-t*.47)*.32;
  float shadow=.8+.2*shade(P,n);
  bottom*=.78+.22*swell+nets*.49*shadow*(1.-farView*.69);
  float turb=smoothstep(.14,.91,broad*.74+swell*.29+.07*a);
  vec3 deep=mix(vec3(.004,.018,.029),vec3(.012,.067,.079),turb);
  vec3 jade=mix(vec3(.019,.142,.122),vec3(.055,.282,.249),turb);
  vec3 medium=mix(jade,deep,smoothstep(.31,2.39,d));
  vec3 path=exp(-vec3(1.86,.99,.91)*d);
  path*=1.-smoothstep(1.2,2.48,d);
  vec3 skyLight=mix(skyTint,lightTint,.25);
  vec3 c=path*bottom+(1.-path)*medium*skyLight*shadow;
  vec3 reflection=vec3(.39,.54,.61)*skyLight;
  float horizon=smoothstep(.48,1.,uv.y);
  c=mix(c,reflection,sat(.028+.129*horizon+.46*fres+.086*(a-.5)*(1.-.86*farView)));
  float foamNoise=clamp(l*.62+b*.34+swell*.24,0.,1.);
  float curl=.101+.081*sin(t*1.39+p.x*1.46+p.y*.49+swell*1.8)+.11*(swell-.45);
  float lace=1.-smoothstep(.017,.105,abs(d-curl));
  float strip=1.-smoothstep(.016,.061,abs(d-.177-curl*.86));
  float foam=(lace+.57*strip)*smoothstep(.25,.89,foamNoise);
  foam+=smoothstep(.68,.94,foamNoise)*(1.-smoothstep(.0,.59,d))*.76;
  float spar=pow(sat(dot(n,normalize(eye+sunDir))),214.)*smoothstep(.17,.86,broad+.18*a);
  float flicker=smoothstep(.78,.977,l)*smoothstep(.64,.94,a);
  c+=vec3(1.,.898,.699)*lightTint*(spar*.232+flicker*.41)*shadow*(1.-.93*farView);
  if(roughSea>.68){
    float crest=noise(q*.78+vec2(-.63,.96)*t);
    foam+=smoothstep(.73,.96,crest)*smoothstep(.45,1.,d)*roughSea*.69;
  }
  c=mix(c,vec3(.83,.89,.85)*skyLight*shadow,sat(foam*.89));
  c=air(c,P);
  gl_FragColor=vec4(c,1.);
${output}}
`
