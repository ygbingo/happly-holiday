import * as T from 'three'

// One pixel per railing post, porthole and navigation light. Keep the art
// unfiltered, matching the river's pixel grid at every screen size.
function drawFerry(day, small) {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 24
  const ctx = canvas.getContext('2d')
  const rect = (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const ink = '#241631', trim = small ? '#1c7b9b' : '#c22543'
  const white = day ? '#fffdf5' : '#ffe5bf'
  const glow = day ? '#86c8e0' : '#fff38e'
  const gold = day ? '#3f7196' : '#ff9e30'

  // Dark stepped hull, red rubbing strake and a line of brass portholes.
  rect(ink, 1, 17, 62, 2)
  rect(ink, 2, 19, 59, 2)
  rect(ink, 4, 21, 54, 2)
  rect(ink, 6, 23, 48, 1)
  rect(trim, 2, 18, 60, 1)
  rect(trim, 3, 19, 56, 1)
  rect(white, 2, 17, 60, 1)
  rect('#8e3556', 5, 22, 50, 1)
  for (let x = 7; x < 55; x += 3) rect(glow, x, 20, 1, 1)
  for (let x = 3; x < 62; x += 3) rect(white, x, 15, 1, 2)
  rect(white, 3, 15, 59, 1)

  function deck(x, y, bays) {
    const w = bays * 4 + 1
    rect(ink, x, y, w, 5)
    rect(trim, x - 2, y - 1, w + 4, 1)
    rect(white, x - 1, y, w + 3, 1)
    for (let i = 0; i < bays; i++) {
      const left = x + 1 + i * 4
      rect(gold, left, y + 1, 3, 3)
      rect(i % 4 ? glow : white, left, y + 2, 3, 2)
      rect(white, left - 1, y + 3, 1, 1)
    }
    rect(white, x, y + 4, w, 1)
  }
  deck(7, 12, 12)
  if (!small) deck(11, 7, 10)
  const top = small ? 11 : 6
  rect(ink, 37, top - 4, 11, 4)
  rect(white, 36, top - 4, 13, 1)
  for (let x = 38; x <= 46; x += 3) rect(glow, x, top - 3, 2, 2)
  rect(white, 33, top - 6, 1, 6)
  rect('#ff3348', 30, top - 6, 3, 2)
  rect(ink, 17, top - 4, 6, 4)
  rect(trim, 17, top - 3, 6, 2)
  for (let x = 10; x < 37; x += 3) rect(glow, x, top - 1, 1, 1)
  rect('#ff4042', 3, 14, 1, 1)
  rect('#5fffe1', 61, 14, 1, 1)
  const map = new T.CanvasTexture(canvas)
  map.magFilter = map.minFilter = T.NearestFilter
  map.generateMipmaps = false
  return map
}

function boat(scene, small) {
  const maps = [drawFerry(false, small), drawFerry(true, small)]
  const uniforms = {
    art: { value: maps[0] }, time: { value: 0 }, daylight: { value: 0 },
    origin: { value: new T.Vector2() }, pixel: { value: new T.Vector2() },
    heading: { value: small ? -1 : 1 }, phone: { value: 0 },
  }
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      uniform vec2 origin, pixel;
      uniform float heading;
      varying vec2 p;
      varying float sx;
      void main() {
        p = vec2(position.x * heading * 54. - 15., 16. - position.y * 16.);
        vec2 screen = origin + vec2(p.x * heading, p.y - 24.) * pixel;
        sx = screen.x;
        gl_Position = vec4(2. * screen.x - 1., 1. - 2. * screen.y, .99, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D art;
      uniform float time, daylight, phone;
      varying vec2 p;
      varying float sx;
      float hash(vec2 v) { return fract(sin(dot(v, vec2(12.1, 31.7))) * 1723.71); }
      void main() {
        if(phone<.5 && min(abs(sx-.062),abs(sx-.936))<.0045) discard;
        vec2 q = floor(p);
        float x = q.x;
        float y = q.y - 24.;
        if (x >= -32. && x < 32. && y < 0.) {
          vec4 c = texture2D(art, vec2((x + 32.5)/64., 1. - (q.y + .5)/24.));
          if (c.a > .5) {
            c.rgb *= mix(vec3(1.), vec3(1.,.89,.78), daylight * (1. - daylight));
            gl_FragColor = c;
            return;
          }
        }
        // Foam leaves the stern in two broken, diverging rows.
        float wake = max(0., -x - 23.);
        float phase = floor(time * 10.);
        float foam = hash(vec2(floor((x + phase) / 3.), y));
        if (abs(y - wake * .105) <= 1.1 && x < 34. && foam > .26 + .013 * wake) {
          gl_FragColor = vec4(mix(vec3(.45,.75,1.), vec3(1.), foam), 1.);
          return;
        }
        if (y < 0.) discard;
        // Break the reflected windows into moving fragments on the waves.
        float offset = floor(3. * sin(time * 4. + y * 2.2));
        float glint = hash(vec2(floor((x + offset) * .28), y + floor(time * 5.)));
        if (abs(x + offset) > 26. || glint < .46 + .072 * y) discard;
        vec3 light = mix(vec3(.98,.47,.21), vec3(1.,.83,.49), glint);
        gl_FragColor = vec4(mix(light, vec3(.71,.92,1.), daylight), 1.);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -5
  scene.add(mesh)
  return (time, period, portrait) => {
    const aspect = innerWidth / innerHeight
    const width = (portrait ? 0.195 : 0.089) * (small ? 0.64 : 1)
    const x = small ? 1.055 - (time * 0.024 % 1.56) : (0.315 + time * 0.0285) % 1.4 - 0.2
    const y = (portrait ? 0.641 : 0.683) - (small ? 0.027 : 0)
    mesh.visible = x > -0.16 && x < 1.16
    uniforms.origin.value.set(x, y + 0.0008 * Math.sin(time * 3.5))
    uniforms.pixel.value.set(width / 62, Math.min(width * aspect, 0.167) / 62)
    uniforms.phone.value = portrait ? 1 : 0
    uniforms.time.value = time
    uniforms.daylight.value = period === 'night' ? 0 : period === 'morning' ? 0.54 : 1
    uniforms.art.value = maps[period === 'noon' ? 1 : 0]
  }
}

export function createFerry(scene) {
  const cruise = boat(scene, false)
  const launch = boat(scene, true)
  return (elapsed, period, portrait) => {
    cruise(elapsed, period, portrait)
    launch(elapsed, period, portrait)
  }
}
