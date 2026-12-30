// The local currents and actors live in a slice through the 3D water column.
// uRect maps clip space to that same slice. No extra screen-sized target.
const medium = /* glsl */ `
uniform float uTime, uSun;
uniform vec3 uSurface, uMiddle, uDeep;
uniform vec2 uDiver;
uniform sampler2D uSwells;
vec3 column(float d) {
  vec3 light=mix(uSurface,uMiddle,smoothstep(-.35,7.,d));
  return mix(light,uDeep,smoothstep(4.,17.,d))*mix(vec3(.41,.58,.74),vec3(1.),uSun);
}
float shafts(vec2 p){
  float d=-p.y;
  float x=p.x-.39*d;
  vec4 a=texture2D(uSwells,vec2(x*.052-.021*uTime,.403+.009*uTime-.001*d));
  vec4 b=texture2D(uSwells,vec2(x*.027+.013*uTime,.01+.006*uTime));
  float l=clamp(.32+.46*(a.r-.5)+.48*b.b+.63*(a.a-.54),.0,1.);
  return l*l*l*exp(-max(0.,d)*.132);
}
`
export const offshore = {
  vertexShader: /* glsl */ `
    uniform vec4 uRect;
    varying vec2 loc;
    void main(){
      loc=uRect.xy+position.xy*uRect.zw;
      gl_Position=vec4(position.xy,1.,1.);
    }`,
  fragmentShader: `${medium}
    varying vec2 loc;
    void main(){
      vec2 p=loc;
      float t=uTime;
      float d=-p.y;
      vec4 w=texture2D(uSwells,p*vec2(.13,.054)+vec2(.023*t,-.018*t));
      float cut=-.14+.15*w.b+.051*sin(p.x*2.75+t*1.26);
      vec3 c=column(d);
      float shelf=5.25+1.26*sin(p.x*.385)+.68*cos(p.x*1.14)+w.g*.43;
      float ridge=8.91+2.83*sin(p.x*.45)+.93*cos(p.x*1.28)-.72*w.g;
      c=mix(c,uDeep*.93,.43*smoothstep(ridge-.66,ridge+.66,d));
      c=mix(c,uDeep*.83,.35*smoothstep(shelf-.29,shelf+.29,d));
      float caustic=texture2D(uSwells,p*vec2(.063,.096)-vec2(.042*t,.023*t)).a;
      vec3 shaft=mix(vec3(.39,.71,.93),vec3(.87,1.,.83),uSun);
      c+=(.175+.21*uSun)*shaft*shafts(p);
      c+=vec3(.13,.29,.23)*exp(-distance(p,uDiver)*.721);
      float ripple=d-cut;
      if(ripple<2.1) {
        vec4 crest=texture2D(uSwells,vec2(p.x*.069+.029*t,.31-abs(ripple)*.24+.011*t)+.037*w.rg);
        float light=smoothstep(.57,.96,crest.a+ .24*(w.r-.5));
        c+=vec3(.42,.45,.42)*(light+.32*caustic)*exp(-abs(ripple)*1.68);
        if(ripple<0.) {
          c=mix(uSurface*vec3(.43,.72,.89),uSurface*.64+vec3(.36,.32,.26),exp(ripple*.58))*(.52+.48*uSun);
          c+=vec3(.21,.26,.3)*crest.a*exp(.145*ripple);
          c+=vec3(.22,.17,.08)*exp(1.7*ripple)*light;
        }
        c+=vec3(.48,.58,.51)*exp(-abs(ripple)*27.)*(.36+.64*crest.r);
        c+=.28*pow(crest.a,6.)*exp(-abs(ripple)*1.73);
      }
      c+=(w.r-.5)*.018+(caustic-.49)*.012;
      gl_FragColor=vec4(c,1.);
    }`,
}

export const reefMaterial = {
  vertexShader: /* glsl */ `
    uniform float uTime;
    attribute vec3 color;
    varying vec3 p,c,n;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      #ifdef KELP
        p.x+=sin(uTime*1.25+p.x*.6+p.y*1.1)*.124+.088*cos(p.x*1.1+uTime);
      #endif
      #ifdef SCHOOL
        p.z+=.074*sin(position.x*9.-uTime*5.4);
        p.y+=.17*cos(position.x*1.73-uTime*1.53);
      #endif
      c=sqrt(max(color,vec3(0.)));
      n=normalMatrix*normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
  fragmentShader: `${medium}
    varying vec3 p,c,n;
    void main(){
      vec3 normal=normalize(n);
      vec3 sun=normalize(vec3(-.35,.88,.4));
      float nd=clamp(dot(normal,sun),0.,1.);
      vec2 ray=p.xy+vec2(.24,.31)*p.z;
      vec4 A=texture2D(uSwells,ray*vec2(.194,.172)+vec2(.053,.024)*uTime);
      vec4 B=texture2D(uSwells,ray.yx*vec2(.124,.137)+.061*A.rg+vec2(.034,-.048)*uTime);
      float f=clamp(1.-abs(A.b-B.r)*7.,0.,1.);
      float pocket=smoothstep(.17,.82,f*f)*(.22+.78*B.a);
      float light=.35+.65*uSun;
      float lit=light*(.58+nd*.49+(.26*A.a+.51*pocket)*(.18+.82*nd));
      float range=distance(p.xy,uDiver);
      lit+=.42*exp(-range*.87);
      float rim=1.-abs(normal.z);
      vec3 kelvin=mix(vec3(.52,.95,1.04),vec3(.95,1.,.94),exp(min(0.,p.y)*.132));
      vec3 fog=column(-p.y);
      vec3 color=c*kelvin*lit;
      #ifdef BOTTOM
        vec2 grain=texture2D(uSwells,ray*vec2(.82,1.67)).rg-.5;
        float fleck=texture2D(uSwells,ray.yx*vec2(1.34,1.16)).b;
        color*=.888+.21*(grain.x+grain.y)+.32*fleck;
        color+=.062*smoothstep(.8,.94,fleck);
      #endif
      float air=1.-exp(-max(0.,-p.z)*.193);
      #ifdef DIVER
        color=c*(.81+nd*.37)+vec3(.014,.049,.058);
        color+=vec3(.21,.4,.38)*rim*rim;
      #else
        color+=max(0.,nd)*vec3(.19,.28,.27)*rim*rim;
        color+=(1.-air)*vec3(.016,.053,.056);
        if(p.z>.26)color*=.94-.37*smoothstep(.35,.99,p.z);
      #endif
      color=mix(color,fog*.91,air);
      color+=vec3(.196,.21,.17)*shafts(p.xy)*light;
      gl_FragColor=vec4(color,1.);
    }`,
}
export const plankton = {
  vertexShader: /* glsl */ `
    uniform float uTime,uScale;
    uniform vec2 uDiver;
    attribute float salt;
    varying float a;
    void main(){
      vec3 p=position;
      float t=uTime;
      float k=salt*.97;
      if(p.z>1.) {
        if(p.z>2.)p.xy=uDiver;
        float u=fract(k+t*(.36+k*.26));
        p.y+=u*(2.74+k);
        p.x+=.28*sin(11.*u+51.*k)*u;
        a=step(p.y,-.048)*smoothstep(0.,.098,u)*(1.-u);
        gl_PointSize=max(2.,uScale*(.035+.152*k)*(.88+.57*u));
      } else {
        p.xy+=vec2(.35*sin(t*.43+k*31.+p.y),1.3*fract(k+t*.12));
        a=step(p.y,-.1)*sin(t*1.47+58.*k)*.14+.43;
        gl_PointSize=max(1.26,uScale*.073*k);
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
  fragmentShader: /* glsl */ `
    varying float a;
    void main(){
      vec2 uv=gl_PointCoord-.5;
      float edge=1.-smoothstep(.345,.492,length(uv));
      float ring=smoothstep(.21,.36,length(uv));
      float shine=1.-smoothstep(.02,.18,length(uv+vec2(.18,.21)));
      gl_FragColor=vec4(.75+shine*.27,1.,.96,a*edge*(ring*.88+.19+shine));
    }`,
}
