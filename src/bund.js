import * as T from 'three'

export const palettes = {
  night: {
    hemi:0xa0b8ff, base:0x9183bd, key:0xffdfbf,
    intensity:[1.24,1.16,1.02], glow:1, lamps:3,
  },
  morning: {
    hemi:0xffe5ed, base:0xbfb2e4, key:0xffd7a5,
    intensity:[1.55,2.1,1.45], glow:.85, lamps:2.2,
  },
  noon: {
    hemi:0xf4fbff, base:0xc4defb, key:0xfff1cd,
    intensity:[1.7,2.11,1.1], glow:.53, lamps:1.1,
  },
}

// Each aspect has a dedicated composition. Keep the clock tower and
// Oriental Pearl on opposite sides of the tree even on a narrow screen.
export function createBund(scene, refresh, failed) {
  const loader = new T.TextureLoader()
  const images = new Map()
  let requested
  function load(period) {
    const portrait = innerWidth / innerHeight < .945
    const name = (portrait ? 'portrait-' : '') + period
    if (requested === name) return
    requested = name
    if (!images.has(name)) {
      images.set(name, loader.loadAsync(import.meta.env.BASE_URL+'bund/'+name+'.webp').then(tex => {
        tex.colorSpace = T.SRGBColorSpace
        tex.magFilter = T.NearestFilter
        return tex
      }))
    }
    return images.get(name).then(map => {
      if (name !== requested) return
      scene.background = map
      refresh()
    }, error => {
      images.delete(name)
      if (name === requested) {
        requested = undefined
        failed(error)
      }
    })
  }
  return {load}
}

// Tiny horizontal pixel glints lie over the water, behind every 3D object.
export function river(scene) {
  const time = {value:0}
  const mobile = {value:0}
  const g = new T.PlaneGeometry(2,2)
  const water = new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{time,mobile}, depthWrite:false, depthTest:false,
    blending:T.AdditiveBlending,
    vertexShader:`
      uniform float mobile;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float y = mix(-.425,-.346,mobile) + uv.y * mix(.168,.191,mobile);
        gl_Position = vec4(position.x,y,.9999,1.);
      }`,
    fragmentShader:`
      uniform float time;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(42.8,14.32))) * 1139.678); }
      void main(){
        vec2 c = vUv * vec2(148.,29.);
        c.x += hash(vec2(89.,floor(c.y)));
        float rnd = hash(floor(c));
        float sparkle = pow(max(0.,sin(time*(1.+rnd)+rnd*167.)),10.);
        vec2 sides = step(vec2(.19,.18),fract(c))*step(fract(c),vec2(.88,.73));
        float light = sides.x*sides.y*step(.84,rnd)*sparkle;
        gl_FragColor = vec4(mix(vec3(1.,.68,.39),vec3(.64,.7,1.),vUv.x), light*.61);
      }`,
  }))
  // Use the opaque pass so the tree and the animal silhouettes cover the glints.
  water.frustumCulled = false
  water.renderOrder = -10
  scene.add(water)
  return t => {
    time.value = t
    mobile.value = innerWidth/innerHeight < .945 ? 1 : 0
  }
}

// A separate screen-space layer lights individual window panes and makes
// pixel clouds drift past the skyline. The architecture itself stays fixed.
export function skyline(scene) {
  const uniforms = { city:{value:null}, time:{value:0}, night:{value:1}, phone:{value:0} }
  const layer = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms, depthWrite:false, depthTest:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 vUv;
      void main() {
        vUv = vec2(uv.x,1.-uv.y);
        gl_Position = vec4(position.xy,.9999,1.);
      }`,
    fragmentShader:`
      uniform sampler2D city;
      uniform float time,night,phone;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p,vec2(45.38,26.83))) * 1478.47);
      }
      float noise(vec2 p) {
        vec2 f = smoothstep(0.,1.,fract(p));
        vec2 i = floor(p);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        vec2 res = mix(vec2(596.,336.),vec2(310.,550.),phone);
        vec2 q = floor(vUv*res)/res;
        vec3 light = vec3(0.);
        vec2 p = vec2(q.x, q.y);
        if (p.y < .39) {
          vec2 coord = vec2(p.x - time*.011,p.y+.024*sin(p.x*9.-.15*time));
          float cloud = .63*noise(coord*vec2(7.,32.)) + .24*noise(coord*vec2(16.,54.))
            + .13*noise(coord*vec2(49.,115.));
          float strip = smoothstep(.04,.15,p.y)*(1.-smoothstep(.28,.388,p.y));
          light += smoothstep(.59,.76,cloud)*strip*mix(vec3(.10,.105,.12),vec3(.075,.043,.136),night);
          float twinkle = hash(q*res);
          if (twinkle > .9981) light += vec3(.87,.91,1.)*night*pow(.5+.5*sin(time*3.+twinkle*15411.),3.);
          float t = mod(time+3.6, 13.);
          float d = .815 - t*.28 - p.x;
          float trail = abs(p.y-.067-t*.108-d*.38);
          if (d<.0 && d>-.137 && t<1.36 && trail<.0035) {
            light += (1.+d/.137)*night*vec3(.87,.92,1.)*(1.-smoothstep(1.,1.36,t));
          }
        }
        if (p.y>.17 && p.y<mix(.611,.566,phone) && night>.0) {
          vec3 col = texture2D(city,vec2(vUv.x,1.-vUv.y)).rgb;
          vec2 window = floor(p * res * vec2(.49,.64));
          float level = hash(window);
          float shine = pow(max(0.,sin(time*(1.+level)+level*88.)),6.);
          float lit = smoothstep(.15,.52,max(col.r,max(col.g,col.b)));
          float band = pow(max(0.,sin(16.*p.y + time * 1.52)),14.);
          light += night * lit * (shine*.45+band*.18) * (.36+col*.7);
        }
        gl_FragColor = vec4(light,1.);
      }`
  }))
  layer.frustumCulled = false
  layer.renderOrder = -20
  scene.add(layer)
  return (t,period,portrait) => {
    uniforms.city.value = scene.background
    uniforms.time.value = t
    uniforms.night.value = period==='night' ? 1 : 0
    uniforms.phone.value = portrait ? 1 : 0
  }
}
