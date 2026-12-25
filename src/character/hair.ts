import * as T from 'three'
import { rimLight, sun } from '../world/environment/sun.ts'

const { sin, cos, PI } = Math

// Sections in head space (mm), from the centre of the forehead past the
// sideburn, over the ear and down to the nape. Each row follows one lock
// from just under the skin, across the scalp and back towards the hair tie.
const sweep = [
  [[0, 63, 102], [0, 80, 125], [0, 134, 94], [0, 154, 15]],
  [[22, 66, 99], [26, 81, 121], [26, 131, 89], [16, 155, 12]],
  [[42, 63, 90], [53, 78, 112], [53, 124, 81], [31, 151, 8]],
  [[54, 50, 78], [68, 62, 103], [72, 113, 69], [42, 145, -4]],
  [[59, 24, 73], [77, 40, 92], [87, 96, 58], [54, 136, -17]],
  [[60, -3, 65], [79, 18, 75], [92, 77, 41], [63, 127, -31]],
  [[65, -24, 50], [78, -2, 58], [94, 66, 23], [67, 121, -46]],
  [[68, -2, 36], [86, 13, 41], [97, 63, 2], [68, 116, -57]],
  [[71, 13, 14], [90, 24, 13], [96, 61, -21], [63, 110, -70]],
  [[71, -2, 4], [91, 10, -9], [92, 57, -43], [55, 105, -79]],
  [[64, -50, -7], [87, -25, -26], [88, 38, -73], [46, 100, -90]],
  [[53, -73, -25], [72, -54, -61], [73, 18, -101], [36, 96, -100]],
  [[32, -76, -45], [43, -63, -90], [41, 7, -123], [21, 94, -106]],
  [[0, -76, -53], [0, -65, -97], [0, 4, -129], [0, 92, -111]],
]

export function sweptHair(weather: T.Vector4, parted: boolean) {
  const contours = sweep[0].map((_, row) => {
    const points = sweep.map(section => new T.Vector3(...section[row]))
    const reverse = points.slice(1, -1).reverse().map(p => new T.Vector3(-p.x, p.y, p.z))
    return new T.CatmullRomCurve3([...points, ...reverse], true, 'catmullrom', .41)
  })
  const segments = 156, steps = 24
  const cap = new T.PlaneGeometry(1, 1, segments, steps)
  const { position, uv } = cap.attributes
  const tangent = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const point = new T.Vector3(), flow = new T.Vector3()
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, a = u * 2 * PI
    const section = contours.map(path => path.getPoint(u))
    section.push(new T.Vector3(0, 131, -74))
    const lock = new T.CatmullRomCurve3(section, false, 'catmullrom', .46)
    const front = Math.max(0, cos(a))
    const ripple = .89 * sin(31 * a) + .82 * cos(17 * a + .5) + .51 * sin(65 * a)
    const part = parted ? .51 : -.4
    const crown = Math.atan2(sin(a), cos(a))
    const split = Math.tanh(7 * (crown - part)) * front
    for (let j = 0; j <= steps; j++) {
      const k = (steps - j) * (segments + 1) + i
      const t = j / steps
      lock.getPoint(t, point)
      lock.getTangent(t, flow)
      const wave = sin(t * PI)
      const height = ripple * (1 - t) + 1.75 * sin(11 * a + t * 4) * wave
      const shift = parted ? 15 * sin(t * PI * 1.32 - .46) : 4 * sin(3 * a + 3 * t)
      point.x += (parted ? 13 : 6) * split * sin(t * PI * 2) * (1 - t)
      point.y += (parted ? 2.7 : 1.45) * front * Math.abs(split) * (1 - t)
      point.x += front * shift * (1 - t) + height * sin(a)
      point.y += height + front * (parted ? 4 * sin(a * 4 + .3) - 10 : 1.4) * (1 - t)
      point.z += height * cos(a) - (parted ? 6 : 4) * front * wave
      point.x *= 1 - (parted ? .102 : .044) * wave
      position.setXYZ(k, point.x * .001, point.y * .001, point.z * .001)
      tangent.setXYZ(k, flow.x, flow.y, flow.z)
    }
  }
  cap.computeVertexNormals()
  // The duplicated seam is centred on the forehead. Match the normals
  // there so a specular streak can cross it without a visible break.
  const normal = cap.attributes.normal
  for (let j = 0; j <= steps; j++) {
    const first = j * (segments + 1), last = first + segments
    point.fromBufferAttribute(normal, first).add(flow.fromBufferAttribute(normal, last)).normalize()
    normal.setXYZ(first, point.x, point.y, point.z)
    normal.setXYZ(last, point.x, point.y, point.z)
  }
  cap.setAttribute('flow', tangent)

  // The highlight follows the sweep. Filter the finest fibres at flight distance.
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      weather: { value: weather }, sunDirection: { value: sun },
      tint: { value: parted ? new T.Vector3(1.11, .985, .89) : new T.Vector3(.92, .89, .95) },
    },
    vertexShader: `
      attribute vec3 flow;
      varying vec2 tc;
      varying vec3 n,eye,strand;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        eye=-view.xyz;
        n=normalMatrix*normal;
        strand=normalMatrix*flow;
        tc=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      ${rimLight}
      uniform vec3 tint;
      varying vec2 tc;
      varying vec3 n,eye,strand;
      float fibre(float x){
        return sin(x)*(1.-smoothstep(.7,3.2,fwidth(x)));
      }
      void main(){
        vec3 N=normalize(n),V=normalize(eye),T=normalize(strand);
        if(dot(N,V)<0.) N=-N;
        float a=6.283185*tc.x,t=tc.y;
        float w=a+.024*sin(9.*a+4.*t)+.007*cos(17.*a-7.*t);
        w+=.016*sin(12.*t+sin(6.*a))+.004*sin(30.*a+3.*t);
        float fine=fibre(547.*w+1.6*sin(32.*w+13.*t));
        float roots=fibre(367.*w)+.42*fibre(509.*w);
        float grain=.17*fibre(63.*w+4.*t)+.22*fibre(193.*w-6.*t)+.33*fine;
        if(t < (.079+.019*roots)*smoothstep(.18,.69,cos(a))) discard;
        vec3 key=normalize(vec3(-.55,.66,.48));
        float h=dot(T,normalize(key+V))+.14*grain+.071*sin(21.*w+5.*t);
        float sheen=exp(-34.*h*h)+.28*exp(-76.*(h+.28)*(h+.28));
        float fill=.35+.65*max(0.,dot(key,N));
        float edge=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float root=smoothstep(.09,.36,t+.064*grain);
        vec3 base=vec3(.097,.069,.063)*(.83+.17*fill+.47*grain);
        vec3 col=base+vec3(.242,.192,.162)*sheen*fill*root*(.78+grain);
        col+=vec3(.17,.133,.11)*edge*fill+.35*rimLight(N,V,edge);
        gl_FragColor=vec4(col*tint*(1.-.42*weather.z-.14*weather.w),1.);
      }`,
  })
  const hair = new T.Mesh(cap, material)
  hair.name = 'Hairline'
  return hair
}
