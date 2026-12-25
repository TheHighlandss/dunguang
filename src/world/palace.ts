import * as T from 'three'
import { type Site, mainHall } from './valley.ts'
import { deskRows, palaceRise, palaceSteps } from './courtyard.ts'

interface PalaceTools {
  paint(geometry: T.BufferGeometry, color: number, surface?: number): void
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number): void
  line(points: T.Vector3[], radius: number, color: number): void
  finish(site?: Site): T.Mesh
}

const timber = 0x54291e, red = 0x823123, dark = 0x351e19, gold = 0xbb863c
const ash = 0x79736e, stone = 0x978c7e, bronze = 0x443f34, tile = 0x283038
const paving = 9, slate = 10, lattice = 11, lantern = 12, mat = 13, riser = 14
const sides = [-1, 1]

// The main peak lies outside the live shadow map. Project the portico and
// window bays in building space so the shade remains stable on a fast pass.
export const palaceSurfaces = `
  float daylight=(1.-.92*weather.z)*(1.-.79*weather.w);
  if(surfaceType<10.5 || (surfaceType>12.5 && surfaceType<13.5)){
    vec2 p=localPoint.xz;
    vec2 uv=p*.61;
    if(surfaceType<9.5 && p.y>31. && p.y<50. && abs(p.x)<21.)uv=mat2(.707,.707,-.707,.707)*p*.78;
    vec2 px=max(fwidth(uv),vec2(.0001));
    vec2 seam=abs(fract(uv)-.5);
    vec2 edges=smoothstep(.487-.4*px,.5+.4*px,seam)*min(vec2(1.),.025/px);
    float block=fract(31.54*fract(dot(floor(uv),vec2(.243,.346))));
    if(surfaceType<10.5) diffuseColor.rgb*=.83+.16*block+.34*coarse-.49*max(edges.x,edges.y);
    if(surfaceType<9.5){
      float shadow=1.-smoothstep(6.8,8.5,abs(p.y-15.5));
      if(p.y>26.) {
        shadow=(1.-smoothstep(31.,32.,p.y))*(.65+.35*smoothstep(6.,8.,abs(p.x)));
        vec2 foot=vec2(abs(p.x)-9.45,p.y-29.1);
        shadow=max(shadow,1.-smoothstep(1.5,2.6,max(abs(foot.x),abs(foot.y))));
        vec2 projected=vec2(abs(p.x+.42*foot.y)-9.45,foot.y-2.3);
        shadow=max(shadow,1.-smoothstep(.1,.48,max(abs(projected.x)-1.26,abs(projected.y)-3.8)));
        vec2 lamp=vec2(abs(p.x)-10.6,abs(p.y-40.5)-5.5);
        shadow=max(shadow,1.-smoothstep(.18,.72,length(lamp)));
      }
      if(p.y<8.){
        vec2 tree=vec2(abs(p.x+4.)-21.,p.y-.3);
        float leaves=texture2D(patina,p*.54).r;
        shadow=max(shadow,(1.-smoothstep(5.,9.,length(tree)))*smoothstep(.13,.51,leaves+grit*.57));
        shadow=max(shadow,1.-smoothstep(-6.,-4.,p.y+.12*p.x));
        shadow=max(shadow,smoothstep(28.,32.,abs(p.x)));
        float lamp=length(vec2(abs(p.x)-11.,p.y-6.6));
        shadow=max(shadow,1.-smoothstep(1.,2.1,lamp));
      }
      diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.48,.57),shadow*(.35+.65*daylight));
    }else{
      float windowZ=p.y+p.x*.45;
      float bay=abs(fract((windowZ+.6)/5.8)-.5);
      float shafts=smoothstep(.17,.23,bay)*(1.-smoothstep(.415,.46,bay));
      float reach=smoothstep(-42.,-36.,windowZ)*(1.-smoothstep(-29.,-22.,windowZ));
      float sunbeam=shafts*reach*smoothstep(-10.,5.,p.x)*daylight;
      float door=smoothstep(-25.,-18.,p.y)*(1.-smoothstep(3.,4.,abs(p.x+1.4)));
      float table=max(abs(abs(p.x)-7.5)-1.28,abs(mod(p.y+24.2,4.4)-2.2)-.52);
      float light=smoothstep(-.15,.72,table);
      if(surfaceType>12.5) diffuseColor.rgb*=.69+.17*sin(st.y*91.)+.5*grit;
      diffuseColor.rgb*=(.47+.95*door)*(.36+.64*light);
      totalEmissiveRadiance+=vec3(1.,.66,.28)*(.52*sunbeam+.028*reach+.021*door)*(.42+grit)*light;
    }
  }else if(surfaceType<11.5){
    vec2 q=st*vec2(1.21,1.05);
    vec2 g=abs(fract(q)-.5);
    float frame=max(g.x,g.y);
    float inner=abs(g.x+g.y-.34);
    float grid=max(smoothstep(.436,.485,frame),1.-smoothstep(.02,.043,inner));
    grid=max(grid,1.-smoothstep(.017,.038,abs(frame-.32)));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.16,.086,.056),mix(.38,grid,close));
    diffuseColor.rgb*=1.-.61*smoothstep(15.,21.,localPoint.y);
    totalEmissiveRadiance+=vec3(1.,.51,.18)*(.031+.27*weather.z+.06*weather.y)*(1.-grid);
  }else if(surfaceType<12.5){
    totalEmissiveRadiance+=vec3(1.,.425,.093)*(.50+.62*weather.z);
  }else{
    float stepY=fract((localPoint.y-${palaceSteps[0].base})/${palaceRise});
    diffuseColor.rgb*=axis.y>.6 ? 1. : (.65+.51*stepY+.4*smoothstep(.86,.97,stepY));
  }
`

export function makePalace({ box, paint, line, finish }: PalaceTools) {
  const cube = new T.BoxGeometry().toNonIndexed()
  function panel(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: number) {
    paint(cube.clone().scale(w, h, d).translate(x, y, z), color, kind)
  }
  function round(x: number, y: number, z: number, r: number, h: number, color: number, top = r, kind?: number) {
    paint(new T.CylinderGeometry(top, r, h, 12).translate(x, y + h / 2, z).toNonIndexed(), color, kind)
  }
  function post(x: number, y: number, z: number, h: number, radius: number) {
    round(x, y, z, radius, h, red)
    round(x, y, z, radius * 1.34, radius * 1.2, bronze)
    for (const dy of [radius, h - radius * 1.5]) round(x, y + dy, z, radius * 1.13, radius * .39, gold)
    box(x, y + h - .21, z, radius * 3.4, .42, radius * 3.4, timber)
  }
  // Hip roofs and the long side galleries use the same rolled tile profile.
  function roof(x: number, y: number, z: number, width: number, depth: number, height: number, side = false) {
    const ridge = Math.max(0, width * .5 - depth * .36)
    const lift = Math.min(height * .27, .93)
    const point = (u: number, h: number, v: number) =>
      new T.Vector3(x + (side ? v : u), y + h, z + (side ? -u : v))
    for (const s of sides) {
      for (const front of [true, false]) {
        const cols = 2 * Math.ceil((front ? width : depth) / 2.2)
        const rows = 5
        const face = new T.PlaneGeometry(1, 1, cols, rows)
        const pos = face.attributes.position, rim = [], left = [], right = []
        for (let j = 0; j <= rows; j++) {
          const v = j / rows, a = T.MathUtils.lerp(width / 2, ridge, v), b = depth / 2 * (1 - v)
          for (let i = 0; i <= cols; i++) {
            const u = i / cols * 2 - 1
            const h = height * v * (.57 + .43 * v) + lift * Math.abs(u) ** 5 * (1 - v)
            const p = point(s * (front ? a * u : a), h, s * (front ? b : -b * u))
            pos.setXYZ(j * (cols + 1) + i, p.x, p.y, p.z)
            if (!j) rim.push(p)
            if (front && !i) left.push(p)
            if (front && i === cols) right.push(p)
          }
        }
        face.computeVertexNormals()
        paint(face.toNonIndexed(), tile)
        line(rim, .115, 0x443534)
        if (front) {
          line(left, .15, 0x44454a)
          line(right, .15, 0x44454a)
        }
      }
    }
    const angle = side ? Math.PI / 2 : 0
    box(x, y - .13, z, width - 1.4, .36, depth - 1.3, dark, angle)
    box(x, y - .41, z, width - 2.1, .21, depth - 1.9, timber, angle)
    box(x, y + height + .1, z, ridge * 2 + .45, .39, .46, 0x474447, angle)
    if (height > 3) {
      for (const s of sides) {
        const crest = [0, .3, .55, .7, .66, .5].map((u, i) =>
          point((ridge + u) * s, height + .12 + i * .255, 0))
        line(crest, .24, bronze)
        line(crest.slice(2), .25, gold)
      }
    }
  }
  function rail(x: number, y: number, z: number, length: number, side = false) {
    const n = Math.ceil(length / 2.6)
    for (let i = 0; i <= n; i++) {
      const u = length * (i / n - .5)
      box(x + (side ? 0 : u), y + .58, z + (side ? u : 0), .19, 1.16, .19, timber)
    }
    for (const dy of [.37, .94]) box(x, y + dy, z, length, .14, .16, timber, side ? Math.PI / 2 : 0)
  }

  // Clipped corners on the projecting timber landing, aligned with the existing gangway.
  box(0, -.5, 69.2, 7.8, 1.54, 5.6, stone)
  box(0, -.5, 65, 37.6, 1.54, 4, stone)
  box(0, -.5, 55.5, 48, 1.54, 15, stone)
  for (const s of sides) {
    rail(11.2 * s, .27, 66.8, 14.8)
    rail(18.6 * s, .27, 64.8, 4, true)
    rail(21.2 * s, .27, 62.8, 5.2)
    rail(23.8 * s, .27, 57, 11.6, true)
    rail(3.82 * s, .27, 69.4, 5, true)
  }
  for (const y of [-1.76, -7.86, -14.02]) box(0, y, 66.2, 37.5, .87, 1.05, timber)
  for (let bay = -3; bay <= 3; bay++) {
    const x = bay * 6
    box(x, -8.2, 66.2, 1.05, 14, 1.05, timber)
    box(x, -1.9, 56.6, 1.46, 1.21, 22.6, dark)
    box(x, -13.92, 56.2, 1.06, 1.04, 20.8, timber)
    paint(cube.clone().scale(.88, 1.16, 20.4).rotateX(-.64).translate(x, -8, 58), timber)
  }
  box(0, -7, 32.9, 76, 17.3, 37.8, stone)
  panel(0, 1.83, 32.9, 76.6, .4, 37.8, 0xb09f91, paving)
  for (const s of sides) {
    rail(38 * s, 2.03, 36, 30.7, true)
    rail(25.1 * s, 2.03, 51.55, 25.7)
    for (const z of [31, 50]) box(10.6 * s, 2.039, z, 21.2, .018, .22, ash)
    box(21.2 * s, 2.039, 40.5, .22, .018, 19.2, ash)
  }
  box(0, .6, -20.1, 79.6, 19.4, 68.2, 0x978c7e)
  box(0, 2, 12, 80, 4, 4.1, stone)
  panel(0, 10.55, -20, 80, .56, 68, 0xb5a695, paving)
  box(0, 11.44, -32.2, 40, 1.4, 37.6, stone)
  panel(0, 12.04, -15.7, 40.4, .22, 4.6, ash, paving)
  panel(0, 12.04, -34.6, 40.4, .22, 33.2, 0x525252, slate)
  for (const { edge, base, count, tread, half } of palaceSteps) {
    for (let i = 0; i < count; i++) {
      const h = palaceRise * (i + 1)
      panel(0, base + h * .5, edge - tread * (i + .5), half * 2, h, tread, 0x736f69, riser)
    }
    const run = count * tread, lift = palaceRise * count
    for (const s of sides) {
      for (const x of [half, half * .49]) {
        if (x < half && (edge > 40 || edge < -30)) continue
        paint(cube.clone().scale(x === half ? .65 : .38, .34, Math.hypot(run, lift))
          .rotateX(Math.atan2(lift, run)).translate(x * s, base + lift * .5 + .03, edge - run / 2), 0xb8aea0)
      }
      if (edge === 28) {
        for (let i = 0; i < count; i++) {
          const h = palaceRise * (i + 1)
          box(s * 7.94, base + h / 2, edge - tread * (i + .5), .72, h, tread, stone)
        }
        paint(cube.clone().scale(.84, .37, Math.hypot(run, lift))
          .rotateX(Math.atan2(lift, run)).translate(7.94 * s, base + lift * .5 + .24, edge - run / 2), ash)
      }
    }
  }

  function gallery(x: number, z: number, width: number, side = false) {
    const bays = Math.round(width / 4.3)
    for (const s of sides) {
      for (let i = 0; i <= bays; i++) {
        const u = width * (i / bays - .5)
        const a = x + (side ? 2.1 * s : u), b = z + (side ? u : 2.1 * s)
        box(a, 13.26, b, .36, 4.86, .36, timber)
        box(a, 15.16, b, .72, .42, .72, red)
      }
      rail(x + (side ? 2.1 * s : 0), 10.83, z + (side ? 0 : 2.1 * s), width, side)
    }
    roof(x, 15.9, z, width + 3.6, 6.9, 1.9, side)
  }
  function watch(x: number, z: number, base: number, h: number, levels: number) {
    const wall = new T.BoxGeometry(6, h, 6)
    const pos = wall.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const k = pos.getY(i) > 0 ? .79 : 1
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k)
    }
    wall.computeVertexNormals()
    paint(wall.toNonIndexed().translate(x, base + h / 2, z), 0xd5bea2)
    for (const s of sides) {
      for (const t of sides)
        line([new T.Vector3(x + s * 3, base, z + t * 3),
          new T.Vector3(x + s * 2.37, base + h, z + t * 2.37)], .27, timber)
      box(x, base + h / 2, z + s * 2.69, 5.55, .34, .22, timber)
      box(x + s * 2.69, base + h / 2, z, .22, .34, 5.55, timber)
    }
    for (let i = 0; i < levels; i++) {
      const y = base + h + i * 4.4, r = 3.23 - i * .65
      box(x, y, z, 2 * r + .6, .47, 2 * r + .6, dark)
      for (const s of sides) {
        rail(x, y + .18, z + s * r, 2 * r)
        rail(x + s * r, y + .18, z, 2 * r, true)
        for (const t of sides) box(x + s * (r - .7), y + 1.65, z + t * (r - .7), .32, 3.3, .32, timber)
      }
      roof(x, y + 3.34, z, 2 * r + 2, 2 * r + 2, 1.92)
    }
  }
  for (const s of sides) {
    watch(s * 34.5, 24.8, 2.03, 6.4, 2)
    watch(s * 26.6, 25.8, 2.03, 3.2, 1)
    watch(s * 30, 46, 2.03, 3.2, 1)
    watch(s * 35.8, -29, 10.83, 9, 2)
    gallery(s * 23.1, 11.55, 29.6)
    gallery(s * 36.2, -6.9, 32.6, true)
    gallery(s * 36.2, -42, 17, true)
    gallery(s * 26.3, -51.9, 19.2)
    for (const z of [9.45, 13.65]) post(7.95 * s, 10.83, z, 6.2, .38)
    box(s * 7.97, 16.67, 11.55, .78, .75, 7.1, timber)
    box(s * 21, 11.13, -4, 5.65, .6, 5.65, ash)
    box(s * 21, 11.46, -4, 5.85, .12, 5.85, stone)
    box(s * 21, 11.53, -4, 5.33, .066, 5.33, 0x524326)
  }
  box(0, 16.85, 11.55, 17.8, .81, 5.9, timber)
  roof(0, 17.42, 11.55, 20, 9, 2.57)

  // Open facade, gold-bound columns and a recessed upper storey.
  for (const s of sides) {
    for (let i = 1; i <= 4; i++) {
      const x = 4.6 * s * i
      post(x, 12.15, -14.8, 9.29, .52)
      post(x, 12.15, -18, 9.29, .37)
      const u = x + 2.3 * s
      if (i === 4) continue
      box(u, 13.32, -18, 4.6, 2.35, .36, timber)
      panel(u, 17.45, -18, 4.6, 5.93, .25, 0xb5946d, lattice)
      for (const t of [-1, 0, 1]) box(u + t * 1.16, 17.45, -18, .11, 6.13, .36, timber)
      box(u, 20.8, -18, 4.6, .88, .4, timber)
    }
    box(s * 4.22, 16.23, -19.93, .37, 8.16, 4.1, timber)
    for (let i = 0; i < 6; i++) {
      const z = -20.5 - i * 5
      post(18.4 * s, 12.15, z, 9.29, .43)
      box(s * 18.4, 13, z, .38, 1.7, 5, timber)
      panel(s * 18.4, 17.55, z, .22, 7.43, 5, 0xba9261, lattice)
    }
    box(s * 15.8, 26.8, -32.5, .48, 9, 22, timber)
    panel(s * 16.1, 27.5, -32.5, .15, 6.4, 21.5, 0x9c754e, lattice)
    const end = -32.5 + s * 11.5
    box(0, 26.8, end, 32.5, 9, .56, dark)
    panel(0, 27.6, end + s * .33, 32, 5.8, .16, 0x916e4e, lattice)
    for (let j = -5; j <= 5; j++) box(j * 3.18, 27.45, end + s * .5, .47, 8.04, .55, timber)
    rail(0, 25, end + s * 1.6, 34)
    rail(s * 17, 25, -32.5, 25.8, true)
  }
  box(0, 16.78, -48, 37.2, 9.3, .5, dark)
  box(0, 20.86, -18, 36.9, 1.37, .8, timber)
  box(0, 19.84, -14.55, 8.4, 2.2, .62, dark)
  for (const s of sides) {
    box(0, 19.84 + s * 1.1, -14.53, 8.59, .11, .74, gold)
    box(s * 3.46, 20.98, -14.61, .29, .64, .35, timber)
  }
  box(0, 21.28, -32.6, 39.4, 1.28, 37.7, timber)
  box(0, 21.78, -32.6, 42.7, .26, 40.2, gold)
  for (let i = -22; i <= 22; i++) {
    box(i * .9, 21.38, -13, .28, .36, 3.9, timber)
    box(i * .9, 21.38, -11.06, .23, .28, .15, gold)
  }
  roof(0, 22.32, -32.5, 48, 44, 4.3)
  box(0, 24.83, -32.5, 34.8, .56, 26.7, timber)
  box(0, 31, -32.5, 35.3, 1.27, 26, timber)
  roof(0, 31.75, -32.5, 40.5, 30.5, 6.4)
  function light(x: number, y: number, z: number, size: number) {
    round(x, y, z, size * .29, size * .12, bronze)
    round(x, y + size * .12, z, size * .24, size * .1, bronze, size * .11)
    round(x, y + size * .22, z, size * .08, size * .53, bronze, size * .055)
    round(x, y + size * .7, z, size * .09, size * .09, bronze, size * .26)
    round(x, y + size * .79, z, size * .18, size * .3, 0xe4953d, size * .18, lantern)
    for (const s of sides) for (const t of sides)
      box(x + s * size * .14, y + size * .94, z + t * size * .14, .044 * size, .34 * size, .044 * size, bronze)
    round(x, y + size * 1.09, z, size * .37, size * .21, bronze, .035)
    round(x, y + size * 1.28, z, size * .085, size * .11, gold)
  }
  function incense(x: number, y: number, z: number, size: number) {
    const profile = [[.9,0],[.95,.14],[.78,.22],[.75,.43],[.97,.55],[.97,.68],[.51,.69],
      [.35,1.05],[.55,1.16],[.76,1.4],[.72,1.78],[.55,1.96],[.32,2.07],[.39,2.25]]
    paint(new T.LatheGeometry(profile.map(([r,h]) => new T.Vector2(r * size, h * size)), 16)
      .translate(x,y,z).toNonIndexed(), bronze)
    round(x, y + size * 2.2, z, size * .25, size * 1.44, 0xcb8635, size * .25, lantern)
    for (const s of sides) for (const t of sides)
      round(x + s * .28 * size, y + 2.22 * size, z + t * .28 * size, .042 * size, size * 1.5, bronze)
    for (let i = 0; i < 3; i++) {
      const h = y + size * (3.15 + i * .51)
      round(x, h, z, size * (.85 - i * .11), .43 * size, bronze, .17 * size)
      round(x, h + .4 * size, z, .2 * size, .22 * size, gold)
    }
    round(x, y + size * 4.8, z, size * .115, size * .53, bronze, .01)
  }
  for (const s of sides) {
    incense(s * 11, 10.83, 6.6, 1.3)
    for (const z of [35, 46]) light(s * 10.6, 2.03, z, 1.05)
    for (let i = 1; i <= 5; i++) light(s * i * 6, 10.83, 1.3, 1.08)
    light(10.9 * s, 10.83, -11.7, 1.58)
  }

  function guardian(x: number) {
    const side = Math.sign(x), z = 29.12, pale = 0xb5afa7, shade = 0x8e8985
    for (const [y, h, w, color] of [[2.03,.35,3.12,ash],[2.38,.26,2.92,pale],[2.64,1.1,2.65,shade],
      [3.74,.18,2.86,ash],[3.92,.26,3.08,pale],[4.18,.17,2.87,shade]]) {
      box(x, y + h / 2, z, w, h, w, color)
    }
    paint(cube.clone().scale(.74, .74, .1).rotateZ(Math.PI / 4).translate(x, 3.2, z + 1.33), pale)
    function carve(u: number, y: number, v: number, w: number, h: number, d: number, color = pale, angle = 0) {
      const large = w > .4
      paint(new T.SphereGeometry(1, large ? 13 : 8, large ? 9 : 5).scale(w, h, d)
        .rotateZ(side * angle).translate(x + u * side, y, z + v).toNonIndexed(), color)
    }
    // Seated haunches, one forepaw raised on a carved ball, the other braced.
    carve(0, 5.47, -.33, .88, 1.28, .89, shade)
    carve(0, 6.11, .06, .9, 1.08, .83)
    for (let i = -4; i <= 4; i++) carve(i * .18, 5.84 + .014 * i * i, .87 - i * i * .018, .11, .11, .11, shade)
    paint(new T.TorusGeometry(.21, .056, 6, 16).translate(x, 5.59, z + .97).toNonIndexed(), shade)
    carve(-.52, 4.79, .93, .48, .48, .48, shade)
    for (const s of sides) {
      carve(s * .74, 4.91, -.39, .48, .65, .76)
      carve(s * .52, s > 0 ? 5.4 : 5.8, .54, .34, s > 0 ? .95 : .65, .43)
      const paw = s > 0 ? 4.57 : 5.28
      carve(s * .55, paw, .86, .4, .24, .43)
      for (let i = -1; i <= 1; i++) carve(s * .55 + i * .208, paw - .03, 1.15, .13, .18, .22)
      carve(s * .87, 7.36, -.06, .32, .4, .18, shade, -.42 * s)
    }
    carve(0, 6.97, .04, 1.05, .98, .89, shade)
    for (let i = 0; i < 15; i++) {
      const a = i * Math.PI * 2 / 15
      carve(.92 * Math.cos(a), 6.95 + .91 * Math.sin(a), .39, .26, .29, .26, i % 2 ? shade : 0xaca59b)
      carve(.92 * Math.cos(a), 6.95 + .91 * Math.sin(a), .62, .123, .119, .085)
    }
    carve(0, 6.95, .66, .81, .76, .61)
    carve(0, 6.53, 1.09, .55, .26, .26, 0x48423e)
    carve(0, 6.33, 1.04, .53, .16, .36)
    for (const s of sides) {
      carve(s * .42, 7.11, 1.13, .21, .15, .1, 0x524d4b)
      carve(s * .4, 7.11, 1.19, .12, .119, .098)
      carve(s * .38, 7.11, 1.27, .061, .06, .046, 0x58524f)
      carve(s * .43, 7.34, 1.08, .43, .16, .21, pale, s * .37)
      carve(s * .27, 6.78, 1.23, .35, .21, .24)
      carve(s * .36, 6.59, 1.35, .077, .13, .066)
    }
    carve(0, 6.97, 1.34, .29, .16, .17, 0x716d67)
  }

  function desk(x: number, y: number, z: number, w: number) {
    box(x, y + .71, z, w, .15, 1.39, timber)
    box(x, y + .58, z, w - .29, .14, 1.24, dark)
    box(x, y + .642, z, w + .028, .035, 1.42, gold)
    for (const s of sides)
      for (const t of sides) box(x + s * (w / 2 - .25), y + .31, z + .47 * t, .155, .62, .155, timber)
    const side = x > 0 ? -1 : 1
    box(x + side * .73, y + .81, z, .54, .065, .75, 0xe0c69a, -.14)
    round(x - side * .74, y + .79, z, .11, .2, 0xa69d87, .14)
    round(x - side * .74, y + .99, z, .113, .008, dark)
    box(x, y + .81, z + .13, .12, .048, .49, bronze, .2)
  }

  for (const s of sides) guardian(s * 9.45)
  const palace = finish(mainHall)

  // Only the contents of the enclosed hall are culled at middle distance.
  for (const s of sides) {
    const x = 7.5 * s
    panel(x, 12.18, -28.6, 5.5, .06, 17.5, 0x9d6535, mat)
    for (const dx of [2.62, -2.62]) box(x + dx, 12.215, -28.6, .07, .012, 17.5, gold)
    for (const z of deskRows) {
      desk(x, 12.21, z, 3.18)
      box(x + 1.98 * s, 12.29, z, .62, .17, 1.24, 0x784529)
    }
    for (const u of [3.8, 4.05, 4.25]) box(s * u, 12.162, -28, u === 4.05 ? .28 : .05, .024, 20, ash)
    box(s * 12.3, 12.34, -29, 2.16, .38, 20, dark)
    for (let i = 0; i < 8; i++) box(s * 12.3, 12.6, -20.52 - i * 2.43, 1.62, .15, 2.22, 0xb57b3f)
    rail(s * 16.45, 12.15, -29, 20, true)
    for (let i = 0; i < 5; i++) {
      const z = -19 - 5 * i
      post(s * 15, 12.15, z, 8.72, .53)
      box(s * 15, 19.03, z - 2.45, .16, 3.1, 4.65, 0x81542e)
      light(s * 16.45, 13.22, z, .87)
      if (i === 4) continue
      const u = 9.2 * s
      box(u, 20, z - 2.5, .061, 1.4, .061, bronze)
      panel(u, 18.48, z - 2.5, 1, 1.48, 1, 0xcb8336, lantern)
      for (const y of [17.72, 19.25]) box(u, y, z - 2.5, 1.23, .14, 1.23, dark)
      for (const t of sides) box(u + t * .49, 18.5, z - 1.99, .088, 1.49, .082, timber)
    }
    box(s * 10, 20.37, -33, .44, .46, 29, red)
    post(s * 9.9, 13.47, -41.3, 7.24, .52)
    rail(s * 8.5, 13.47, -40.6, 6.8)
    incense(s * 6.55, 13.47, -43.65, 1.02)
    light(s * 4.22, 13.47, -45.8, 2.46)
    light(s * 5.87, 12.15, -38.5, 2.33)
    // Pleated drapes, drawn to the sides with a bronze sash.
    for (let j = 0; j < 10; j++) {
      const u = (j - 4.5) * .35
      const z = -41.62 + .115 * (j % 2)
      const tint = j % 2 ? 0xbf7634 : 0x975425
      line([new T.Vector3((8.65 + u) * s, 20.67, z), new T.Vector3((8.8 + u * .56) * s, 18.4, z),
        new T.Vector3((8.94 + u * .27) * s, 16.34, z), new T.Vector3((8.7 + u * .58) * s, 13.49, z)], .2, tint)
    }
    box(s * 8.94, 16.34, -41.57, 1.42, .32, .74, bronze)
  }
  for (let i = 0; i <= 10; i++) box(0, 20.51, -18.5 - i * 2.9, 36, .36, .29, timber)
  for (let i = -5; i <= 5; i++) box(3 * i, 20.57, -33, .18, .25, 29, 0x664125)
  box(0, 12.81, -44.1, 35.6, 1.32, 7.4, ash)
  box(0, 13.5, -44, 10.6, .06, 6.6, 0x682621)
  desk(0, 13.53, -43.6, 4.9)
  for (const x of [-6.75, -2.25, 2.25, 6.75]) box(x, 17, -47.36, .18, 7, .22, timber)
  for (const y of [13.76, 20.16]) box(0, y, -47.36, 13.65, .18, .22, gold)
  for (const s of sides) panel(s * 10.39, 16.8, -47.44, 7, 6.75, .15, 0x8f6947, lattice)

  const furnishings = finish()
  palace.add(furnishings)
  return { palace, furnishings }
}

// Bake the two illustrated surfaces once. The relief and the scroll can
// share the scene lighting without adding any per-frame canvas work.
export function palaceArt(palace: T.Mesh, furnishings: T.Mesh) {
  const seal = document.createElement('canvas')
  seal.width = seal.height = 512
  const c = seal.getContext('2d')!
  c.translate(256, 256)
  const brass = c.createLinearGradient(-120, -240, 200, 255)
  brass.addColorStop(0, '#876342')
  brass.addColorStop(.5, '#d3b582')
  brass.addColorStop(1, '#8e7153')
  for (const [radius, tint] of [[256, '#514841'], [244, '#d1baa0'], [222, '#514841'],
    [215, brass], [193, '#524234'], [185, brass]] as const) {
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.fillStyle = tint
    c.fill()
  }
  const cloud = new Path2D('M 0 0 C -64 -18 -98 -100 -38 -132 C 3 -157 32 -104 2 -93 C -21 -86 -27 -117 -9 -115 M -61 -70 C -70 -115 -112 -110 -111 -78 C -110 -58 -88 -59 -90 -73 M -32 -44 C -5 -31 15 -67 0 -70 C -23 -76 -17 -56 -12 -57 M -114 -40 Q -86 -35 -53 -45')
  c.lineJoin = c.lineCap = 'round'
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2)
    c.strokeStyle = '#e1c89c'
    c.lineWidth = 17
    c.stroke(cloud)
    c.strokeStyle = '#483b30'
    c.lineWidth = 12
    c.stroke(cloud)
    c.strokeStyle = '#92663f'
    c.lineWidth = 3
    c.stroke(cloud)
  }
  for (let i = 0; i < 72; i++) {
    c.rotate(Math.PI / 36)
    c.fillStyle = '#725637'
    c.fillRect(-2, 197, 4, 14)
  }
  const sealMap = new T.CanvasTexture(seal)
  sealMap.colorSpace = T.SRGBColorSpace
  sealMap.anisotropy = 4
  const relief = new T.Mesh(new T.CircleGeometry(4.25, 72), new T.MeshLambertMaterial({ map: sealMap }))
  relief.rotation.x = -Math.PI / 2
  relief.position.set(0, 2.046, 40.5)
  palace.add(relief)

  const scroll = document.createElement('canvas')
  scroll.width = 1024
  scroll.height = 512
  const ink = scroll.getContext('2d')!
  ink.fillStyle = '#bd9466'
  ink.fillRect(0, 0, 1024, 512)
  // Independent seed keeps landscape decoration out of the gameplay RNG.
  let seed = 371
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const mist = ink.createLinearGradient(0, 0, 0, 512)
  mist.addColorStop(0, '#32190988')
  mist.addColorStop(.4, '#eabf8633')
  mist.addColorStop(1, '#25191499')
  ink.beginPath()
  ink.arc(672, 128, 47, 0, Math.PI * 2)
  ink.fillStyle = '#edc886'
  ink.fill()
  for (let layer = 0; layer < 6; layer++) {
    const phase = rand() * 20
    const horizon = 103 + layer * 68
    const wash = ink.createLinearGradient(0, horizon - 70, 0, horizon + 87)
    wash.addColorStop(0, '#311e13')
    wash.addColorStop(1, '#47312a00')
    ink.fillStyle = wash
    ink.globalAlpha = .33 + .12 * layer
    let h = 0
    for (let x = 0; x < 1024; x++) {
      h = h * .96 + (rand() - .5) * 9
      const y = horizon + Math.sin(x * .014 + phase) * 31 + Math.sin(x * .07 + phase) * 6 +
        Math.sin(x * .027 + phase) * 15 + h - Math.abs(x - 525) * layer * .046
      ink.fillRect(x, y, 1, 230)
      if (rand() < .4) ink.fillRect(x, y - 4 * rand(), 2, 9)
      if (layer > 2 && rand() < .04) {
        const height = 10 + rand() * 39
        ink.fillRect(x, y - height, 2, height + 10)
        for (let i = 0; i < 9; i++) {
          const r = (3 + rand() * 6) * (1 + .06 * i)
          ink.fillRect(x - r, y - height + i * 3, r * 2, 2 + rand() * 6)
        }
      }
    }
  }
  ink.globalAlpha = 1
  ink.fillStyle = mist
  ink.fillRect(0, 0, 1024, 512)
  const scrollMap = new T.CanvasTexture(scroll)
  scrollMap.colorSpace = T.SRGBColorSpace
  const screen = new T.Mesh(new T.PlaneGeometry(13.5, 6.4), new T.MeshLambertMaterial({ map: scrollMap }))
  screen.position.set(0, 16.96, -47.48)
  furnishings.add(screen)
}
