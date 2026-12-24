import type { WorldUniforms } from '../scenery.ts'
import * as T from 'three'
import { falls, ancientTree } from '../valley.ts'

// The eastern cloud bank has a rolling surface at two depths. The tops
// share their wind with the smaller wisps that pass in front of the peaks.
function cloudSea(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const group = new T.Group()
  const geometry = new T.PlaneGeometry(1, 1, 168, 144).rotateX(-Math.PI / 2)
  for (let layer = 0; layer < 2; layer++) {
    const material = new T.ShaderMaterial({
      uniforms: { ...uniforms, layer: { value: layer } },
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      depthWrite: false,
      vertexShader: `
        uniform sampler2D noiseMap;
        uniform float time, layer;
        varying vec3 p;
        varying vec2 coord;
        void main(){
          p=(modelMatrix*vec4(position,1.)).xyz;
          coord=position.xz*2.;
          vec2 move=vec2(-.00078,.00031)*time;
          vec2 q=p.xz*.00127+move+layer*.37;
          vec4 a=texture2D(noiseMap,q);
          vec4 b=texture2D(noiseMap,q*2.3+move*.38);
          p.y+=(dot(a,vec4(.69,.25,.06,0.))+.29*b.r-.645)*44.;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: common + `
        varying vec2 coord;
        uniform float layer, width;
        uniform sampler2D shadowMap;
        void main(){
          vec3 dir=p-cameraPosition;
          float dist=length(dir);
          float r=length(coord);
          vec2 q=p.xz*.00127+vec2(-.00078,.00031)*time+layer*.37;
          float field=fbm(q);
          float small=fbm(q*3.2+vec2(time*.0005,0.));
          float curls=fbm(q*8.+.017*small);
          float density=.74*field+.18*small+.08*curls;
          float land=texture2D(shadowMap,p.xz/width+.5).g*255.;
          float fade=(1.-smoothstep(.58,1.,r+.13*(field-.5)))*smoothstep(-9.,14.,p.y-land);
          float alpha=mix(.97,.83*smoothstep(.29,.64,density),layer)*fade;
          alpha*=smoothstep(2.,32.,dist)*(1.-smoothstep(540.,1010.,dist));
          if(alpha<.008)discard;
          float shadow=fbm(q+sun.xz*.017);
          float sunlit=smoothstep(.19,.79,density+(density-shadow)*1.17+.25*(small-.5));
          vec3 glow=mix(vec3(.507,.625,.769),vec3(1.,.98,.92),sunlit);
          glow+=.12*(curls-.4)+layer*.045;
          vec3 color=mix(lighting(glow),air(dir/dist),.6*smoothstep(110.,830.,dist));
          gl_FragColor=vec4(color,alpha);
        }`,
    })
    const bank = new T.Mesh(geometry, material)
    bank.scale.set(1170, 1, 1320)
    bank.position.set(ancientTree.x + 235, 172 + layer * 21, ancientTree.z)
    bank.renderOrder = layer - 3
    group.add(bank)
  }
  scene.add(group)
  return group
}

function waterfall(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const group = new T.Group()
  group.position.set(falls.x, falls.y, falls.z)
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      varying vec3 p;
      varying vec2 tc;
      void main(){
        tc=uv;
        float f=1.-uv.y;
        vec3 v=vec3(1.2+22.*f, -128.3*f*f, position.x*(1.+.26*f));
        v.x+=.29*sin(v.z*2.85+1.6*time+3.*f)+.68*sin(v.z*.85+f*4.);
        v.z+=f*f*.7*sin(v.z+time*1.6+f*7.);
        p=(modelMatrix*vec4(v,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: common + `
      varying vec2 tc;
      void main(){
        float t=1.-tc.y;
        vec2 q=vec2(tc.x*.54,t*.65-time*.126);
        float a=fbm(q*vec2(2.1,.43)), b=fbm(q*vec2(6.7,.87)+a*.012);
        float stream=.67*fbm(vec2(tc.x*.93,t*.057))+.21*a+.12*b;
        float edge=abs(tc.x-.5)*2.;
        float density=smoothstep(.21,.62,stream-.4*smoothstep(.77,1.,edge));
        vec3 c=mix(vec3(.25,.55,.59),vec3(.97,1.,1.),smoothstep(.16,.78,a+.32*b+.23*t));
        gl_FragColor=vec4(haze(c,p),density*(.55+.41*b));
      }`,
  })
  group.add(new T.Mesh(new T.PlaneGeometry(28, 1, 68, 32), material))
  // A narrow headwater ends at the lip. Spread the falling sheet into
  // broken foam rings at the foot instead of stopping it at the lake plane.
  for (const top of [true, false]) {
    const water = new T.ShaderMaterial({
      uniforms: { ...uniforms, source: { value: top } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 p;
        varying vec2 tc;
        void main(){
          p=(modelMatrix*vec4(position,1.)).xyz;
          tc=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: common + `
        varying vec2 tc;
        uniform bool source;
        void main(){
          float r=length(tc-.5)*2.;
          float n=fbm(p.xz*.024-vec2(time*.071,0.));
          float ring=.5+.5*sin(33.*r+5.*n-time*4.);
          float foam=smoothstep(.14,.83,n+.26*ring+.22-r*.63);
          float f=source?smoothstep(.86,1.,tc.x)*n:foam;
          vec3 col=mix(vec3(.134,.35,.392)+.115*n,vec3(.91,.98,.98),f);
          gl_FragColor=vec4(haze(col,p),source?.98:foam*(1.-smoothstep(.55,.94,r)));
        }`,
    })
    const surface = new T.Mesh(new T.PlaneGeometry(top ? 155 : 70, top ? 37 : 82).rotateX(-Math.PI / 2),water)
    surface.position.set(top ? -75.2 : 25,top ? 0 : -falls.y + 0.24,0)
    group.add(surface)
  }
  scene.add(group)
  return group
}

export function makeHighlands(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const sea = cloudSea(scene, uniforms, common)
  const cascade = waterfall(scene, uniforms, common)
  return (eye: T.Vector3) => {
    sea.visible = eye.x > -280
    cascade.visible = eye.distanceToSquared(falls) < 900 ** 2
  }
}
