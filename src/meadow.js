import * as T from 'three'
import { meadow, glade, fieldPoint, noise } from './valley.js'

// One cutout atlas for several clusters of fine grass, wild chrysanthemums
// and seed heads. It is painted at load time, not redrawn when the wind blows.
function paintFlowers(random) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 512
  const ink = canvas.getContext('2d')
  for (let kind = 0; kind < 4; kind++) {
    ink.save()
    ink.translate(512 * kind, 0)
    const n = kind === 0 ? 96 : 45
    for (let i = 0; i < n; i++) {
      const x = 78 + random() * 356,
        h = (0.16 + 0.84 * random()) * (kind === 0 ? 470 : 251),
        lean = (random() - 0.5) * 187
      ink.beginPath()
      ink.moveTo(x, 514)
      ink.quadraticCurveTo(x + lean * 0.21, 512 - h * 0.7, x + lean, 512 - h)
      ink.quadraticCurveTo(x + lean * 0.21 + 7, 512 - h * 0.7, x + 5 + random() * 9, 514)
      const grad = ink.createLinearGradient(x, 512, x, 512 - h)
      grad.addColorStop(0, '#313d1c')
      grad.addColorStop(1, ['#d1b65c', '#d7ca72', '#b4af49', '#85a454', '#adb850'][i % 5])
      ink.fillStyle = grad
      ink.fill()
    }
    for (let j = 0; j < (kind === 0 ? 0 : kind === 3 ? 3 : 6); j++) {
      const x = 47 + j * (kind === 3 ? 160 : 74) + random() * 36
      const y = j === 1 ? 70 : 88 + random() * 212,
        r = kind === 3 ? 36 + random() * 19 : 18 + random() * 16
      ink.strokeStyle = '#939343'
      ink.lineWidth = 4.4
      ink.beginPath()
      ink.moveTo(x * 0.69 + 80, 515)
      ink.quadraticCurveTo(x + 35, 320, x, y)
      ink.stroke()
      ink.save()
      ink.translate(x, y)
      if (kind === 3) {
        const grad = ink.createRadialGradient(0, 0, 0, 0, 0, r)
        grad.addColorStop(0, '#dbbd77')
        grad.addColorStop(0.77, '#fff9e4b0')
        grad.addColorStop(1, '#ffffea1c')
        ink.fillStyle = grad
        ink.beginPath()
        ink.arc(0, 0, r, 0, 7)
        ink.fill()
        for (let k = 0; k < 157; k++) {
          ink.rotate(2.4)
          const d = r * (0.53 + 0.47 * random())
          ink.strokeStyle = '#fff8dbb0'
          ink.lineWidth = 1.05
          ink.beginPath()
          ink.moveTo(0, 3)
          ink.lineTo(0, d)
          ink.stroke()
          ink.fillStyle = '#fffdf1ed'
          ink.beginPath()
          ink.ellipse(0, d, 2.76, 1.63, 0, 0, 7)
          ink.fill()
        }
      } else {
        ink.rotate(random() * 0.8 - 0.4)
        ink.scale(1, 0.51 + random() * 0.49)
        for (let k = 0; k < 18; k++) {
          ink.rotate(Math.PI / 9)
          ink.fillStyle = kind === 1 ? (k % 2 ? '#ffe58a' : '#ffbf22') : k % 2 ? '#fffdf4' : '#fff3d0'
          ink.beginPath()
          ink.ellipse(0, r * 0.62, r * 0.112, r * (0.43 + random() * 0.12), 0, 0, 7)
          ink.fill()
        }
        ink.beginPath()
        ink.arc(0, 0, r * 0.36, 0, 7)
        ink.fillStyle = kind === 1 ? '#c77c10' : '#efa823'
        ink.fill()
      }
      ink.restore()
    }
    ink.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 4
  return texture
}

export function makeMeadow(scene, { time, rider }) {
  let seed = 70231
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const p = new T.Vector3()
  function cover(site, count, material) {
    const anchors = [],
      details = []
    for (let i = 0; i < count; i++) {
      const x = (random() - 0.5) * 2 * site.width,
        z = (random() - 0.5) * 2 * site.depth
      const patch = noise(0.144 * x, 0.144 * z)
      let kind = 0
      if (site === glade) {
        if (Math.hypot(x / site.width, z / site.depth) > 0.97 + patch * 0.092) continue
        const weight = random() + patch * 0.31
        kind = weight < 0.25 ? 0 : weight < 0.29 ? 1 : weight < 0.92 ? 2 : 3
      } else {
        const dockPath = Math.hypot(
          x - T.MathUtils.clamp(x, -38, -5),
          z + 17 + T.MathUtils.smoothstep(x, -28, -5) * 12
        )
        if (dockPath < 1.4 + patch * 0.61 || (Math.abs(x + 5) < 3 && z < -27) || Math.hypot(x, z - 16) < 3.91)
          continue
      }
      fieldPoint(x, z, p, site)
      const size = (0.64 + random() * 0.49) * (0.8 + 0.23 * noise(x * 0.12, z * 0.16)) * (kind === 0 ? 0.72 : 1)
      anchors.push(p.x, p.y - 0.055, p.z, size)
      details.push(kind, random(), patch)
    }
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3))
    g.setAttribute('cluster', new T.InstancedBufferAttribute(new Float32Array(anchors), 4))
    g.setAttribute('variant', new T.InstancedBufferAttribute(new Float32Array(details), 3))
    g.setIndex([0, 1, 2, 2, 1, 3])
    g.instanceCount = anchors.length / 4
    g.boundingSphere = new T.Sphere(new T.Vector3().copy(site), 55)
    const mesh = new T.Mesh(g, material)
    scene.add(mesh)
    return mesh
  }
  const m = new T.ShaderMaterial({
    uniforms: { time, rider, atlas: { value: paintFlowers(random) } },
    side: T.DoubleSide,
    alphaToCoverage: true,
    vertexShader: `
      attribute vec4 cluster;
      attribute vec3 variant;
      uniform vec3 rider;
      uniform float time;
      varying vec2 coord;
      varying vec3 tint;
      varying float mist;
      void main(){
        vec3 p=cluster.xyz;
        float y=position.y;
        vec3 eye=cameraPosition-p;
        float dist=length(eye);
        vec3 side=normalize(vec3(eye.z,.001,-eye.x));
        vec3 above=normalize(cross(eye,side));
        vec3 up=mix(vec3(0.,1.,0.),above,.67*smoothstep(.26,.94,eye.y/dist));
        float wind=sin(time*1.52+p.x*.53-p.z*.31)+.49*sin(time*3.2+p.x*1.13+variant.y);
        vec2 away=p.xz-rider.xz;
        vec2 bend=away*(1.-smoothstep(.0,.99,length(away)));
        p+=cluster.w*(position.x*side*1.17+y*up);
        p.xz+=(bend*.54+vec2(.095*wind,.032*wind))*y;
        coord=vec2((variant.x+position.x+.5)*.25,y);
        float light=.70+.135*variant.y+.188*variant.z+.054*wind;
        tint=vec3(1.,.998,.93)*light*mix(.47,1.26,sqrt(y));
        mist=smoothstep(28.,225.,dist);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 coord;
      varying vec3 tint;
      varying float mist;
      void main(){
        vec4 c=texture2D(atlas,coord);
        if(c.a<.29)discard;
        vec3 color=mix(c.rgb*tint,vec3(.43,.53,.54),.42*mist);
        gl_FragColor=vec4(color,smoothstep(.29,.73,c.a));
      }`,
  })
  const grass = cover(meadow, 15600, m)
  const flowers = cover(glade, 41300, m)
  const seeds = new T.BufferGeometry(),
    locations = []
  for (let i = 0; i < 980; i++) {
    const a = random() * Math.PI * 2,
      r = 0.8 * Math.sqrt(random())
    fieldPoint(glade.width * r * Math.cos(a), glade.depth * r * Math.sin(a), p, glade)
    locations.push(p.x, p.y + random() * 3, p.z)
  }
  seeds.setAttribute('position', new T.Float32BufferAttribute(locations, 3))
  const drifting = new T.Points(
    seeds,
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float time; varying float fade;
      void main(){
        float f=fract(position.x*.71+position.z*.39+time*.105);
        vec3 p=position+vec3(7.*f, .25+1.56*f+.27*sin(time*1.3+position.z), sin(position.x+f*6.28));
        vec4 v=viewMatrix*vec4(p,1.);
        fade=sin(f*3.14)*(1.-smoothstep(12.,48.,-v.z));
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(62./max(1.,-v.z),1.,18.);
      }`,
      fragmentShader: `
      varying float fade;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float fan=exp(-22.*dot(q*vec2(.73,1.3),q*vec2(.73,1.3)));
        float tail=exp(-45.*abs(q.x+q.y*.42)) * step(0.,q.y);
        gl_FragColor=vec4(1.,.99,.91,(fan+tail)*fade);
      }`,
    })
  )
  scene.add(drifting)
  return () => {
    grass.visible = rider.value.distanceToSquared(meadow) < 235 ** 2
    flowers.visible = rider.value.distanceToSquared(glade) < 225 ** 2
    drifting.visible = rider.value.distanceToSquared(glade) < 88 ** 2
  }
}
