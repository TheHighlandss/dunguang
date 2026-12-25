import type { WorldUniforms } from '../scenery.ts'
import * as T from 'three'
import { easternSea } from './highlands.ts'
import { mainHall } from '../valley.ts'
import { abode, kiln } from '../sky-crags.ts'

// World-anchored particles wrap outside the camera's view as the rider moves.
// Keep both batches out of the lake reflection.
export function makeDrift(scene: T.Scene, uniforms: WorldUniforms) {
  const group = new T.Group()
  scene.add(group)
  const drops = new T.BufferGeometry()
  const seeds = []
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 38, y = Math.random() * 38, z = Math.random() * 38
    seeds.push(x, y, z, x, y, z)
  }
  drops.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const cos = Math.cos(mainHall.angle), sin = Math.sin(mainHall.angle)
  const rain = new T.LineSegments(drops, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      uniform vec4 weather;
      varying float opacity;
      void main(){
        vec3 speed=vec3(2.6,-17.-.13*position.x,.85);
        vec3 v=mod(position+time*speed-cameraPosition+19.,38.)-19.;
        float d=length(v);
        float end=float(gl_VertexID%2);
        opacity=weather.w*(.26-.17*end)*smoothstep(.8,3.,d)*(1.-smoothstep(11.,19.,d));
        // Mask each drop under the hall or cloister, keeping the rain
        // visible out in the courtyard even when viewed through the doorway.
        vec3 p=cameraPosition+v-vec3(${mainHall.x},${mainHall.y},${mainHall.z});
        vec2 q=mat2(${cos},${sin},${-sin},${cos})*p.xz;
        if(p.y<22.4 && abs(q.x)<24. && abs(q.y+32.5)<22.) opacity=0.;
        p=cameraPosition+v-vec3(${abode.x},${abode.y},${abode.z});
        if(p.y<9. && p.y>0. && (length(p.xz-vec2(0.,-7.))<11. ||
           (abs(p.x)<3. && p.z>0. && p.z<6.))) opacity=0.;
        p=cameraPosition+v-vec3(${kiln.x},${kiln.y},${kiln.z});
        if(p.y<6. && p.y>0. && length(p.xz-vec2(0.,-5.6))<8. && p.x>0.) opacity=0.;
        if(p.y<16. && abs(q.x)<40. && (abs(q.y-11.55)<3.45 ||
            (abs(q.x)>32.8 && q.y<10. && q.y>-52.))) opacity=0.;
        v+=speed*.031*end;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+v,1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){gl_FragColor=vec4(.81,.91,1.,opacity);}`,
  }))
  const mistHeight = { value: 0 }, veil = { value: 0 }
  const mist = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    uniforms: { ...uniforms, mistHeight, veil }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform vec3 rider,heading;
      uniform float speed,time,mistHeight,veil;
      varying vec2 tc;
      varying float opacity;
      void main(){
        float i=float(gl_InstanceID);
        vec2 origin=fract(vec2(.618034,.41731)*i)*112.;
        vec2 offset=mod(origin+vec2(time*1.08,0.)-rider.xz+56.,112.)-56.;
        vec3 delta=vec3(offset.x,mistHeight-rider.y+sin(i*4.6)*11.,offset.y);
        float behind=clamp(-dot(delta,heading),0.,24.);
        vec3 away=delta+heading*behind;
        float vortex=(1.-smoothstep(0.,14.,length(away)))*smoothstep(6.,58.,speed);
        delta+=vortex*normalize(away+vec3(.001))*min(8.,3.+behind*.52);
        float dist=length(delta);
        opacity=veil*(1.-smoothstep(26.,54.,dist))*(.48-.27*vortex)*smoothstep(1.,5.,dist);
        vec4 v=viewMatrix*vec4(rider+delta,1.);
        v.xy+=position.xy*vec2(29.+8.*sin(i),13.);
        tc=uv-.5;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      uniform float time;
      uniform vec4 weather;
      varying vec2 tc;
      varying float opacity;
      void main(){
        vec2 q=tc*vec2(.65,.26)+vec2(.009*time,.0);
        float m=dot(texture2D(noiseMap,q),vec4(.45,.33,.16,.06));
        float alpha=opacity*smoothstep(.18,.74,m)*(1.-smoothstep(0.,.25,dot(tc,tc)));
        vec3 tint=vec3(.86,.9,.93)-weather.z*vec3(.69,.64,.53)-weather.w*.19;
        gl_FragColor=vec4(tint,alpha);
      }`,
  }), 82)
  rain.frustumCulled = mist.frustumCulled = false
  group.add(rain, mist)
  // These layers never overlap. Reuse a single wake as the rider climbs.
  function updateMist() {
    const { x, y, z } = uniforms.rider.value
    const sea = easternSea
    const upper = Math.abs(y - sea.y) < 39
    mistHeight.value = upper ? sea.y : uniforms.cloudHeight.value
    veil.value = 1 - T.MathUtils.smoothstep(Math.abs(y - mistHeight.value), 12, 39)
    if (upper) {
      const radius = 2 * Math.hypot((x - sea.x) / sea.width, (z - sea.z) / sea.depth)
      veil.value *= 1 - T.MathUtils.smoothstep(radius, .57, 1)
    }
    mist.visible = veil.value > 0
  }
  return { group, rain, updateMist }
}
