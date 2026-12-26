import * as T from 'three'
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
    vec3 glow=mix(tint,sqrt(tint),.4);
    float low=1.-smoothstep(.0,.38,localP.y);
    vec3 transmitted=through*atten;
    c=mix(c*.75,transmitted*1.14+tint*.14,.48);
    c+=mix(.64,.94,smoothstep(0.,.22,localP.z))*beads*vec3(.74,.97,.95);
    c+=glow*low*.42;
    c+=skyTint*glow*pow(1.-ndv,1.4)*.68;
    c+=glints(n,v,.45);
    c+=(.056+.18*belly)*sqrt(tint)*skyTint;
    c+=mix(vec3(.02,.04,.03),vec3(.38,.47,.42),rim)*skyTint;
    spec+=sky(R)*(.018+.16*rim)+glints(n,v,.76)*lightTint;
  #endif
  #ifdef TERRAIN
    if(isCover>.5) {
      float lip=1.14+.29*sin(P.x*1.5)+.098*cos(P.x*2.7)-.106*P.x*P.x;
      float line=min(lip-P.z,P.y-.63);
      vec3 grass=mix(vec3(.29,.718,.135),vec3(.45,.91,.238),noise(P.xz*1.44));
      vec3 beach=mix(vec3(1.,.673,.375),vec3(1.,.854,.583),smoothstep(.05,.62,P.y));
      vec3 plain=mix(beach,grass,smoothstep(-.035,.028,line));
      plain+=.081*(1.-smoothstep(.018,.07,abs(line)));
      c=plain*(.53*skyTint+.72*lightTint*lambert*(.18+.82*vis));
    }
    float grains=smoothstep(.814,.917,noise(P.xz*14.8));
    c+=grains*vec3(.14,.096,.034);
    float rings=smoothstep(.015,.13,abs(P.y-sea-.235));
    c*=.86+.14*rings;
    c+=.027*(noise(P.xz*3.4)-.5);
    float band=1.-smoothstep(.0,.13,abs(P.y-sea-.16));
    c+=vec3(.17,.09,.065)*band;
    c+=vec3(.135,.09,.025)*pow(1.-sat(n.y),2.);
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
  gl_FragColor=vec4(c,alpha);
${output}}
`

export class Palette {
  shared = {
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
uniform sampler2D field;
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
  float t=uTime*(.57+roughSea*.62);
  float wave=noise(p*1.32+vec2(t*.47,0.))*.62+noise(p*.94-vec2(.33,t*.41))*.38;
  float d=max(0.,sea-terrain(p+.076*vec2(sin(3.7*p.y+t),cos(p.x*3.93-t)))+.14*(wave-.5));
  vec3 deep=mix(vec3(.022,.42,.797),vec3(.024,.62,.842),noise(p*.16+t*.053));
  vec3 lagoon=mix(vec3(.03,.79,.77),vec3(.31,.94,.88),wave);
  vec3 c=mix(vec3(.76,1.,.90),lagoon,smoothstep(.0,.72,d));
  c=mix(c,deep,smoothstep(.47,2.55,d));
  vec2 q=vec2(p.x,p.y*1.5);
  float bands=caustic(p*1.45,t)*.52+caustic(p*.88,-t*.62)*.48;
  c+=vec3(.32,.27,.16)*bands*(1.-smoothstep(.36,2.5,d))*(.24+.76*wave);
  c+=.073*(wave-.52)+.052*smoothstep(.76,.9,wave);
  float surf=.049*sin(t*2.+p.x*1.45+p.y*.56)+.086*(wave-.48);
  float white=1.-smoothstep(.018,.074,abs(d-.081+surf));
  float second=1.-smoothstep(.014,.047,abs(d-.26+surf*.96));
  float foam=white*1.16+second*smoothstep(.31,.72,wave)*.74;
  foam+=smoothstep(.77,.89,noise(q*12.-t*.86))*(1.-smoothstep(.02,.36,d));
  float flicker=sin(q.y*6.+wave*7.1+t+p.x*.48)*.5+.5;
  float glint=smoothstep(.955,.999,flicker)*smoothstep(.67,.89,noise(q*2.4+t*.12));
  if(roughSea>.96){
    vec2 crest=vec2(.47*q.x+q.y*.83-.41*t,q.y*3.-q.x*1.22+t*.58);
    float whitecap=smoothstep(.787,.934,noise(crest))*smoothstep(.19,.73,d);
    c=mix(c*.83,vec3(.68,.944,1.),whitecap*.66);
  }
  float edge=smoothstep(.65,1.,uv.y);
  c=mix(c,vec3(.57,.95,1.),edge*(.21+.45*title));
  c=mix(c,vec3(.59,.956,1.),title*(1.-smoothstep(.08,.55,uv.x))*.56);
  c=mix(c,vec3(.96,1.,1.),sat(foam+glint*.84));
  c*=mix(skyTint,lightTint,.3)*(.74+.26*shade(P,vec3(0,1,0)));
  c+=vec3(.05,.16,.27)*darkness;
  c=air(c,P);
  gl_FragColor=vec4(c,1.);
${output}}
`
