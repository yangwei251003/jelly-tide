import * as T from 'three'

// In the touch profile the opaque, linear refraction pass already resolves the
// whole scene. Carry its depth into the display, then draw water and glass once.
// No colour readback or GPU/CPU synchronisation on the animation path.
export class Composite {
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2)
  private scene = new T.Scene()
  constructor(read: T.WebGLRenderTarget) {
    read.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
    const mat = new T.ShaderMaterial({
      uniforms: { opaque: { value: read.texture }, depthSource: { value: read.depthTexture } },
      depthWrite: true,
      depthTest: true,
      depthFunc: T.AlwaysDepth,
      vertexShader: `
      varying vec2 tex;
      void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
     `,
      fragmentShader: `
      varying vec2 tex;
      uniform sampler2D opaque,depthSource;
      void main(){
        gl_FragDepth=texture2D(depthSource,tex).r;
        gl_FragColor=vec4(texture2D(opaque,tex).rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
     `,
    })
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
    quad.frustumCulled = false
    this.scene.add(quad)
  }
  blit(renderer: T.WebGLRenderer) {
    renderer.render(this.scene, this.camera)
  }
}
