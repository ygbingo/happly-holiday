import * as T from 'three'

// A single point cloud handles pin lights, soft halos and the occasional glint.
// Sizes are in world units, so they follow the camera and the tree's rotation.
export function illumination(parent) {
  const xyz = [], attributes = [], colors = []
  const uniforms = {
    touch:{ value:new T.Vector3() }, flash:{value:0}, time: { value: 0 }, strength: { value: 1 }, factor: { value: 1 },
  }
  function light(x, y, z, size, color = '#ffad42', intensity = 1, glint = 0, blink = 0) {
    xyz.push(x, y, z)
    attributes.push(size, intensity, glint, blink)
    colors.push(...new T.Color(color).convertLinearToSRGB().toArray())
  }
  function build() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('tint', new T.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('lightInfo', new T.Float32BufferAttribute(attributes, 4))
    const points = new T.Points(geometry, new T.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec4 lightInfo;
        attribute vec3 tint;
        varying vec3 vColor;
        varying vec2 vShape;
        uniform vec3 touch;
        uniform float time, strength, factor, flash;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.);
          float phase = time * 1.65 + dot(position, vec3(13.1, 7.8, 3.9));
          float shine = mix(1., .76 + .24*sin(phase), lightInfo.w);
          float dist = distance((modelMatrix*vec4(position,1.)).xyz, touch);
          shine *= 1. + 2.1 * flash * (1.-smoothstep(.25,1.66,dist));
          vColor = strength * tint * lightInfo.y * shine;
          vShape = vec2(lightInfo.z, shine);
          gl_Position = projectionMatrix * p;
          gl_PointSize = lightInfo.x * factor * projectionMatrix[1][1] / -p.z;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying vec2 vShape;
        void main() {
          vec2 p = abs(gl_PointCoord * 2. - 1.);
          float d = length(p);
          float glow = max(0., 1. - d);
          float aura = glow*glow*glow * .55 + pow(glow, 14.) * .68;
          float rays = pow(max(0., 1. - min(p.x, p.y) * 55. - d), 2.);
          gl_FragColor = vec4(vColor * (aura + rays * vShape.x * vShape.y), 1.);
        }`,
    }))
    points.renderOrder = 4
    parent.add(points)
  }
  function update(t, strength, pixelHeight, touch, flash=0) {
    if (touch) uniforms.touch.value.copy(touch)
    uniforms.flash.value = flash
    uniforms.time.value = t
    uniforms.strength.value = strength
    uniforms.factor.value = pixelHeight * .5
  }
  return { light, build, update }
}
