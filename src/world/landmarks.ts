import { makeAirship } from '../ferry/airship.ts'
import type { WorldUniforms } from './scenery.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { beds, stairs, greatSteps, tread, rise, stepCount } from './courtyard.ts'
import {
  type Site, assembly, mainHall, herbs, meadow, bridge, deckHeight, archZ, cliff, stele, trailLights, noise, ground,
} from './valley.ts'

const stone = 0xb7a891,
  dark = 0x534941,
  beams = 0x54291e,
  gold = 0xc38b46
const roofTile = 0x283038,
  red = 0x883925,
  paper = 0xf5b96e

// Reuse the mountain texture for weathering. Work in courtyard coordinates so
// paving, roof battens and timber grain follow the orientation of the building.
function architecture(stoneMap: T.IUniform<T.Texture>, rider: T.IUniform<T.Vector3>, atmosphere: T.Material['onBeforeCompile']) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (shader, renderer) => {
    atmosphere(shader, renderer)
    shader.uniforms.patina = stoneMap
    shader.uniforms.rider = rider
    const varying = 'varying vec3 localPoint,localFace,worldPoint; varying float surfaceType;\n'
    shader.vertexShader =
      varying +
      'attribute float kind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      localPoint=position;
      worldPoint=(modelMatrix*vec4(position,1.)).xyz;
      localFace=normal;
      surfaceType=kind;
    `
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D patina; uniform vec3 rider;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 delta=worldPoint-rider;
      if(dot(delta,delta)<100.){
        // Contact shadow on stone, steps and soil. Cut away only the foreground
        // that would otherwise hide the rider when turning against a wall.
        vec3 target=rider+vec3(0.,1.06,0.)-cameraPosition;
        vec3 view=worldPoint-cameraPosition;
        float t=dot(target,view)/max(.01,dot(target,target));
        if(dot(target,target)>1. && t<.94 && delta.y>.27){
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))));
          float radius=length(view-target*t);
          if(dot(target,target)<10. || radius<mix(.78,1.04,grain)*max(.25,t))discard;
        }
        vec2 shadow=vec2(delta.x+.16*delta.z,delta.z*.36);
        float ao=.71*exp(-dot(delta.xz,delta.xz)*9.)+.49*exp(-dot(shadow,shadow)*5.)*smoothstep(-.16,.35,delta.z);
        diffuseColor.rgb*=1.-ao*exp(-abs(delta.y)*2.6);
      }
      vec3 axis=abs(localFace);
      vec2 st=axis.y>.66?localPoint.xz:vec2(axis.x>axis.z?localPoint.z:localPoint.x,localPoint.y);
      float grit=texture2D(patina,st*.194).g;
      float coarse=texture2D(patina,st*.046).r;
      float close=1.-smoothstep(88.,250.,length(vViewPosition));
      diffuseColor.rgb*=.57+.93*grit+.64*coarse;
      if(surfaceType<-.5){
        totalEmissiveRadiance+=vec3(1.,.46,.096)*(.86*weather.z+.23*weather.y+.14*weather.w);
      }else if(surfaceType>.5&&surfaceType<1.5){
        vec2 cell=st*vec2(.65,1.22);
        cell.x+=.5*mod(floor(cell.y),2.);
        vec2 seam=abs(fract(cell)-.5);
        float mortar=smoothstep(.441,.499,max(seam.x,seam.y));
        diffuseColor.rgb*=.81+.21*coarse-.31*mortar*close;
      }else if(surfaceType>1.5&&surfaceType<2.5){
        float u=axis.x>axis.z?localPoint.z:localPoint.x;
        float flute=sin(17.*u);
        float overlap=fract(localPoint.y*4.3);
        diffuseColor.rgb*=1.1+close*(.55*flute-.36*overlap);
        diffuseColor.rgb+=vec3(.032,.037,.041)*pow(max(0.,flute),4.)*close;
      }else if(surfaceType>2.5&&surfaceType<3.5){
        diffuseColor.rgb*=.72+.63*texture2D(patina,st*vec2(1.18,.092)).r;
      }else if(surfaceType>6.5){
        vec2 uv=worldPoint.xz;
        float broken=texture2D(patina,uv*.78).r;
        float light=smoothstep(.36,.59,.41*broken+.77*grit+.24*coarse);
        float gully=min(abs(uv.x)-1.6,length(vec2(min(0.,uv.x),uv.y-${cliff.z + 5.55}))-.97);
        float moss=smoothstep(-.68,.23,gully+.48*(grit-.5));
        diffuseColor.rgb*=.37+1.15*grit+.45*broken;
        diffuseColor.rgb*=mix(vec3(.59,.73,.86),vec3(1.37,1.12,.85),light);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.55,.21),moss);
      }else if(surfaceType>5.5){
        // Offset the cross joints so adjacent deck planks never end together.
        float row=floor(st.y*2.94);
        vec2 uv=vec2(st.x*.222+row*.37,st.y*2.94);
        vec2 joint=abs(fract(uv)-.5);
        float board=fract(sin(dot(floor(uv),vec2(11.3,17.1)))*238.41);
        float grain=texture2D(patina,st*vec2(.105,2.25)+board).r;
        float varnish=.62+.28*board+.64*grain+.049*sin(st.y*103.+grain*11.);
        float seam=max(smoothstep(.494,.499,joint.x),smoothstep(.456,.5,joint.y));
        diffuseColor.rgb*=mix(1.,varnish*(1.-.72*seam),close);
        float inset=abs(abs(st.y)-1.82);
        float edge=1.-smoothstep(.018,.032,min(inset,abs(inset-.087)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.29,.064),edge*.62*close);
      }else if(surfaceType>4.5){
        vec2 straw=localPoint.xz*vec2(3.7,.27);
        float fibers=texture2D(patina,straw).r;
        float fringe=fract(6.3*localPoint.y+fibers*.7);
        diffuseColor.rgb*=(.32+1.18*fibers+.22*fringe)*vec3(1.,.91,.71);
      }else if(surfaceType>3.5){
        diffuseColor.rgb*=.69+.51*texture2D(patina,st*vec2(.17,.43)).r;
      }
    `
      )
  }
  return material
}

// Merge static details by site. The garden and the hilltop each cull as a unit.
export function makeLandmarks(
  scene: T.Scene, stoneMap: T.IUniform<T.Texture>, rider: T.IUniform<T.Vector3>, time = { value: 0 },
  silkMap: T.Texture, atmosphere: T.Material['onBeforeCompile']
) {
  const material = architecture(stoneMap, rider, atmosphere)
  const pieces: T.BufferGeometry[] = []
  const cube = new T.BoxGeometry().toNonIndexed()
  function paint(geo: T.BufferGeometry, color: number, surface?: number) {
    const shade = new T.Color(color)
    const values = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) shade.toArray(values, i)
    const kind =
      color === 0xffb65d || color === 0xffcb71
        ? -1
        : color === 0x9e6039
        ? 6
        : [stone, 0x9b8a70, 0x978c7e, 0xc1b18a].includes(color)
        ? 1
        : color === roofTile
        ? 2
        : color === 0xad8045
        ? 5
        : [beams, red].includes(color)
        ? 3
        : color === 0x795636
        ? 4
        : 0
    geo.setAttribute('kind', new T.BufferAttribute(new Float32Array(values.length / 3).fill(surface ?? kind), 1))
    geo.setAttribute('color', new T.BufferAttribute(values, 3))
    geo.deleteAttribute('uv')
    pieces.push(geo)
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle = 0) {
    paint(cube.clone().scale(w, h, d).rotateY(angle).translate(x, y, z), color)
  }
  function line(points: T.Vector3[], r: number, color: number) {
    const path = new T.CatmullRomCurve3(points)
    paint(new T.TubeGeometry(path, points.length - 1, r, 5, false).toNonIndexed(), color)
  }
  function finish(site?: Site) {
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    if (site) {
      mesh.position.set(site.x, site.y, site.z)
      mesh.rotation.y = site.angle
    }
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    for (const piece of pieces) piece.dispose()
    pieces.length = 0
    return mesh
  }
  // A long ridge with four sloped faces, a dipped eave and raised hips.
  function roof(x: number, y: number, z: number, w: number, d: number, h: number, straw = false) {
    const ridge = Math.max(0, (w - d) * 0.48)
    const lift = straw ? 0.06 : Math.min(h * 0.48, 1.65)
    for (const sign of [-1, 1])
      for (const front of [true, false]) {
        const columns = 2 * Math.ceil((front ? w : d) * 0.93)
        const rows = 6
        const geo = new T.PlaneGeometry(1, 1, columns, rows)
        const pos = geo.attributes.position
        const rim = [],
          hip = []
        for (let i = 0; i < pos.count; i++) {
          const j = i % (columns + 1)
          const u = (j / columns) * 2 - 1,
            v = Math.floor(i / (columns + 1)) / rows
          const a = w * 0.5 * (1 - v) + ridge * v,
            b = d * 0.5 * (1 - v)
          const height =
            y + h * (0.3 * v + 0.7 * v * v) + lift * Math.abs(u) ** 5 * (1 - v) + (j % 2) * 0.075 * (1 - v)
          pos.setXYZ(i, x + sign * (front ? u * a : a), height, z + sign * (front ? b : -u * b))
          if (!v && !(j % 2)) rim.push(new T.Vector3().fromBufferAttribute(pos, i))
          if (front && (j === 0 || j === columns)) hip.push(new T.Vector3().fromBufferAttribute(pos, i))
        }
        geo.computeVertexNormals()
        paint(geo.toNonIndexed(), straw ? 0xad8045 : roofTile)
        geo.dispose()
        line(rim, Math.min(0.18, h * 0.065), straw ? beams : 0x654431)
        if (front && !straw) {
          for (const k of [0, 1])
            line(
              hip.filter((_, i) => i % 2 === k),
              0.115,
              gold
            )
        }
      }
    if (ridge > 0.1) {
      box(x, y + h + 0.07, z, 2 * ridge + 0.6, 0.29, 0.29, straw ? beams : gold)
      if (!straw)
        for (const s of [-1, 1]) {
          for (let i = 0; i < 5; i++)
            box(x + (ridge + i * 0.14) * s, y + h + 0.19 + i * i * 0.052, z, 0.42 - i * 0.038, 0.42, 0.32, gold)
        }
    }
  }
  function lantern(x: number, y: number, z: number, size: number) {
    box(x, y + size * 0.38, z, 0.33 * size, 0.76 * size, 0.33 * size, dark)
    box(x, y + size * 0.77, z, 0.78 * size, 0.13 * size, 0.78 * size, beams)
    box(x, y + size * 1.04, z, 0.56 * size, 0.46 * size, 0.56 * size, 0xffcb71)
    box(x, y + size * 1.35, z, 0.89 * size, 0.16 * size, 0.89 * size, roofTile)
    box(x, y + size * 1.51, z, 0.29 * size, 0.28 * size, 0.29 * size, gold)
  }
  function gallery(x: number, z: number, w: number, y: number) {
    box(x, y + 0.2, z, w, 0.4, 4.8, stone)
    for (let i = 0; i <= 6; i++)
      for (const side of [-1, 1]) {
        const u = x + w * (i / 6 - 0.5) * 0.94
        box(u, y + 2.38, z + side * 1.79, 0.32, 4, 0.32, red)
        box(u, y + 4.21, z + side * 1.79, 0.68, 0.46, 0.62, gold)
      }
    box(x, y + 4.51, z, w, 0.6, 4.2, beams)
    roof(x, y + 4.8, z, w + 2.2, 6.84, 2.14)
  }
  // Three stone terraces looking out towards the lake.
  box(0, -0.41, 0, 61, 1.36, 59, stone)
  box(0, 1.64, -5, 58, 2.86, 41, 0x9b8a70)
  box(0, 3.1, -5, 58.8, 0.43, 41.8, stone)
  box(0, 4.82, -9, 45, 3.16, 29, 0x978c7e)
  box(0, 6.38, -9, 46, 0.39, 29.6, stone)
  for (const { z, y, width, depth, tread, rise, thickness } of stairs) {
    for (let i = 0; i < 14; i++) box(0, y + rise * i, z - tread * i, width, thickness, depth, stone)
  }
  for (const s of [-1, 1]) {
    gallery(s * 18.4, 12, 20, 3.31)
    for (const z of [-19, 1]) {
      const x = 25.6 * s
      box(x, 6.18, z, 5.3, 5.7, 5.3, beams)
      box(x, 7.4, z, 5.5, 1.83, 5.5, paper)
      roof(x, 8.68, z, 8, 8, 3)
      roof(x, 10.67, z, 6.1, 6.1, 3)
    }
    for (const z of [15.12, 28.95]) {
      const y = z > 22 ? 0.26 : 3.32
      for (let j = 0; j <= 10; j++) box(s * (6.7 + j * 2.2), y + 0.65, z, 0.36, 1.3, 0.36, stone)
      box(s * 17.7, y + 0.86, z, 22.2, 0.24, 0.26, stone)
    }
    for (const x of [7.3, 19.6, 28.2]) {
      lantern(x * s, 0.28, 24.75, 1.82)
      lantern(x * s, 3.32, 14.55, 1.38)
    }
    for (let i = 0; i < 16; i++) box(30 * s, 0.85, -28 + 3.74 * i, 0.32, 1.3, 0.32, stone)
    box(30 * s, 1.15, 0, 0.29, 0.21, 56, stone)
  }
  for (const r of [2.4, 3.85, 4.13]) {
    paint(
      new T.RingGeometry(r, r + 0.14, 48)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.284, 25.15)
        .toNonIndexed(),
      gold
    )
  }
  function wing(y: number, w: number, d: number, h: number, cap: number, z = -9, doors = y < 10) {
    box(0, y + 0.31, z, w + 0.4, 0.62, d + 0.6, dark)
    box(0, y + h * 0.5, z, w - 3, h, d - 3, beams)
    for (const s of [-1, 1]) {
      for (let i = -5; i <= 5; i++) {
        const x = i * w * 0.094
        box(x, y + h * 0.5, z + s * (d * 0.5 - 0.27), 0.53, h, 0.53, red)
        box(x, y + 0.61, z + s * (d * 0.5 - 0.27), 0.83, 0.67, 0.83, stone)
        box(x, y + h - 0.83, z + s * (d * 0.5 - 0.27), 1.2, 0.68, 1.38, gold)
        if (i < 5) {
          const center = x + w * 0.047
          const door = doors && s > 0 && Math.abs(center) < w * 0.105
          if (door) {
            box(center, y + h * 0.43, z + s * (d * 0.5 - 1.39), w * 0.093, h * 0.84, 0.23, red)
            for (let j = 0; j < 4; j++)
              box(center, y + 1 + j * h * 0.18, z + s * (d * 0.5 - 1.2), w * 0.093, 0.14, 0.16, gold)
            continue
          }
          box(center, y + h * 0.51, z + s * (d * 0.5 - 1.44), w * 0.082, h * 0.62, 0.14, paper)
          for (let k = -1; k <= 1; k++)
            box(center, y + h * (0.52 + k * 0.21), z + s * (d * 0.5 - 1.32), w * 0.092, 0.126, 0.12, beams)
          for (let j = -2; j <= 2; j++)
            box(center + w * 0.014 * j, y + h * 0.51, z + s * (d * 0.5 - 1.33), 0.086, h * 0.65, 0.08, beams)
        }
      }
      for (let i = -2; i <= 2; i++) {
        box(s * (w * 0.5 - 1), y + h * 0.5, z + i * d * 0.18, 0.49, h, 0.49, red)
        box(s * (w * 0.5 - 1.43), y + h * 0.51, z + i * d * 0.16, 0.12, h * 0.56, d * 0.135, paper)
      }
    }
    for (const side of [-1, 1]) {
      for (let i = -10; i <= 10; i++) {
        const x = i * w * 0.047
        box(x, y + h - 0.33, z + side * (d * 0.5 + 0.29), 0.34, 0.36, 1.82, 0x68422e)
        box(x, y + h - 0.47, z + side * (d * 0.5 + 0.76), 0.38, 0.22, 0.39, gold)
      }
      for (let i = -4; i <= 4; i += 2) {
        const x = i * w * 0.094
        if (i === 0) continue
        const pz = z + side * (d * 0.5 + 1.17)
        box(x, y + h - 0.58, pz, 0.05, 1.16, 0.05, beams)
        paint(
          new T.SphereGeometry(0.44, 10, 7)
            .scale(1, 1.41, 1)
            .translate(x, y + h - 1.42, pz)
            .toNonIndexed(),
          0xd75c1e
        )
        for (const dy of [-0.86, -1.98]) box(x, y + h + dy, pz, 0.46, 0.12, 0.46, gold)
        box(x, y + h - 2.37, pz, 0.077, 0.78, 0.077, red)
      }
    }
    box(0, y + h - 0.31, z, w + 0.55, 0.77, d + 0.9, beams)
    box(0, y + h + 0.08, z, w + 0.85, 0.14, d + 1.2, gold)
    roof(0, y + h + 0.24, z, w + 5, d + 4, cap)
  }
  wing(6.58, 38, 20, 7.1, 4.2)
  wing(14.76, 31, 15.5, 5.75, 3.83)
  wing(21.4, 26, 13, 4.62, 5.24)
  const hall = finish(assembly)

  // Mountain sanctuary. A broad ceremonial axis runs from the ferry gate
  // up three separate flights of steps to the doors of the great hall.
  box(0, -0.54, 0, 160, 1.62, 136, stone)
  box(0, -0.076, 69.65, 7.8, 0.692, 4.7, stone)
  for (let i = 0; i < greatSteps.length; i++) {
    const edge = greatSteps[i]
    const end = edge - stepCount * tread
    const top = 0.27 + rise * stepCount * (i + 1)
    const width = 116 - 4 * i
    box(0, top - 1.84, (end - 60) / 2, width, 3.68, end + 60, 0x978c7e)
    box(0, top - 0.22, (end - 60) / 2, width + 0.8, 0.44, end + 60, stone)
    for (let j = 0; j < stepCount; j++) {
      const z = edge - (j + 0.5) * tread,
        y = top - (stepCount - 1 - j) * rise
      box(0, y - 0.13, z, 22.5, 0.26, tread + 0.012, stone)
      for (const side of [-1, 1]) {
        box(11.87 * side, y - 0.83, z, 1.29, 2.95, tread + 0.016, 0x9b8a70)
        box(11.87 * side, y + 0.68, z, 1.42, 0.116, tread + 0.03, gold)
      }
    }
    for (const side of [-1, 1]) {
      lantern(12.45 * side, top, end - 0.7, 2.53)
      for (let j = 0; j < 13; j++) {
        const x = side * (14 + j * 3.2)
        box(x, top + 0.86, end - 0.5, 0.46, 1.72, 0.46, stone)
        box(x, top + 1.74, end - 0.5, 0.64, 0.24, 0.64, gold)
      }
      box(side * 33, top + 1.22, end - 0.5, 39, 0.32, 0.34, stone)
    }
  }
  for (const side of [-1, 1]) {
    for (const x of [17, 43])
      for (const z of [51, 62]) {
        const u = side * x
        const h = x === 17 ? 6.4 : 4.7
        box(u, 0.87, z, 2.24, 1.2, 2.24, stone)
        paint(new T.CylinderGeometry(0.49, 0.8, h, 12).translate(u, 1.47 + h / 2, z).toNonIndexed(), red)
        for (const y of [1.61, 2.02, h + 0.63, h + 1.06]) box(u, y, z, 1.53, 0.18, 1.53, gold)
        lantern(u, h + 1.24, z, 1.14)
      }
    const x = side * 65
    gallery(x, -26, 22, 2.6)
    for (const z of [27, -6]) {
      box(x, 2.46, z, 19, 4.4, 19, stone)
      for (let i = 0; i < 3; i++) {
        const w = 17 - 3 * i,
          y = 4.66 + i * 6.2
        box(x, y + 3, z, w - 1, 6, w - 1, beams)
        for (let j = -2; j <= 2; j++) {
          const u = x + (j * (w - 1)) / 4
          box(u, y + 3, z + w / 2, 0.56, 6, 0.56, red)
          if (j < 2) box(u + (w - 1) / 8, y + 3.2, z + w / 2 - 0.42, (w - 1) / 4 - 0.45, 3.8, 0.17, paper)
        }
        box(x, y + 5.8, z, w + 1, 0.56, w + 1, gold)
        roof(x, y + 6, z, w + 6, w + 6, i === 2 ? 7 : 4)
      }
    }
    for (let j = 0; j <= 24; j++) {
      const u = side * (5 + j * 3.07)
      box(u, 1.08, 67, 0.42, 1.62, 0.42, stone)
      box(u, 1.94, 67, 0.56, 0.2, 0.56, gold)
    }
    box(side * 42, 1.43, 67, 74, 0.34, 0.37, stone)
    for (const x of [3.1, 14.7]) box(side * x, 0.286, 55, 0.21, 0.032, 25, gold)
  }
  for (const r of [5.6, 6.14, 8.24])
    paint(
      new T.RingGeometry(r, r + 0.16, 96)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.31, 55)
        .toNonIndexed(),
      gold
    )
  wing(10.83, 88, 43, 14.8, 8.6, -18, true)
  wing(28.1, 73, 35, 11.6, 7.5, -18)
  wing(41.8, 59, 29, 9.8, 7.2, -18)
  wing(53.7, 48, 24, 8.36, 9.3, -18)
  // Double gates, bosses, and flanking vermilion standards.
  for (const sign of [-1, 1]) {
    box(sign * 8.53, 17.44, 3.2, 0.79, 13.2, 1, red)
    box(sign * 0.14, 16.7, 2.54, 0.22, 11.8, 0.27, gold)
    for (let row = 0; row < 7; row++)
      for (let j = 0; j < 6; j++) {
        const x = sign * (1 + j * 1.26)
        paint(new T.SphereGeometry(0.114, 6, 4).translate(x, 12.6 + row * 1.32, 2.32).toNonIndexed(), gold)
      }
    paint(new T.TorusGeometry(0.48, 0.08, 7, 24).translate(sign * 1.09, 14.19, 2.59).toNonIndexed(), gold)
    for (const x of [18, 35]) {
      const u = x * sign
      box(u, 18.13, 4.12, 2.6, 12.24, 0.085, 0x922b1b)
      for (const v of [-1.14, 1.14]) box(u + v, 18.13, 4.18, 0.075, 12.24, 0.05, gold)
      for (const y of [12.38, 12.77, 23.31]) box(u, y, 4.18, 2.55, 0.12, 0.05, gold)
      for (const r of [0.66, 0.86])
        paint(new T.TorusGeometry(r, 0.059, 5, 28).translate(u, 20.9, 4.23).toNonIndexed(), gold)
    }
  }
  const palace = finish(mainHall)

  // Channels divide the herb beds around a pair of bamboo cottages.
  box(0, 0.02, 0, 41, 0.19, 37, 0x795636)
  for (const s of [-1, 1]) {
    for (const z of [-18.4, 18.4]) box(s * 12, 0.96, z, 17, 1.92, 0.41, 0xc1b18a)
    box(s * 20.4, 0.96, 0, 0.4, 1.92, 37, 0xc1b18a)
    box(s * 20.4, 2, 0, 0.9, 0.32, 37.9, roofTile)
    for (const z of [-18.4, 18.4]) box(s * 12, 2, z, 17, 0.32, 0.88, roofTile)
    box(s * 2.94, 2.22, 18.35, 0.4, 4.4, 0.43, beams)
    for (let j = -3; j <= 3; j++) box(s * 4 + j, 1.5, 0.27, 0.15, 3, 0.14, beams)
    roof(s * 4, 2.62, -2.5, 9.32, 7.7, 2.8, true)
    lantern(s * 3.7, 0.19, 17, 1.21)
  }
  box(0, 1, -18.4, 7, 2, 0.41, 0xc1b18a)
  box(0, 2, -18.4, 7.4, 0.32, 0.88, roofTile)
  box(0, 4.01, 18.35, 7, 0.63, 0.5, beams)
  roof(0, 4.4, 18.35, 9.55, 4.12, 1.66)
  for (const x of [-13.18, -6.87, 0, 6.87, 13.18]) box(x, 0.132, 0, 0.52, 0.035, 35, 0x517977)
  for (const z of [-9.975, 9.975]) box(0, 0.143, z, 38, 0.038, 0.64, 0x486773)
  for (let i = 0; i < 12; i++) box(0, 0.226, 1.24 + i * 1.45, 1.76, 0.16, 1.33, stone)
  for (const side of [-1, 1]) {
    const u = 4 * side
    box(u, 1.37, -2.5, 7.21, 2.54, 5.3, 0x885c36)
    for (let i = -23; i <= 23; i++) {
      box(u + i * 0.151, 1.38, 0.17, 0.125, 2.54, 0.055, i % 3 ? 0xa47c51 : 0x966e45)
    }
    box(u, 2.42, 0.35, 7.49, 0.28, 0.32, beams)
    box(u, 0.36, 0.29, 7.36, 0.46, 0.22, dark)
    for (const k of [-1, 1]) {
      const x = u + k * 2.92
      box(x, 2.38, 0.92, 0.043, 0.85, 0.043, beams)
      paint(
        new T.SphereGeometry(0.17, 12, 8).scale(1, 1.46, 1).translate(x, 2.09, 0.92).toNonIndexed(),
        0xf39240
      )
      for (const y of [1.88, 2.3]) box(x, y, 0.92, 0.19, 0.06, 0.19, beams)
      box(x, 1.72, 0.92, 0.032, 0.29, 0.032, red)
    }
    for (let j = -4; j <= 4; j++) box(u + j * 0.151, 1.35, 0.39, 0.134, 2.05, 0.062, j ? 0x69372a : beams)
    for (const y of [0.5, 1.1, 2.19]) box(u, y, 0.43, 1.47, 0.086, 0.1, beams)
    box(4 * side, 1.35, 0.26, 1.48, 2.34, 0.22, beams)
    for (const d of [-2.28, 2.28]) {
      box(4 * side + d, 1.73, 0.26, 1.36, 1.13, 0.18, paper)
      for (let i = -4; i <= 4; i++) box(u + d + i * 0.164, 1.73, 0.39, 0.039, 1.17, 0.05, beams)
      for (let i = -2; i <= 2; i++) box(u + d, 1.73 + i * 0.271, 0.39, 1.4, 0.046, 0.08, beams)
      box(u + d, 1.09, 0.39, 1.65, 0.115, 0.26, beams)
    }
  }
  for (const { x, z } of beds) {
    box(x, 0.34, z, 5.36, 0.43, 5.48, 0x543826)
    box(x, 0.52, z, 5.24, 0.11, 5.35, 0x354628)
    for (const side of [-1, 1]) {
      box(x + side * 2.64, 0.55, z, 0.087, 0.18, 5.43, 0x896349)
      box(x, 0.55, z + side * 2.68, 5.36, 0.18, 0.087, 0x896349)
    }
  }
  const garden = finish(herbs)
  const start = bridge.west + 8,
    end = bridge.east - 7,
    length = end - start
  for (let i = 0; i < 110; i++) {
    const x = start + (length * (i + 0.5)) / 110
    box(x, deckHeight(x) - 0.15, bridge.z, length / 110 - 0.024, 0.31, 3.85, i % 3 === 0 ? 0x743f27 : 0x91512d)
  }
  for (const s of [-1, 1]) {
    const z = bridge.z + 1.77 * s
    const cable = []
    for (let i = 0; i <= 26; i++) {
      const x = start + (length * i) / 26,
        y = deckHeight(x)
      const h = 1.44 + 3.5 * ((2 * i) / 26 - 1) ** 4
      box(x, y + 0.5 * h, z, 0.18, h, 0.18, beams)
      cable.push(new T.Vector3(x, y + h, z))
    }
    line(cable, 0.1, beams)
    line(
      cable.map((p) => new T.Vector3(p.x, deckHeight(p.x) + 0.86, p.z)),
      0.084,
      gold
    )
    line(
      cable.map((p) => new T.Vector3(p.x, deckHeight(p.x) - 0.31, p.z)),
      0.16,
      beams
    )
  }
  finish()
  for (const radius of [2.86, 3.4, 3.58]) {
    paint(
      new T.RingGeometry(radius, radius + 0.087, 80)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.048, 16)
        .toNonIndexed(),
      gold
    )
  }
  paint(new T.CylinderGeometry(3.85, 3.89, 0.12, 80).translate(0, -0.024, 16).toNonIndexed(), stone)
  box(-5, -0.22, -32, 6, 0.76, 9, stone)
  for (const sign of [-1, 1]) {
    for (const z of [-34.6, -29.5]) lantern(-5 + sign * 2.68, 0.16, z, 1.46)
    box(-5 + sign * 2.69, 0.21, -32, 0.21, 0.41, 6, gold)
  }
  finish(meadow)
  // A low line of dressed stone follows the shore, leaving the centre open.
  function beacon(x: number, z: number) {
    const base = ground(x, z) - 0.06
    function tier(y: number, top: number, bottom: number, height: number, color: number, sides = 8) {
      paint(new T.CylinderGeometry(top, bottom, height, sides).rotateY(Math.PI / sides)
        .translate(x, base + y, z).toNonIndexed(), color)
    }
    tier(0.13, 0.35, 0.42, 0.26, 0x665e50)
    tier(0.32, 0.19, 0.34, 0.14, 0x94887a)
    tier(0.54, 0.17, 0.2, 0.33, 0x625947)
    tier(0.74, 0.38, 0.17, 0.14, 0x8a7d69)
    tier(0.83, 0.4, 0.4, 0.07, dark)
    tier(0.88, 0.328, 0.328, 0.04, gold)
    tier(1.07, 0.265, 0.265, 0.36, 0xffcb71)
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4
      box(x + 0.26 * Math.cos(a), base + 1.08, z + 0.26 * Math.sin(a), 0.034, 0.44, 0.034, beams, -a)
    }
    tier(1.29, 0.41, 0.41, 0.08, dark)
    tier(1.38, 0.22, 0.51, 0.12, roofTile)
    tier(1.52, 0.079, 0.22, 0.16, roofTile)
    tier(1.64, 0.05, 0.095, 0.089, gold)
  }
  for (const [x, back] of trailLights) beacon(x, cliff.z + back)
  const { y, z } = cliff
  // Split each course at a different point. Bevels catch the low morning
  // light, and conform every corner to the same triangles used by walking.
  const paving = [0x777566, 0x8d8474, 0x79776e, 0x8b8879, 0x686760]
  function slab(x: number, back: number, w: number, d: number) {
    const a = w / 2 - 0.053, b = d / 2 - 0.045
    const cut = 0.139 + 0.115 * noise(x, back)
    const corners = [
      [-a + cut, -b], [a - 0.08, -b], [a, -b + cut], [a, b - 0.08],
      [a - cut, b], [-a + 0.07, b], [-a, b - cut], [-a, -b + 0.07],
    ]
    const outline = new T.Shape(corners.map(([u, v]) => new T.Vector2(
      u + 0.033 * noise(x + u, back + v), v + 0.036 * noise(x - u, back - v))))
    const tile = new T.ExtrudeGeometry(outline, {
      depth: 0.1, bevelThickness: 0.026, bevelSize: 0.031, bevelSegments: 1,
    }).rotateX(-Math.PI / 2).rotateY(0.017 * noise(back, x))
    tile.translate(x, -0.071 + 0.019 * noise(x + 17, back), z + back)
    const p = tile.attributes.position
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + ground(p.getX(i), p.getZ(i)))
    }
    tile.computeVertexNormals()
    paint(tile, paving[Math.round(2 + 2 * noise(x * 3, back * 4))], 7)
  }
  for (let i = 0; i < 32; i++) {
    const back = 0.55 + i * 0.864
    const split = 0.62 * noise(12, i) + (i % 2 ? 0.22 : -0.22)
    const edge = 1.72 + 0.14 * noise(41, i)
    slab((split - edge) / 2, back, edge + split, 0.86)
    slab((split + edge) / 2, back, edge - split, 0.86)
  }
  for (let i = 0; i < 16; i++) {
    slab(2.45 + i * 1.02, 5.56 + 0.21 * noise(1, i * 0.4), 1, 1.97 + 0.24 * noise(9, i))
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 4; i++) {
      const u = 3.55 + i * 2.92, x = sign * u
      const base = ground(x, z + 0.94)
      box(x, base + 0.37, z + 0.94, 0.26, 0.99, 0.26, 0x706756)
      box(x, base + 0.76, z + 0.94, 0.33, 0.08, 0.33, 0x473a30)
      box(x, base + 0.91, z + 0.94, 0.31, 0.12, 0.31, 0x9b8569)
      if (!i) continue
      const previous = ground(x - sign * 2.92, z + 0.94)
      for (const h of [0.44, 0.7]) {
        line(Array.from({ length: 9 }, (_, j) => new T.Vector3(
          x - sign * 2.92 * j / 8,
          T.MathUtils.lerp(base, previous, j / 8) + h - 0.175 * Math.sin(Math.PI * j / 8),
          z + 0.94)), 0.028, 0x423425)
      }
    }
  }

  // Three bays mark the mountain pass behind the overlook.
  for (const sign of [-1, 1]) {
    for (const [u, h] of [[3.36, 6.3], [6.8, 4.55]]) {
      const x = u * sign
      box(x, y + 0.25, archZ, 1.03, 0.66, 1.26, 0x74695a)
      box(x, y + 0.68, archZ, 0.83, 0.23, 1.03, 0xa49a85)
      paint(new T.CylinderGeometry(0.275, 0.34, h, 12).translate(x, y + h * 0.5, archZ).toNonIndexed(), red)
      for (const v of [0.88, 1.12, h - 1.55, h - 0.89]) {
        paint(new T.CylinderGeometry(0.35, 0.36, 0.079, 12).translate(x, y + v, archZ).toNonIndexed(), gold)
      }
      for (let i = 0; i < 4; i++) {
        const w = 0.86 + i * 0.43
        box(x, y + h - 0.65 + 0.175 * i, archZ, w, 0.17, w * 0.52, i % 2 ? beams : 0x36514c)
        box(x, y + h - 0.56 + 0.175 * i, archZ, w * 0.42, 0.11, w, i % 2 ? 0x4d3224 : 0xa57943)
      }
    }
    box(sign * 5.15, y + 4.05, archZ, 4.95, 0.58, 0.6, beams)
    roof(sign * 5.3, y + 4.66, archZ, 5.9, 3.8, 1.51)
    for (const side of [-1, 1]) {
      const x = sign * 2.42, v = archZ + side * 0.72
      box(x, y + 4.88, v, 0.045, 1.65, 0.045, beams)
      paint(new T.SphereGeometry(0.298, 12, 9).scale(1, 1.45, 1).translate(x, y + 4.02, v).toNonIndexed(), 0xffb65d)
      for (const level of [3.62, 4.42]) box(x, y + level, v, 0.29, 0.074, 0.29, gold)
      box(x, y + 3.39, v, 0.061, 0.46, 0.061, red)
    }
  }
  for (const h of [4.77, 5.92]) {
    box(0, y + h, archZ, 8.52, 0.39, 0.8, beams)
    box(0, y + h + 0.2, archZ, 8.68, 0.065, 0.86, gold)
  }
  for (let i = -10; i <= 10; i++) {
    box(i * 0.27, y + 5.35, archZ, 0.12, 0.82, 0.22, 0x37625c)
    box(i * 0.42, y + 6.29, archZ, 0.195, 0.18, 3.4, beams)
  }
  roof(0, y + 6.38, archZ, 10.4, 4.82, 2.25)
  finish()
  const sail = makeAirship({ box, paint, line, roof, finish }, time, silkMap)
  cube.dispose()
  return { hall, palace, garden, sail }
}

export function inscription(parent: T.Object3D, name: string, y: number, z: number, w: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ink = canvas.getContext('2d')!
  ink.fillStyle = '#232021'
  ink.fillRect(0, 0, 512, 128)
  ink.strokeStyle = '#c99f63'
  ink.lineWidth = 6
  ink.strokeRect(5, 5, 502, 118)
  ink.fillStyle = '#f5d08c'
  ink.font = 'bold 90px STKaiti, KaiTi, serif'
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.fillText(name, 256, 69)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sign = new T.Mesh(new T.PlaneGeometry(w, w / 4), new T.MeshBasicMaterial({ map }))
  sign.position.set(0, y, z)
  parent.add(sign)
}

// Sample the brush strokes once, while building the mesh. The lettering is
// cut into the rock itself, so the lips and recesses occlude at grazing angles.
export function valleyStele(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const cols = 144, rows = 306, back = 16
  const canvas = document.createElement('canvas')
  canvas.width = cols + 1
  canvas.height = rows + 1
  const ink = canvas.getContext('2d')!
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.font = '74px STKaiti,KaiTi,"Kaiti SC",serif'
  ink.lineWidth = 0.86
  for (const [i, glyph] of Array.from('黄枫谷').entries()) {
    ink.save()
    ink.translate(cols / 2 + [1, -2, 1][i], 76 + i * 71)
    ink.rotate([-0.06, -0.025, -0.09][i])
    ink.fillText(glyph, 0, 0)
    ink.strokeText(glyph, 0, 0)
    ink.restore()
  }
  const mask = ink.getImageData(0, 0, canvas.width, canvas.height).data
  const stride = cols + back
  const positions = new Float32Array((stride * (rows + 1) + 2) * 3)
  const cuts = new Float32Array(positions.length / 3)
  const { smoothstep } = T.MathUtils
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    const y = (stele.height + 0.23) * t - 0.23
    const left = 1.76 - 0.49 * t + 0.26 * noise(13, y * 0.88) + 0.074 * noise(19, y * 5)
    const right = 1.74 - 0.57 * t + 0.17 * noise(39, y) + 0.072 * noise(51, y * 3.9)
    for (let i = 0; i < stride; i++) {
      const index = j * stride + i
      const angle = Math.PI * (i - cols) / back
      const front = i <= cols
      const u = front ? i / cols * 2 - 1 : Math.cos(angle)
      const shoulder = smoothstep(Math.abs(u), 0.57, 1)
      const x = u * (1.18 + shoulder * ((u < 0 ? left : right) - 1.18)) - 0.105 * t
      const crest = smoothstep(t, 0.79, 1)
      const height = y - crest * (0.66 * Math.abs(u + 0.21) + 0.153 * noise(u * 5, 15) + 0.065 * noise(u * 19, 1))
      const vein = noise(x * 3 - y * 0.62, y * 1.5)
      const breakage = 0.15 * vein + 0.072 * noise(x * 7.4, y * 5.4) + 0.022 * noise(x * 29, y * 20)
      const cut = front ? mask[((rows - j) * (cols + 1) + i) * 4 + 3] / 255 : 0
      const wear = 0.14 + 0.82 * shoulder + 0.64 * crest + 0.75 * (1 - smoothstep(t, 0, 0.16))
      const depth = front ? 0.79 - 0.19 * t - shoulder * 0.62 - crest * 0.25 - cut * 0.045
        : 0.17 - 0.19 * t - crest * 0.25 - 1.12 * Math.sin(angle)
      positions.set([x, height, depth + breakage * (front ? wear : 1)], index * 3)
      cuts[index] = cut
    }
  }
  const cap = cuts.length - 2
  positions.set([0, -0.23, 0, -0.3, stele.height - 0.08, -0.16], 3 * cap)
  // Distant passes use a coarser index buffer over the very same vertices.
  const position = new T.BufferAttribute(positions, 3), cut = new T.BufferAttribute(cuts, 1)
  function surface(stepX: number, stepY: number) {
    const indices = new Uint16Array(6 * (stride / stepX) * (rows / stepY + 1))
    let k = 0
    for (let i = 0; i < stride; i += stepX) {
      const next = (i + stepX) % stride, up = stepY * stride
      for (let row = 0; row < rows; row += stepY) {
        const a = row * stride + i, b = row * stride + next
        indices.set([a, b, a + up, b, b + up, a + up], k)
        k += 6
      }
      indices.set([cap, next, i, cap + 1, i + rows * stride, next + rows * stride], k)
      k += 6
    }
    const rock = new T.BufferGeometry()
    rock.setIndex(new T.BufferAttribute(indices, 1))
    rock.setAttribute('position', position)
    rock.setAttribute('cut', cut)
    rock.computeVertexNormals()
    return rock
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float cut;
      varying vec3 p,n,v;
      varying float depth;
      void main(){
        v=position;
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        depth=cut;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: common + `
      uniform sampler2D stone,crevices;
      varying vec3 n,v;
      varying float depth;
      void main(){
        vec2 uv=vec2(v.x+.72*v.z,v.y+.21*v.x);
        vec3 grain=texture2D(stone,uv*.27).rgb;
        float chip=texture2D(stone,uv*1.37).g;
        vec2 bevel=texture2D(crevices,uv*.43).rg-.5;
        vec3 face=normalize(n+vec3(bevel,.0)*.66);
        vec3 eye=normalize(cameraPosition-p);
        float up=max(face.y,0.);
        float sunlit=max(dot(face,sun),0.);
        float side=max(0.,dot(face,normalize(vec3(.87,.68,-.08))));
        float lichen=smoothstep(.51,.79,.49*chip+.57*grain.g+.36*up+.29*(1.-smoothstep(.2,1.47,v.y)));
        vec3 slate=mix(vec3(.18,.216,.232),vec3(.43,.41,.34),grain.r);
        slate=mix(slate,vec3(.275,.313,.123),lichen);
        slate*=.36+grain.g*.93+chip*.62;
        vec3 light=vec3(.72,.825,.94)+vec3(.97,.76,.46)*(side*.56+up*.43+1.43*sunlit);
        vec3 color=slate*light;
        color+=vec3(.58,.43,.27)*pow(1.-max(0.,dot(face,eye)),3.)*(.12+sunlit);
        // Dark walls, worn gilding in the cuts and a small glint on the lip.
        float gold=smoothstep(.48,.96,depth);
        color*=1.-.79*smoothstep(.045,.44,depth);
        vec3 inlay=mix(vec3(.44,.22,.098),vec3(1.,.82,.49),smoothstep(.12,.66,chip*.56+grain.g*.56));
        color=mix(color,inlay*(.87+.38*side+.18*up),gold);
        color*=.38+.62*smoothstep(0.,.95,v.y);
        gl_FragColor=vec4(haze(color,p),1.);
      }`,
  })
  const marker = new T.LOD()
  for (const [distance, sx, sy] of [[0, 1, 1], [58, 4, 6]]) {
    const mesh = new T.Mesh(surface(sx, sy), material)
    mesh.castShadow = true
    marker.addLevel(mesh, distance, 0.14)
  }
  marker.position.set(stele.x, cliff.y, stele.z)
  marker.rotation.y = stele.angle
  scene.add(marker)
}
