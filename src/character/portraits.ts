import { sweptHair } from './hair.ts'
import type { Portrait } from './rig.ts'
import * as T from 'three'
import { sun, rimLight } from '../world/environment/sun.ts'

// The two heads share a material model, but have independent sculpted lids,
// lips, brows and pigment. Their GLB rest poses face +Z, the player faces -Z.
export function portraitMesh(scene: T.Object3D, name: 'Traveler' | 'Chen') {
  const mesh = scene.getObjectByName(name)
  if (!(mesh instanceof T.Mesh) || !mesh.geometry.attributes.color ||
      !mesh.geometry.attributes.normal || mesh.morphTargetDictionary?.Blink == null ||
      mesh.morphTargetDictionary.Smile == null)
    throw new Error('人物模型缺少头部或表情数据 ' + name)
  return mesh
}

export function makeFace(source: T.Mesh, weather: T.Vector4, profile: Portrait) {
  const face = new T.Group()
  face.position.set(...profile.position)
  face.scale.set(...profile.scale)
  face.rotation.y = Math.PI
  const isChen = source.name === 'Chen'
  const lighting = { weather: { value: weather }, sunDirection: { value: sun } }
  const skin = new T.Mesh(source.geometry, new T.ShaderMaterial({
    uniforms: lighting,
    vertexColors: true,
    vertexShader: `
      #include <morphtarget_pars_vertex>
      varying vec3 n,eye,pigment,local;
      void main(){
        vec3 transformed=position;
        vec3 objectNormal=normal;
        #include <morphnormal_vertex>
        #include <morphtarget_vertex>
        n=normalMatrix*objectNormal;
        vec4 view=modelViewMatrix*vec4(transformed,1.);
        eye=-view.xyz;
        local=position;
        pigment=color.rgb;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      ${rimLight}
      varying vec3 n,eye,pigment,local;
      void main(){
        vec3 N=normalize(n),V=normalize(eye),L=mat3(viewMatrix)*sunDirection;
        float key=dot(N,L);
        float diffuse=clamp(.31+.69*key,0.,1.);
        float fill=max(0.,dot(N,normalize(vec3(-.57,.53,.65))));
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float skin=smoothstep(.08,.42,pigment.r);
        float spec=pow(max(0.,dot(N,normalize(L+V))),32.)*skin;
        float temple=abs(local.x);
        float hairline=local.y+.063*smoothstep(.034,.078,temple);
        float shade=1.-.36*smoothstep(.037,.082,hairline)-.14*smoothstep(.052,.079,temple);
        float jaw=smoothstep(-.123,-.072,local.y)+.46*smoothstep(.052,.114,local.z);
        vec3 col=pow(max(pigment,vec3(.001)),vec3(.45455));
        col*=vec3(.69,.643,.642)+diffuse*vec3(.26,.256,.25)+.136*fill+.048*N.y;
        col+=vec3(.114,.086,.072)*skin*fill*(1.-diffuse);
        col*=shade*mix(.68,1.,min(1.,jaw));
        col+=vec3(.045,.012,.006)*skin*(1.-abs(key))*diffuse;
        col+=vec3(.048,.041,.036)*spec+rimLight(N,V,rim)*(.16+.16*skin);
        col*=vec3(1.)-weather.z*vec3(.52,.43,.27)-weather.w*vec3(.15,.10,.055);
        gl_FragColor=vec4(col,1.);
      }`,
  }))
  skin.name = source.name
  skin.morphTargetDictionary = source.morphTargetDictionary
  face.add(skin, sweptHair(weather, isChen))

  // A raised cornea, shaded iris and pupil share the eyeball geometry.
  // Reflection moves with the camera and sun. The actual lids occlude it.
  const eyes = new T.ShaderMaterial({
    uniforms: lighting,
    vertexShader: `
      varying vec3 axis,n,eye;
      void main(){
        axis=position;
        n=normalMatrix*normal;
        vec4 view=modelViewMatrix*vec4(position,1.);
        eye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      varying vec3 axis,n,eye;
      uniform vec4 weather;
      uniform vec3 sunDirection;
      void main(){
        vec3 N=normalize(n),V=normalize(eye),L=mat3(viewMatrix)*sunDirection;
        vec2 p=axis.xy/.00714;
        float r=length(p);
        float blur=clamp(fwidth(r),.02,.36);
        float spoke=sin(51.*atan(p.y,p.x)+r*2.);
        vec3 iris=vec3(.375,.18,.09)*(.82-.51*p.y+.083*spoke);
        iris=mix(vec3(.055,.031,.023),iris,smoothstep(.37,.49+blur,r)*(1.-smoothstep(.73,.99,r)));
        vec3 col=mix(iris,vec3(.94,.881,.83),smoothstep(1.-blur,1.+blur,r));
        col*=.845+.05*dot(N,L)-.29*smoothstep(.0,.006,axis.y);
        vec3 reflected=reflect(-V,N);
        float glint=pow(max(0.,dot(reflected,L)),62.);
        float sky=pow(max(0.,dot(reflected,normalize(vec3(-.37,.305,.86)))),98.);
        vec2 reflection=p-vec2(-.32,.17)-.13*reflected.xy;
        float catchlight=exp(-48.*dot(reflection,reflection));
        col+=vec3(.96,.92,.85)*(.49*glint+.43*sky+.85*catchlight+.055*smoothstep(.21,.6,reflected.y));
        gl_FragColor=vec4(col*(1.-.39*weather.z-.10*weather.w),1.);
      }`,
  })
  const orb = new T.SphereGeometry(1, 36, 24)
  const pos = orb.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    pos.setXYZ(i, .017 * pos.getX(i), .0164 * pos.getY(i), .0171*z + .00066*Math.max(z, 0)**18)
  }
  orb.computeVertexNormals()
  const { x, y, z } = profile.eye
  const left = new T.Mesh(orb, eyes), right = new T.Mesh(orb, eyes)
  left.position.set(x, y, z)
  right.position.set(-x, y, z)
  left.name = 'LeftEye'
  right.name = 'RightEye'
  face.add(left, right)
  const { period, offset, duration } = profile.blink
  const weights = skin.morphTargetInfluences!
  const { Blink, Smile } = source.morphTargetDictionary!
  function updateFace(time: number, wind = 0, turn = 0, smile = 0, elevation = 0) {
    const cycle = Math.floor(time / period)
    const at = offset + .46 * Math.sin(4.1 * cycle + offset)
    const blink = 1 - T.MathUtils.smoothstep(Math.abs(time % period - at), .013, duration)
    weights[Blink] = Math.max(blink, .205 * wind)
    weights[Smile] = smile
    const focus = Math.tanh(4.5 * Math.sin(1.46 * time + offset))
    const glance = .022 * focus - .14 * turn
    const pitch = .013 * Math.sin(time * 1.15) + .042 * wind - elevation
    left.rotation.set(pitch, glance + .011, 0)
    right.rotation.set(pitch, glance - .011, 0)
  }
  return { face, updateFace }
}
