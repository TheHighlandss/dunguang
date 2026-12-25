import type { Portrait } from './rig.ts'
import * as T from 'three'
import { sampleSection } from './section.ts'

// Height above the chin, half width, forward and rear depth, portrait row.
// Keep the projection on the front of the head and blend to skin at the ears.
const profile = [
  [0, 0.009, 0.061, -0.044, 0.938],
  [0.006, 0.029, 0.076, -0.012, 0.916],
  [0.024, 0.05, 0.082, 0.045, 0.835],
  [0.044, 0.061, 0.084, 0.065, 0.747],
  [0.064, 0.068, 0.084, 0.081, 0.655],
  [0.09, 0.075, 0.087, 0.092, 0.545],
  [0.116, 0.076, 0.085, 0.099, 0.425],
  [0.138, 0.078, 0.09, 0.1, 0.327],
  [0.168, 0.079, 0.085, 0.093, 0.19],
  [0.194, 0.07, 0.069, 0.08, 0.085],
  [0.214, 0.048, 0.045, 0.057, 0.023],
  [0.226, 0, 0, 0, 0.01],
]

export function faceGeometry(detail = false, rider = false) {
  const mesh = new T.PlaneGeometry(1, 1, detail ? 104 : 26, detail ? 76 : 16)
  const { position, uv } = mesh.attributes
  const face = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const stride = mesh.parameters.widthSegments + 1
  let section: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (i % stride === 0) {
      if (detail) section = sampleSection(profile, uv.getY(i) * (profile.length - 1))
      else {
        const y = uv.getY(i) * 0.226
        let k = 1
        while (k < profile.length - 1 && y > profile[k][0]) k++
        const prev = profile[k - 1]
        section = profile[k].map((n, j) => T.MathUtils.lerp(prev[j], n, (y - prev[0]) / (profile[k][0] - prev[0])))
      }
    }
    const [y, w, front, back, v] = section
    // Spend more of the fixed ring on the eyelids, lips and nose than on
    // the back of the head, which is almost entirely under the hair.
    const angle = (uv.getX(i) - 0.5) * 2 * Math.PI
    const a = rider ? angle - .53 * Math.sin(angle) : angle
    const c = Math.cos(a),
      x = -Math.sin(a) * w
    const bump = (cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((Math.abs(x) - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))
    const nose = 0.014 * bump(0, 0.089, 0.011, 0.035) + 0.015 * bump(0, 0.071, 0.012, 0.011)
    const cheeks = 0.005 * bump(0.041, 0.089, 0.023, 0.019) - 0.004 * bump(0.033, 0.115, 0.024, 0.012)
    const lips = 0.005 * bump(0, 0.043, 0.023, 0.009)
    const z = c < 0 ? -back * c : -front * Math.pow(c, 0.77) - c * (nose + cheeks + lips)
    let relief = 0
    if (rider) {
      const lid = .116 + .13 * (Math.abs(x) - .036)
      relief = .0036 * bump(.033, .135, .03, .011) + .0028 * bump(.036, lid, .015, .006)
        - .0014 * bump(.036, lid + .007, .017, .0026) + .0046 * bump(.014, .068, .006, .005)
        - .0024 * bump(.011, .063, .006, .003) - .0017 * bump(0, .054, .004, .008)
        + .0018 * bump(.006, .045, .009, .003) - .0018 * bump(0, .041, .027, .0016)
        + .0024 * bump(0, .037, .017, .0038) - .0022 * bump(0, .029, .018, .004)
        + .0032 * bump(0, .018, .022, .01)
    }
    const jaw = rider ? 0.0028 * bump(0.05, 0.033, 0.022, 0.023) : 0
    // Tuck the hidden sides of the skull into the swept hair above the ears.
    const temple = rider ? T.MathUtils.smoothstep(y, 0.102, 0.134) * (1 - T.MathUtils.smoothstep(c, 0.32, 0.68)) : 0
    position.setXYZ(i, x * (1 - 0.17 * temple) + Math.sign(x) * jaw, y, z - Math.max(0, c) * relief)
    face.setXYZ(i, 0.52 - x * (rider ? 3.94 : 4.05), v, T.MathUtils.smoothstep(c, 0.35, 0.65))
  }
  mesh.setAttribute('portrait', face)
  mesh.computeVertexNormals()
  return mesh
}

// The four faces share a single sRGB atlas. Small UV offsets align eye lines.
export const portraitShader = `
  uniform sampler2D portraits;
  vec3 complexion(vec3 face,float id,float blink,float detail){
    vec2 q=face.xy;
    float lid=smoothstep(.06,.095,abs(q.x-.52))*(1.-smoothstep(.22,.27,abs(q.x-.52)));
    float dy=q.y-.424;
    q.y+=blink*lid*.044*tanh(dy*170.)*exp(-dy*dy*180.);
    if(id>.5)q.x-=.017;
    if(id==1.)q.y-=.022;
    if(id==3.)q.y-=.037;
    vec2 cell=vec2(mod(id,2.),floor(id*.5));
    vec3 color=texture2D(portraits,vec2(0.,1.)+vec2(.5,-.5)*(cell+clamp(q,.005,.995)),-detail).rgb;
    return mix(vec3(.84,.61,.49),color,face.z);
  }
  vec3 complexion(vec3 face,float id,float blink){
    return complexion(face,id,blink,0.);
  }
`

export function makeFace(portraits: T.Texture, weather: T.Vector4, profile: Portrait) {
  const blink = { value: 0 }
  const face = new T.Mesh(
    faceGeometry(true, profile.cell === 1),
    new T.ShaderMaterial({
      uniforms: { portraits: { value: portraits }, faceId: { value: profile.cell }, blink, weather: { value: weather } },
      side: T.DoubleSide,
      vertexShader: `
      attribute vec3 portrait;
      varying vec3 face,n,eye;
      void main(){
        n=mat3(modelMatrix)*normal;
        eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
        face=portrait;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:
        portraitShader +
        `
      varying vec3 face,n,eye;
      uniform float blink,faceId;
      uniform vec4 weather;
      void main(){
        float closeup=1.-smoothstep(.009,.025,fwidth(face.y));
        vec3 col=complexion(face,faceId,blink,faceId==1.?.72*closeup:0.);
        vec3 normal=normalize(n);
        float key=dot(normal,normalize(vec3(.44,.57,-.91)));
        float temple=smoothstep(.175,.33,abs(face.x-.52));
        float hairline=1.-smoothstep(.16,.405,face.y);
        float shadow=1.-.16*temple-.22*hairline-.13*max(0.,-normal.y);
        if(faceId==1.){
          // Keep highlights on the skin planes off the darker lashes and brows.
          vec3 viewDir=normalize(eye);
          vec3 sunDir=normalize(vec3(.76,.54,-.72));
          vec3 halfDir=normalize(viewDir+sunDir);
          float wrap=clamp(.22+.78*dot(normal,sunDir),0.,1.);
          float fill=max(0.,dot(normal,normalize(vec3(-.93,.46,-.05))));
          float skin=smoothstep(.22,.61,col.r);
          float highlight=pow(max(0.,dot(normal,halfDir)),26.);
          float grazing=pow(1.-clamp(dot(normal,viewDir),0.,1.),3.);
          float side=abs(face.x-.522);
          float socket=1.-smoothstep(.035,.102,length(vec2(.68*(side-.142),face.y-.392)));
          col=mix(col,(col-.34)*1.11+.34,socket*closeup);
          col*=vec3(1.025,.987,.99)*(.725+.36*wrap+.064*fill)*shadow;
          col+=vec3(.078,.061,.045)*highlight*shadow*skin;
          col+=vec3(.158,.088,.047)*grazing*(.45+.55*wrap)*skin;
          // Twin catchlights share a screen-side offset and close under the lid.
          vec2 glint=vec2(abs(face.x-.516)-.143,face.y-.416);
          float catchlight=1.-smoothstep(.001,.009,length(glint));
          col+=vec3(.34,.29,.24)*catchlight*closeup*(1.-blink)*face.z;
        }else{
          col*=vec3(1.055,.99,.975)*(.964+.166*key)*shadow;
          col+=vec3(.064,.05,.042)*pow(max(0.,key),13.)*shadow;
        }
        col*=vec3(1.)-weather.z*vec3(.46,.36,.21)-weather.w*vec3(.13,.09,.08);
        gl_FragColor=vec4(col,1.);
      }`,
    })
  )
  face.scale.set(...profile.scale)
  face.position.set(...profile.position)
  const { period, offset, duration } = profile.blink
  function updateFace(time: number) {
    blink.value = 1 - T.MathUtils.smoothstep(Math.abs(time % period - offset), 0.01, duration)
  }
  return { face, updateFace }
}
