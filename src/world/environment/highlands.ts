import type { WorldUniforms } from '../scenery.ts'
import * as T from 'three'
import { falls, ancientTree } from '../valley.ts'
import { bankX, bankZ, ravine, spring } from '../ravine.ts'

export const easternSea = { x: ancientTree.x + 402, y: 184, z: ancientTree.z - 124, width: 1150, depth: 742 }

// Two depth intervals fade independently as the camera passes through.
// Follow the moving density field so the intervals are staggered at the horizon.
function cloudSea(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const group = new T.Group()
  const geometry = new T.PlaneGeometry(1, 1, 124, 132).rotateX(-Math.PI / 2)
  for (let layer = 0; layer < 2; layer++) {
    const material = new T.ShaderMaterial({
      uniforms: { ...uniforms, layer: { value: layer } },
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      depthWrite: false,
      vertexShader: `
        uniform highp sampler3D cloudMap;
        uniform float time, layer;
        varying vec3 p;
        varying vec2 coord;
        varying float crest, verticalGap;
        void main(){
          p=(modelMatrix*vec4(position,1.)).xyz;
          coord=position.xz*2.;
          vec2 q=(p.xz+vec2(-.83,.23)*time)/274.+.36*layer;
          crest=texture(cloudMap,vec3(q.x,.42,q.y)).r;
          float distanceToEye=length(p-cameraPosition);
          verticalGap=abs(cameraPosition.y-p.y);
          float swell=smoothstep(28.,102.,distanceToEye)*smoothstep(9.,44.,verticalGap);
          p.y+=(crest-.55)*(27.+13.*layer)*swell;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: common + `
        varying vec2 coord;
        varying float crest, verticalGap;
        uniform highp sampler3D cloudMap;
        uniform float layer;
        void main(){
          vec3 ray=p-cameraPosition;
          float dist=length(ray);
          vec3 dir=ray/max(dist,.01);
          // Dissolve each interval as the camera enters it. Only the
          // free-standing banks remain visible at the crossing itself.
          float fade=(1.-smoothstep(.57,1.,length(coord)))*smoothstep(18.,77.,dist);
          fade*=smoothstep(6.,33.,verticalGap);
          fade*=smoothstep(.003,.099,abs(dir.y))*(1.-smoothstep(535.,1010.,dist));
          if(fade<.005)discard;
          vec3 wind=vec3(-.83,-.07,.23)*time;
          vec4 curl=texture2D(noiseMap,(p.xz+wind.xz)*.0054)-.5;
          vec3 origin=(p+wind)/163.+curl.rgb*.032;
          float span=min(48.,11./max(abs(dir.y),.01));
          float alpha=0., light=0.;
          for(int i=0;i<4;i++){
            vec3 delta=dir*span*(float(i)-1.5)*.5;
            vec3 pos=p+delta;
            vec2 vapor=texture(cloudMap,origin+delta/163.).rg;
            vec3 terrain=terrainLight(pos.xz);
            float openAir=smoothstep(-3.,18.,pos.y-terrain.g*255.);
            float altitude=(pos.y-180.)/40.;
            float fill=vapor.r+.16*curl.g+.12*curl.b-.20*altitude*altitude+.61*(crest-.52);
            float opacity=smoothstep(.17,.71,fill)*.58*openAir;
            float weight=opacity*(1.-alpha);
            float lit=sunlightAt(pos.y,terrain.b);
            light+=weight*(.54+.46*lit)*clamp(.25+.86*vapor.g+.44*altitude,0.,1.);
            alpha+=weight;
          }
          float phase=pow(max(0.,dot(dir,sun)),5.);
          float sunlit=smoothstep(.08,.88,light/max(alpha,.01)+.19*curl.g+.093*curl.b);
          vec3 glow=cloudLight(sunlit,.38*weather.x+.62*phase);
          glow*=.88+.1*layer+.18*curl.r;
          vec3 color=mix(glow,air(dir),.6*smoothstep(110.,830.,dist));
          gl_FragColor=vec4(color,alpha*fade);
        }`,
    })
    const bank = new T.Mesh(geometry, material)
    bank.scale.set(easternSea.width, 1, easternSea.depth)
    bank.position.set(easternSea.x, easternSea.y - 13 + layer * 26, easternSea.z)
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
  const sheet = new T.PlaneGeometry(28, 1, 68, 32)
  // The shader stretches the strip from the lip to the pool. Include the
  // forward arc and rippling edges in both camera and reflection culling.
  sheet.boundingBox = new T.Box3(new T.Vector3(0, -falls.y - 1, -19), new T.Vector3(25, 0, 19))
  sheet.boundingSphere = sheet.boundingBox.getBoundingSphere(new T.Sphere())
  group.add(new T.Mesh(sheet, material))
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
    if (top) surface.name = 'headwater'
    surface.position.set(top ? -75.2 : 25,top ? 0 : -falls.y + 0.24,0)
    group.add(surface)
  }
  scene.add(group)
  return group
}

export function makeHighlands(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const sea = cloudSea(scene, uniforms, common)
  const cascade = waterfall(scene, uniforms, common)
  const brook = cascade.clone()
  brook.position.set(bankX(spring.s + 2, spring.v), spring.height, bankZ(spring.s + 2, spring.v))
  brook.rotation.y = Math.PI + ravine.angle
  brook.scale.set(19 / 22, spring.height / falls.y, .62)
  // Extend the headwater mesh under the uneven banks without widening the fall.
  brook.getObjectByName('headwater')!.scale.z = 1.8
  scene.add(brook)
  return (eye: T.Vector3) => {
    sea.visible = eye.z < easternSea.z + easternSea.depth / 2 + 1010
    cascade.visible = eye.distanceToSquared(falls) < 900 ** 2
    brook.visible = eye.distanceToSquared(brook.position) < 870 ** 2
  }
}
