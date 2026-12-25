import * as T from 'three'
import type { WorldUniforms } from '../scenery.ts'
import { arch, pond } from '../garden.ts'

// A high pool can't sample the valley lake's sea-level reflection. Read the
// sky and the banks in pool space instead, with the same light as the cliffs.
export function gardenSpring(garden: T.Object3D, uniforms: WorldUniforms, common: string) {
  const vertexShader = `
    varying vec3 p, local;
    varying vec2 st;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      local=position;
      st=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`
  function layer(geo: T.BufferGeometry, shader: string, transparent = true) {
    const material = new T.ShaderMaterial({
      uniforms, vertexShader, transparent, side:T.DoubleSide, depthWrite:!transparent,
      fragmentShader:common + `
        varying vec2 st;
        varying vec3 local;
        uniform vec3 rider;
        void main(){
          float viewDist=distance(cameraPosition,p);
          ${shader}
        }`,
    })
    material.forceSinglePass = true
    const mesh = new T.Mesh(geo,material)
    garden.add(mesh)
    return mesh
  }
  const basin = new T.CircleGeometry(1,64).rotateX(-Math.PI/2)
    .scale(pond.rx+.22,1,pond.rz+.17).translate(pond.x,.268,pond.z)
  layer(basin,`
    vec2 q=local.xz;
    vec2 current=texture2D(noiseMap,.034*q+vec2(.004,.007)*time).gb-.5;
    current+=.4*(texture2D(noiseMap,.073*q-vec2(.011,.005)*time).gb-.5);
    float d=length(q-vec2(14.,-3.1))+.47*current.x;
    float ripple=sin(13.*d-6.*time);
    float border=2.*length(st-.5)+.075*current.y;
    vec3 eye=normalize(cameraPosition-p);
    vec3 normal=normalize(vec3(.24*current.x+.07*ripple*exp(-.45*d),1.,.23*current.y));
    float fresnel=pow(1.-max(0.,dot(eye,normal)),3.);
    float light=fbm(.032*q+current*.037);
    float dam=1.-smoothstep(.8,1.17,border);
    vec3 deep=mix(vec3(.23,.31,.19),vec3(.046,.285,.263),dam);
    vec3 water=deep*(.35+.86*light);
    vec3 sky=mix(vec3(.15,.22,.16),vec3(.63,.75,.81),smoothstep(.36,.61,light+.24*current.x));
    water=mix(water,sky,.12+.54*fresnel);
    water+=vec3(.69,.86,.79)*(1.-smoothstep(.1,1.63,d))*(.74+.26*ripple);
    water+=.33*pow(max(0.,dot(reflect(-eye,normal),sun)),70.);
    gl_FragColor=vec4(haze(water,p),1.);
  `,false)
  // The lip bends over the rock, then the stream widens and breaks into
  // strands. All strands share a single curved sheet.
  const fall = new T.PlaneGeometry(1,1,26,32)
  const pos = fall.attributes.position, uv = fall.attributes.uv
  for (let i=0;i<pos.count;i++) {
    const u=uv.getX(i)*2-1, v=uv.getY(i)
    const w=1.43-.51*v+.08*Math.cos(u*15)
    pos.setXYZ(i,14.19+u*w+.87*v*v, .16+10.98*v+.1*Math.sin(u*7),
      -3.13+.29*u+.1*Math.cos(19*u)-1.78*v**4-1.33*v**21)
  }
  layer(fall,`
    float travel=sqrt(1.02-st.y);
    vec2 q=vec2(st.x,time*.62-travel);
    vec2 wind=texture2D(noiseMap,q*vec2(.18,.061)).gb-.5;
    vec3 silk=texture2D(noiseMap,q*vec2(.83,.13)+wind*.021).gba;
    float split=.41*silk.r+.42*silk.g+.17*silk.b;
    float fog=1.-smoothstep(0.,.28,st.y);
    float column=1.-smoothstep(.26,.51,abs(st.x-.5)+.15*wind.x-.1*fog);
    vec3 color=mix(vec3(.32,.57,.62),vec3(.96,1.,.96),split+.2*fog);
    float opacity=column*(.19+.72*smoothstep(.31,.7,split)+.16*fog);
    gl_FragColor=vec4(haze(color,p),opacity);
  `)
  function mist(x:number,y:number,z:number,w:number,h:number,angle:number,gate:boolean) {
    const g = new T.PlaneGeometry(w,h).rotateY(angle).translate(x,y,z)
    const mesh = layer(g,`
      vec2 q=st*2.-1.;
      vec2 flow=vec2(q.x*.17-time*.013,q.y*.1-time*.009);
      vec2 n=texture2D(noiseMap,flow).rg-.5;
      float curl=fbm(flow*1.57+n*.067);
      float veil=1.-smoothstep(.09,1.,length(q+vec2(.06,.18)*n));
      float fade=smoothstep(.35,2.,viewDist)*(1.-smoothstep(75.,147.,viewDist));
      float a=veil*(.22+.61*curl)*fade;
      vec3 tint=vec3(.73,.88,.89);
      ${gate ? `
      float away=smoothstep(2.8,9.8,distance(rider,p));
      float thread=sin(q.y*21.+curl*6.+time*.96);
      tint+=vec3(.01,.18,.13)*pow(max(0.,thread),7.);
      a*=away*(.42+.36*weather.w+.22*weather.x+.24*pow(max(0.,thread),8.));
      ` : 'a*=.95;'}
      gl_FragColor=vec4(lighting(tint),a);
    `)
    mesh.renderOrder=2
  }
  mist(14.05,1.1,-2.93,6.9,3.64,-.76,false)
  mist(0,3,arch+.23,10.5,6.74,0,true)
}
