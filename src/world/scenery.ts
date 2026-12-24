import type { ValleyAssets } from '../core/assets.ts'
import type { Weather } from '../core/channel.ts'
import type { TalkTarget } from '../story/tales.ts'
import { weatherAt } from './environment/almanac.ts'
import { makeDrift } from './environment/drift.ts'
import { paintedSilk } from '../ferry/airship.ts'
import { makeMeadow } from './vegetation/meadow.ts'
import { makeAncientTree } from './vegetation/ancient-tree.ts'
import { makeHighlands } from './environment/highlands.ts'
import { makeBlossoms } from './vegetation/blossom.ts'
import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ChunkStream } from '../core/chunks.ts'
import { type Terrain, cliff, meadow, random, terrain, sun, halls, ground, noise } from './valley.ts'
import { plantForest } from './vegetation/forest.ts'
import { makeVisitors } from '../npc/visitors.ts'
import { makeLandmarks, inscription, valleyStele } from './landmarks.ts'
import { makeHalls } from './halls.ts'

// A tile of smoothly interpolated noise shared by sky, stone and water.
function makeNoise() {
  const n = 512,
    bytes = new Uint8Array(n * n * 4)
  for (let c = 0; c < 4; c++) {
    const size = [8, 32, 128, 256][c],
      a = Float32Array.from({ length: size * size }, random)
    const at = (i: number, j: number) => a[(i % size) + (j % size) * size]
    const smooth = (x: number) => x * x * (3 - 2 * x)
    for (let i = 0; i < n * n; i++) {
      const x = ((i % n) * size) / n,
        y = (Math.floor(i / n) * size) / n,
        u = Math.floor(x),
        v = Math.floor(y)
      const r = smooth(x - u),
        s = smooth(y - v)
      bytes[i * 4 + c] =
        255 *
        ((at(u, v) * (1 - r) + at(u + 1, v) * r) * (1 - s) +
          (at(u, v + 1) * (1 - r) + at(u + 1, v + 1) * r) * s)
    }
  }
  const t = new T.DataTexture(bytes, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipMapLinearFilter
  t.needsUpdate = true
  return t
}
const common = `
uniform sampler2D noiseMap;
uniform vec3 sun;
uniform vec4 weather;
uniform float cloudHeight;
vec3 lighting(vec3 color) {
  color*=vec3(1.)+weather.x*vec3(.05,-.01,-.03)+weather.y*vec3(.21,-.16,-.28);
  color=mix(color,color*vec3(.31,.46,.71)+vec3(.008,.021,.046),weather.z);
  return mix(color,color*vec3(.61,.74,.82)+vec3(.027,.039,.047),weather.w);
}
uniform float time;
varying vec3 p;
float fbm(vec2 q){
  return dot(texture2D(noiseMap,q),vec4(.52,.26,.14,.08));
}
vec3 air(vec3 d){
  float s=max(0.,dot(d,sun));
  vec3 sky=mix(vec3(.57,.705,.877),vec3(.89,.806,.756),s*s*s*s)+vec3(.085,.06,.028)*pow(s,20.);
  sky=mix(sky,vec3(.84,.84,.83)+s*s*vec3(.13,.046,.018),weather.x*.83);
  sky=mix(sky,mix(vec3(.63,.446,.51),vec3(1.,.63,.32),s*s),weather.y);
  sky=mix(sky,vec3(.099,.172,.29),weather.z);
  return mix(sky,vec3(.52,.606,.65),weather.w);
}
vec3 haze(vec3 color,vec3 point){
  vec3 ray=point-cameraPosition;
  float dist=length(ray);
  vec3 d=ray/max(dist,.01);
  vec3 tint=air(d);
  // Integrate a shallow layer along the view ray, not just at its end.
  float depth=dist*(.00143+.00107*weather.x+.00146*weather.w);
  for(int i=0;i<3;i++){
    vec3 q=cameraPosition+ray*(.2+.315*float(i));
    float mask=fbm(q.xz*.00109+vec2(.00082*time,0.));
    float h=q.y-7.-28.*mask;
    depth+=dist*(.00082+.002*weather.x+.001*weather.w)*exp(-h*h*.00082)*smoothstep(.25,.78,mask);
  }
  float k=exp(-depth);
  if(cameraPosition.y>cloudHeight&&d.y<-.025){
    float l=(cameraPosition.y-cloudHeight)/(-d.y);
    if(l>0.&&l<dist){
      vec2 st=(cameraPosition+d*l).xz*.00106+vec2(.001*time,.013);
      float bank=fbm(st)*.72+fbm(st*3.6)*.28;
      k*=1.-.94*smoothstep(.29,.66,bank)*smoothstep(0.,96.,l)*smoothstep(0.,54.,dist-l);
    }
  }
  vec3 colorFog=mix(tint*vec3(.47,.65,.82),tint,smoothstep(.04,.83,1.-k));
  vec3 col=mix(colorFog,lighting(color),k);
  float phase=pow(max(0.,dot(sun,d)),18.);
  return col+vec3(.22,.125,.059)*phase*(1.-exp(-dist*.004))*(1.-weather.z)*(1.-weather.w);

}
`
const vertexShader = `
varying vec3 p;
varying vec3 norm;
attribute float lit;
attribute float flowerCover;
varying float hollow;
varying float shadow;
void main(){
  #ifdef USE_INSTANCING
    p=(instanceMatrix*vec4(position,1.)).xyz;
    mat3 basis=mat3(instanceMatrix);
    norm=basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
  #else
    p=(modelMatrix*vec4(position,1.)).xyz;
    norm=normal;
  #endif
  shadow=lit;
  hollow=flowerCover;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const skyShader =
  common +
  `
uniform sampler2D skyMap;
void main(){
  vec3 d=normalize(p-cameraPosition);
  float up=max(.0,d.y);
  float s=max(0.,dot(d,sun));
  float u=.59473+(atan(d.x,-d.z)-.1616)*.159155;
  float v=.5-atan(up*4.26,length(d.xz))*.31831;
  vec3 hdr=texture2D(skyMap,vec2(fract(u),v)).rgb;
  vec3 sky=pow(1.-exp(-1.35*hdr*vec3(1.23,1.,.81)),vec3(.48));
  float clouds=dot(sky,vec3(.3,.55,.15));
  sky=mix(sky,sky*vec3(1.05,.94,.83),weather.x);
  sky=mix(sky,mix(vec3(.31,.23,.44),vec3(1.,.59,.31),clouds*clouds),weather.y);
  sky=mix(air(d),sky,smoothstep(.005,.32,up)*.92);
  sky+=vec3(.235,.14,.042)*pow(s,18.)+vec3(.66,.45,.22)*pow(s,358.);
  sky=mix(sky,vec3(1.,1.,.978),smoothstep(.99936,.99957,s));
  if(weather.z>0.){
    vec3 moon=normalize(vec3(.26,.39,-1.));
    float r=distance(d,moon);
    vec2 field=d.xz/(d.y+1.01)*265.;
    float seed=fract(sin(dot(floor(field),vec2(32.53,71.05)))*3584.23);
    float star=step(.976,seed)*(1.-smoothstep(.0,.27,length(fract(field)-.5)));
    vec3 night=mix(air(d),vec3(.021,.049,.131),smoothstep(.02,.53,up));
    night+=vec3(.044,.09,.141)*clouds*clouds+star*.86*smoothstep(.1,.4,up);
    night+=vec3(.38,.54,.7)*exp(-r*16.);
    vec3 disc=vec3(.94,.975,1.)-.21*smoothstep(.42,.75,fbm(d.xy*3.6));
    night=mix(night,disc,1.-smoothstep(.037,.04,r));
    sky=mix(sky,night,weather.z);
  }
  sky=mix(sky,mix(air(d),vec3(.21,.27,.33)+clouds*.24,smoothstep(.03,.52,up)),weather.w);
  gl_FragColor=vec4(sky,1.);
}`
const terrainShader =
  common +
  `
uniform vec3 ledge, rider;
uniform vec2 field;
varying float hollow;
uniform sampler2D stone;
uniform sampler2D canopy;
uniform float width;
uniform sampler2D crevices;
varying vec3 norm;
varying float shadow;
void main(){
  if(p.y<0.)discard;
  vec3 d=normalize(p-cameraPosition);
  vec3 n=normalize(norm);
  if(n.y<0.)n=-n;
  vec3 local=p-ledge;
  float top=1.-smoothstep(5.,12.,length(local));
  // The adjoining vertical face shares the rim vertices with the flat top.
  // Use the actual top normal here so triplanar mapping cannot stretch over it.
  if(top>0. && abs(local.y)<.015)n=vec3(0.,1.,0.);
  vec3 w=pow(abs(n),vec3(4.));
  w/=w.x+w.y+w.z;
  vec3 q=p*vec3(.034,.021,.034);
  vec3 stoneColor=texture2D(stone,q.zy).rgb*w.x+texture2D(stone,q.xz).rgb*w.y+texture2D(stone,q.xy).rgb*w.z;
  vec2 surface=(abs(n.x)>abs(n.z)?q.zy:q.xy);
  if(n.y>.77)surface=q.xz;
  float close=1.-smoothstep(35.,210.,length(p-cameraPosition));
  vec3 detail=texture2D(stone,surface*4.15).rgb;
  vec2 cracks=texture2D(crevices,surface).rg*2.-1.;
  // Match the normal-map axes to the dominant projection. The fine layer
  // uses the same coordinates as the close-range stone colour.
  vec2 relief=cracks;
  if(close>0.)relief+=close*(texture2D(crevices,surface*4.15).rg-.5)*1.15;
  vec3 slope=abs(n.x)>abs(n.z)?vec3(0.,relief.y,relief.x):vec3(relief,0.);
  if(n.y>.77)slope=vec3(relief.x,0.,relief.y);
  vec3 perturbed=normalize(n+.78*(slope-n*dot(n,slope)));
  float mottling=fbm(p.xz*.009);
  float moss=smoothstep(.49,.99,n.y+.52*(mottling-.5)+cracks.y*.33);
  float gravel=smoothstep(-.2,2.8,p.y);
  vec3 albedo=stoneColor*(.87+.34*mottling)*mix(vec3(1.),detail*1.8,.69*close);
  vec3 grass=mix(vec3(.073,.126,.071),vec3(.354,.282,.097),smoothstep(.3,.76,mottling));
  albedo=mix(albedo,grass*(.23+1.72*stoneColor.g),moss*gravel);
  float direct=max(.0,dot(perturbed,sun))*shadow;
  float ridges=fbm(vec2(p.x+p.z*.77,p.y*.2)*.066);
  float cliff=(1.-smoothstep(.32,.9,n.y))*smoothstep(0.,32.,p.y);
  albedo*=1.+cliff*(1.37*ridges-.58);
  direct+=cliff*(.18+.65*pow(max(0.,dot(perturbed,normalize(vec3(.69,.58,-.24)))),1.6));
  albedo*=mix(vec3(1.),vec3(1.26,1.09,.9),cliff);

  float strata=fbm(vec2(p.x+p.z*.74,p.y*.22+p.z*.08)*.018);
  albedo*=.21+1.19*strata+.35*detail.g;
  albedo*=.71+.52*smoothstep(.26,.72,stoneColor.r);
  float cracksAO=texture2D(stone,surface*vec2(.41,.49)).r;
  albedo*=.59+.84*cracksAO;
  vec2 meadow=p.xz-field.xy;
  vec2 rim=abs(meadow)-vec2(37.,33.);
  float area=1.-smoothstep(-.3,2.9,max(rim.x,rim.y));
  if(area>0.){
    float path=length(vec2(max(meadow.x+5.,0.),meadow.y+17.+12.*smoothstep(-28.,-5.,meadow.x)));
    float bare=1.-smoothstep(.72,1.69,path+cracks.x*.4);

    vec3 soil=mix(vec3(.24,.29,.094),vec3(.6,.455,.313),bare);
    albedo=mix(albedo,soil*(.37+1.6*detail.g+.44*mottling),area);
  }
  float west=smoothstep(428.,670.,-p.x)*(1.-smoothstep(470.,690.,abs(p.z)));
  float bands=.5+.5*sin(p.y*.32+strata*5.+p.x*.024);
  albedo*=mix(vec3(1.),vec3(1.04+.24*bands,.82+.19*bands,.64+.17*bands),west*cliff);
  float ice=smoothstep(606.,798.,-p.z);
  albedo*=mix(vec3(1.),vec3(.61,.81,1.03),ice);
  float snow=ice*smoothstep(179.,242.,p.y+44.*(strata-.51)+36.*(n.y-.54));
  albedo=mix(albedo,vec3(.77,.85,.96)*(.84+.28*mottling),snow*smoothstep(.0,.52,n.y+.23*cracks.y));
  direct*=1.-snow*.42;
  vec3 herbs=mix(vec3(.22,.307,.087),vec3(.46,.45,.193),mottling);
  albedo=mix(albedo,herbs*(.5+1.06*detail.g+.27*mottling),hollow);
  float shade=texture2D(canopy,vec2(p.x,-p.z)/width+.5).r;
  direct*=1.-shade*.88;
  albedo*=1.-shade*.47;
  float ao=mix(.65,1.,n.y)*(.74+.26*shadow);
  vec3 col=albedo*(vec3(.63,.75,.84)*ao+vec3(1.25,1.04,.82)*direct);
  if(hollow>.01){
    // Resolve distant flowers as windrows finer than the individual cards.
    float gust=sin(.17*p.x+.065*p.z-1.56*time+sin(.28*p.z+.6*time));
    vec2 swath=p.xz+vec2(.13*gust,.04*gust);
    float petals=fbm(swath*.20)*.42+fbm(swath*.028)*.28+.30*mottling;
    float florets=texture2D(noiseMap,swath*.0107).b;
    float fieldCover=smoothstep(.34,.646,petals+.35*(florets-.52))*smoothstep(21.,93.,length(p-cameraPosition));
    vec3 ivory=vec3(.99,.966,.86)*(.91+.045*gust+.22*petals)*(.98-.52*shade);
    col=mix(col,ivory,hollow*fieldCover);
  }
  col*=mix(.55,1.,smoothstep(.02,1.36,p.y));
  col+=.035*vec3(.55,.75,1.);
  if(top>0.){
    vec2 uv=local.xz*.286;
    #ifdef USE_INSTANCING
      uv=surface*17.;
    #endif
    vec3 rock=texture2D(stone,uv).rgb;
    vec3 grit=texture2D(stone,uv*3.75).rgb;
    float fissure=texture2D(crevices,uv).r;
    float path=1.-smoothstep(.3,2.2,abs(local.x)+grit.g-.42);
    vec3 slab=rock*(.42+grit*.79)*(.68+.62*fissure);
    slab*=mix(vec3(.64,.75,.48),vec3(.94,.91,.84),path);
    float relief=clamp(local.y*3.,0.,1.);
    slab*=mix(1.,.43+.86*direct+.25*abs(n.x),relief);
    col=mix(col,slab+vec3(.04,.06,.074),top*(.77+.18*path));
    vec3 delta=p-rider;
    float feet=exp(-dot(delta.xz,delta.xz)*11.);
    vec2 projected=vec2(delta.x+.16*delta.z,delta.z*.24);
    float silhouette=exp(-dot(projected,projected)*5.)*smoothstep(-.19,.32,delta.z);
    col*=1.-(.52*feet+.5*silhouette)*exp(-abs(delta.y)*3.);
  }
  gl_FragColor=vec4(haze(col,p),1.);
}`
const waterShader =
  common +
  `
uniform sampler2D mirrorMap;
uniform sampler2D shadowMap;
uniform mat4 mirrorVP;
uniform float width;
uniform float speed;
uniform vec3 rider;
uniform vec3 heading;
void main(){
  vec3 dir=normalize(p-cameraPosition);
  float dist=length(p-cameraPosition);
  vec2 q=p.xz*vec2(.016,.068);
  vec4 rip=texture2D(noiseMap,q+time*.021)+texture2D(noiseMap,q.yx*.42-time*.012);
  vec2 diff=(rip.rg+rip.ba-2.)*.5;
  vec4 proj=mirrorVP*vec4(p,1.);
  vec2 uv=proj.xy/proj.w*.5+.5;
  vec3 ref=texture2D(mirrorMap,clamp(uv+diff*vec2(.016,.029),.002,.998)).rgb;
  vec3 deep=mix(vec3(.026,.155,.174),vec3(.074,.39,.38),.56+diff.x*.22);
  float sunlight=texture2D(shadowMap,p.xz/width+.5).r;
  vec3 col=mix(deep*(.79+.32*sunlight),ref,.25+.74*pow(1.-abs(dir.y),2.8));
  float shine=clamp(dot(reflect(dir,normalize(vec3(diff.x*.15,1.,diff.y*.26))),sun),0.,1.);
  col+=sunlight*vec3(1.,.8,.46)*(pow(shine,43.)*.224+pow(shine,820.)*2.2);
  vec2 local=p.xz-rider.xz;
  vec2 course=normalize(heading.xz);
  float back=-dot(local,course);
  float side=abs(dot(local,vec2(-course.y,course.x)));
  col*=1.-.47*exp(-length(local*vec2(1.12,.55))-rider.y*.11);
  float surge=smoothstep(24.,112.,speed);
  float trail=abs(side-(.32-.14*surge)*back+diff.x*.52);
  float wake=exp(-abs(back)*(.13-.067*surge)-rider.y*.36)*smoothstep(-.4,.6,back)*smoothstep(2.,25.,speed);
  float foam=exp(-trail*3.9)+.28*exp(-trail*1.14)*(.5+.5*cos(16.*trail-time*5.));
  col+=vec3(.68,.96,1.)*wake*foam*(.75+diff.y+.48*surge);
  if(weather.w>.01 && dist<64.){
    vec2 cell=p.xz*1.8;
    float t=fract(time*1.74+texture2D(noiseMap,floor(cell)*.173).b);
    float rim=abs(length(fract(cell)-.5)-.46*t);
    col+=weather.w*.23*(1.-t)*(1.-smoothstep(.0,.062,rim))*(1.-smoothstep(24.,64.,dist));
  }
  gl_FragColor=vec4(haze(col,p),1.);
}`

// Soft, wind-driven wisps break up the denser fog along the base of the cliffs.
function makeClouds(scene: T.Scene, uniforms: WorldUniforms) {
  const geo = new T.PlaneGeometry(1, 1)
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
    varying vec2 tc;
    varying vec3 p, world;
    void main(){
      tc=uv-.5;
      p=modelMatrix[3].xyz;
      vec4 v=viewMatrix*vec4(p,1.);
      vec2 offset=position.xy*vec2(modelMatrix[0][0],modelMatrix[1][1]);
      world=p+vec3(offset,0.)*mat3(viewMatrix);
      v.xy+=offset;
      gl_Position=projectionMatrix*v;
    }`,
    fragmentShader:
      common +
      `
    varying vec2 tc;
    varying vec3 world;
    uniform sampler2D shadowMap;
    uniform float width;
    void main(){
      vec3 ray=p-cameraPosition;
      float k=length(ray);
      vec2 uv=tc*vec2(.31,.14)+p.xz*.01;
      float mask=fbm(uv+time*vec2(.0032,.0004))*.58+fbm(uv*2.3+vec2(time*.004,.0))*.27+fbm(uv*4.6-time*.001)*.15;
      float a=smoothstep(.38,.68,mask)*pow(max(.0,1.-4.*dot(tc,tc)),1.83);
      // Fade the fog before its plane intersects the mountain.
      float grid=float(textureSize(shadowMap,0).x);
      float rock=texture2D(shadowMap,world.xz/width*(1.-1./grid)+.5).g*255.;
      a*=smoothstep(0.,18.,world.y-rock);
      a*=smoothstep(16.,114.,k)*(1.-smoothstep(360.,790.,k));
      vec3 col=mix(lighting(vec3(.49,.66,.85)),air(normalize(ray))+.105,smoothstep(-.24,.28,tc.y+.5*mask-.22));
      gl_FragColor=vec4(col,a*mix(.39,.77,smoothstep(30.,86.,p.y)));
    }`,
  })
  // Keep the bright drifting pockets under the balconies, with another
  // broken bank high among the needles beyond the main flight route.
  const banks = [
    [-73, 17, 142, 133, 33],
    [-53, 24, 65, 105, 29],
    [83, 29, 43, 162, 48],
    [151, 38, 28, 170, 53],
    [-81, 57, -34, 159, 39],
    [55, 29, -120, 185, 48],
    [-47, 53, -89, 180, 83],
    [-140, 88, -146, 245, 80],
    [125, 85, -155, 223, 68],
    [163, 97, -232, 298, 92],
    [-58, 92, -192, 214, 74],
    [-163, 61, 135, 150, 38],
    [185, 55, 116, 165, 64],
    [-206, 95, 26, 193, 64],
    [70, 78, -309, 223, 98],
    [814, 192, -388, 285, 63],
    [950, 201, -117, 303, 69],
    [586, 201, -473, 264, 74],
    [832, 194, 17, 258, 62],
    [520, 186, -59, 194, 66],
    [-824, 20, -117, 129, 57],
    [-717, 38, -311, 219, 53],
    [-764, 63, 232, 161, 92],
    [-123, 177, -822, 363, 87],
    [206, 192, -812, 257, 81],
    [421, 32, 721, 240, 64],
  ]
  for (const [x, y, z, w, h] of banks) {
    const mist = new T.Mesh(geo, material)
    mist.position.set(x, y, z)
    mist.scale.set(w, h, 1)
    scene.add(mist)
  }
  for (let i = 0; i < 115; i++) {
    const m = new T.Mesh(geo, material)
    m.position.set(
      (random() - 0.5) * 1380,
      i % 3 === 0 ? 88 + random() * 40 : 6 + random() * 27,
      (random() - 0.5) * 1380
    )
    m.scale.set(148 + random() * 275, 32 + random() * 83, 1)
    scene.add(m)
  }
}

export type WorldUniforms = {
  time: T.IUniform<number>
  weather: T.IUniform<T.Vector4>
  cloudHeight: T.IUniform<number>
  noiseMap: T.IUniform<T.Texture>
  sun: T.IUniform<T.Vector3>
  skyMap: T.IUniform<T.Texture>
  stone: T.IUniform<T.Texture>
  crevices: T.IUniform<T.Texture>
  mirrorMap: T.IUniform<T.Texture>
  mirrorVP: T.IUniform<T.Matrix4>
  ledge: T.IUniform<T.Vector3>
  field: T.IUniform<T.Vector2>
  rider: T.IUniform<T.Vector3>
  heading: T.IUniform<T.Vector3>
  speed: T.IUniform<number>
  width?: T.IUniform<number>
  shadowMap?: T.IUniform<T.Texture>
  canopy?: T.IUniform<T.Texture>
}

export function makeWorld(
  scene: T.Scene, player: T.Vector3, heading: T.Vector3, renderer: T.WebGLRenderer,
  { trees, portraits, stone, crevices, skyMap }: ValleyAssets
) {
  const mirror = new T.WebGLRenderTarget(640, 360)
  const cam = new T.PerspectiveCamera()
  const uniforms: WorldUniforms = {
    time: { value: 0 },
    weather: { value: weatherAt(0, 'auto') },
    cloudHeight: { value: 76 },
    noiseMap: { value: makeNoise() },
    sun: { value: sun },
    skyMap: { value: skyMap },
    stone: { value: stone },
    crevices: { value: crevices },
    mirrorMap: { value: mirror.texture },
    mirrorVP: { value: new T.Matrix4() },
    ledge: { value: cliff },
    field: { value: new T.Vector2(meadow.x, meadow.z) },
    rider: { value: player },
    heading: { value: heading },
    speed: { value: 0 },
  }
  const shader = (fragmentShader: string, side: T.Side = T.FrontSide) =>
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side })
  const rock = shader(terrainShader, T.DoubleSide)
  const chunks = new ChunkStream(scene)
  const land = terrain(scene, rock, chunks)
  uniforms.width = { value: land.width }
  uniforms.shadowMap = { value: land.map }
  const sky = new T.Mesh(new T.SphereGeometry(2300, 36, 24), shader(skyShader, T.BackSide))
  const water = new T.Mesh(new T.PlaneGeometry(3400, 3400).rotateX(-Math.PI / 2), shader(waterShader))
  scene.add(sky, water)
  const fog = scene.fog = new T.FogExp2(0xd0d9dd, 0.00235)
  const key = new T.DirectionalLight(0xffe4bf, 3.65)
  key.target.position.set(0, 32, 56)
  key.position.copy(key.target.position).addScaledVector(sun, 420)
  scene.add(key.target)
  // Only the static architecture casts shadows. Bake once, not on every reflection pass.
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  key.castShadow = true
  key.shadow.mapSize.set(2048, 1024)
  Object.assign(key.shadow.camera, { left: -190, right: 190, top: 84, bottom: -84, near: 120, far: 700 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00016
  key.shadow.normalBias = 0.075
  const fill = new T.DirectionalLight(0xceddef, 0.76)
  fill.position.set(-0.65, 0.58, 0.41)
  const ambient = new T.HemisphereLight(0xfff5df, 0x4e6370, 1.25)
  scene.add(key, fill, ambient)
  const weather = uniforms.weather.value
  const target = new T.Vector4()
  const sunColor = key.color.clone(), twilight = new T.Color(0xff9e57), moonlight = new T.Color(0x7eb4ff)
  const daylight = scene.fog.color.clone(), dusk = new T.Color(0xdf9474), night = new T.Color(0x243a58)
  const rain = new T.Color(0x869ca6)
  let lastTime = 0
  function changeSky(time: number, mode: Weather) {
    weatherAt(time, mode, target)
    weather.lerp(target, 1 - Math.exp(-2.1 * (time - lastTime)))
    lastTime = time
    const { x, y, z, w } = weather
    uniforms.cloudHeight.value = 78 + 10 * Math.sin(time * 0.021) - 11 * x - 15 * w
    key.color.copy(sunColor).lerp(twilight, y).lerp(moonlight, z)
    key.intensity = 3.65 - 0.38 * x - 0.67 * y - 2.52 * z - 2.32 * w
    fill.intensity = 0.76 - 0.48 * z
    ambient.intensity = 1.25 - 0.23 * y - 0.96 * z - 0.3 * w
    ambient.color.setHex(0xfff5df).lerp(moonlight, z)
    fog.color.copy(daylight).lerp(dusk, y).lerp(night, z).lerp(rain, w)
    fog.density = 0.00235 + 0.001 * x + 0.0014 * w
  }
  const forest = plantForest(scene, uniforms, common, land, renderer, trees, chunks)
  makeClouds(scene, uniforms)
  const towers = makeHalls(scene, halls)
  const { hall, palace, garden, sail } = makeLandmarks(
    scene,
    uniforms.stone,
    uniforms.rider,
    uniforms.time,
    paintedSilk(),
    uniforms.weather
  )
  valleyStele(scene, uniforms.stone, uniforms.weather)
  const fieldVisibility = makeMeadow(scene, uniforms, chunks)
  const showTree = makeAncientTree(scene, uniforms, common, trees)
  const showHighlands = makeHighlands(scene, uniforms, common)
  const bloom = makeBlossoms(garden, uniforms)
  inscription(palace, '黄 枫 主 殿', 22.12, 4.91, 17.8)
  inscription(hall, '议 事 殿', 12.55, 1.8, 9.2)
  inscription(garden, '百 药 园', 3.83, 18.71, 4.2)
  const { updateVisitors, residents, stats: visitors } = makeVisitors(scene, uniforms, common, portraits)
  const flock = new T.Group()
  const feather = new T.MeshBasicMaterial({ color: 0x293e44, side: T.DoubleSide })
  // Each bird has two hinged wings, with a staggered beat across the flock.
  for (let i = 0; i < 13; i++) {
    const bird = new T.Group()
    const tail = Math.abs(i - 6)
    bird.position.set((i - 6) * 3.6, 2.7 * Math.sin(i * 3.4) + tail * 0.55, -tail * 4)
    for (const sign of [-1, 1]) {
      const geo = new T.BufferGeometry()
      geo.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            0,
            0,
            -0.37,
            sign * 0.82,
            0.25,
            0,
            0,
            0,
            0.46,
            0,
            0,
            0.46,
            sign * 0.82,
            0.25,
            0,
            sign * 1.69,
            0.05,
            0.44,
          ],
          3
        )
      )
      bird.add(new T.Mesh(geo, feather))
    }
    flock.add(bird)
  }
  scene.add(flock)
  shoreline(scene, rock, land)
  const highFlock = flock.clone()
  scene.add(highFlock)
  const drift = makeDrift(scene, uniforms)
  const look = new T.Vector3()
  let startled = -100
  let frame = 0
  function render(
    renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, time: number, speed: number,
    mode: Weather, listening: boolean, talking: TalkTarget
  ) {
    changeSky(time, mode)
    chunks.update(camera.position, heading, speed)
    forest.cull(camera)
    fieldVisibility()
    showTree(camera.position)
    showHighlands(camera.position)
    // Beyond the fog, even small roof tiles were reaching both render passes.
    for (const tower of towers) tower.visible = camera.position.distanceToSquared(tower.position) < 740 ** 2
    palace.visible = camera.position.distanceToSquared(palace.position) < 930 ** 2
    hall.visible = camera.position.distanceToSquared(hall.position) < 830 ** 2
    garden.visible = camera.position.distanceToSquared(garden.position) < 830 ** 2
    const reflect = frame++ % (camera.position.y > 178 ? 4 : 2) === 0
    if (reflect) {
      cam.projectionMatrix.copy(camera.projectionMatrix)
      cam.position.copy(camera.position)
      cam.position.y *= -1
      camera.getWorldDirection(look)
      look.y *= -1
      cam.lookAt(look.add(cam.position))
      cam.updateMatrixWorld()
      uniforms.mirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    }
    const speaker = updateVisitors(time, listening, talking, camera, reflect ? cam : null)
    sail(time)
    sky.position.copy(camera.position)
    water.position.set(player.x, 0, player.z)
    flock.position.set(
      Math.sin(time * 0.051) * 21,
      22 + 9 * Math.sin(time * 0.162),
      166 + Math.sin(time * 0.076) * 16
    )
    highFlock.position.set(149 * Math.sin(time * 0.051) + 16, 67 + 8 * Math.sin(time * 0.162),
      -137 + 83 * Math.sin(time * 0.076))
    highFlock.rotation.y = Math.atan2(-7.6 * Math.cos(time * 0.051), -6.31 * Math.cos(time * 0.076))
    if (speed > 8 && time - startled > 13 && player.distanceTo(flock.position) < 52) startled = time
    const age = time - startled
    uniforms.speed.value = speed
    flock.children.forEach((bird, i) => {
      const t = Math.max(0, age - (i % 4) * 0.083)
      const flee = T.MathUtils.smoothstep(t, 0, 2.8) * (1 - T.MathUtils.smoothstep(t, 4, 13))
      const side = i - 6
      bird.position.set(
        side * 3.6 + flee * (side > 0 ? 27 : -27) + flee * side * 2.9,
        2.7 * Math.sin(i * 3.4) + Math.abs(side) * 0.55 + flee * (27 + (i % 4) * 4),
        -Math.abs(side) * 4 - flee * (36 + (i % 3) * 8)
      )
      bird.rotation.y = (side > 0 ? -0.86 : 0.86) * flee
      const flap = Math.cos(4.9 * time + i * 0.93 + 4.5 * Math.min(t, 3)) * (0.51 + 0.22 * flee)
      const wings = highFlock.children[i].children
      wings[0].rotation.z = Math.cos(4.9 * time + i * 0.93) * 0.51
      wings[1].rotation.z = -wings[0].rotation.z
      bird.children[0].rotation.z = flap
      bird.children[1].rotation.z = -flap
    })
    uniforms.time.value = time
    drift.group.visible = false
    if (reflect) {
      water.visible = false
      renderer.setRenderTarget(mirror)
      renderer.render(scene, cam)
      renderer.setRenderTarget(null)
      water.visible = true
    }
    drift.group.visible = true
    drift.rain.visible = weather.w > 0.01
    drift.mist.visible = Math.abs(player.y - uniforms.cloudHeight.value) < 39
    renderer.render(scene, camera)
    return speaker
  }
  async function prepare(camera: T.PerspectiveCamera) {
    // The linear reflection target needs different programs from the canvas.
    // Compile both before takeoff, even for meshes behind the starting camera.
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(mirror)
      await renderer.compileAsync(scene, cam)
    } finally {
      renderer.setRenderTarget(previous)
    }
    await renderer.compileAsync(scene, camera)
  }
  function dispose() {
    chunks.dispose()
    key.shadow.dispose()
    mirror.dispose()
    forest.dispose()
  }
  return { prepare, render, bloom, residents, weather, visitors, stats: chunks.stats, dispose, get startled() { return startled } }
}

// Reserve the denser, smoothly joined rock surface for the large stones at
// the launch point. The banks and gravel share one low-detail instance batch.
function stoneBatch(scene: T.Scene, material: T.Material, matrices: T.Matrix4[], shade: number[], detail: number) {
  let geometry: T.BufferGeometry = new T.DodecahedronGeometry(1, detail)
  if (detail) geometry = mergeVertices(geometry.deleteAttribute('normal').deleteAttribute('uv'))
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i)
    const radius = 1 + noise(3 * x + y, 2.4 * z) * 0.23 + (detail ? noise(7 * x + y, 6 * z) * 0.06 : 0)
    vertices.setXYZ(i, x * radius, y * radius, z * radius)
  }
  geometry.computeVertexNormals()
  geometry.setAttribute('lit', new T.InstancedBufferAttribute(new Float32Array(shade), 1))
  const stones = new T.InstancedMesh(geometry, material, matrices.length)
  matrices.forEach((m, i) => stones.setMatrixAt(i, m))
  scene.add(stones)
}

function shoreline(scene: T.Scene, material: T.ShaderMaterial, land: Terrain) {
  const matrices = [],
    shade = []
  const dummy = new T.Object3D()
  for (let z = -704; z < 704; z += 5)
    for (let x = -704; x < 704; x += 5) {
      const h = ground(x, z)
      if (h < -0.9 || h > 1.7 || noise(x * 0.049, z * 0.049) < -0.32) continue
      for (let j = 0; j < 4; j++) {
        const px = x + random() * 6 - 3,
          pz = z + random() * 6 - 3
        const y = ground(px, pz)
        if (y < -0.85 || y > 2.5) continue
        const size = 0.34 + 1.21 * random()
        dummy.scale.set(size, 0.58 * size, size * (0.62 + 0.55 * random()))
        dummy.position.set(px, y - 0.13, pz)
        dummy.rotation.set(0.17 * random(), random() * 6, 0.13)
        dummy.updateMatrix()
        matrices.push(dummy.matrix.clone())
        shade.push(land.lightAt(px, pz))
      }
    }
  dressCliff(scene, matrices, shade, material)
  stoneBatch(scene, material, matrices, shade, 0)
}

// The camera starts within a few metres of the lip. Break up its silhouette
// with the same stone instances as the banks, plus one batch of windblown grass.
function dressCliff(scene: T.Scene, matrices: T.Matrix4[], shade: number[], material: T.ShaderMaterial) {
  const { time, weather } = material.uniforms
  const dummy = new T.Object3D()
  function stone(x: number, z: number, w: number, h: number, d: number) {
    z += cliff.z
    dummy.position.set(x, ground(x, z) - 0.22 * h, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.set(0.17 * random(), random() * 5, 0.13 - random() * 0.26)
    dummy.updateMatrix()
    matrices.push(dummy.matrix.clone())
    shade.push(0.56 + 0.36 * random())
  }
  const large = matrices.length
  for (const rock of [
    [-3.4, 2.6, 1.35, 0.82, 1.08],
    [-2.6, 2.36, 1.05, 0.52, 0.6],
    [-3.5, 1, 1, 0.6, 0.96],
    [4.2, 3.7, 1.4, 0.95, 1.07],
    [2.85, 3.1, 0.78, 0.54, 0.72],
    [3.5, 0.14, 1.46, 0.38, 0.8],
    [-1.74, 0.22, 1.07, 0.19, 1.06],
    [1.52, 0.12, 0.81, 0.18, 0.74],
  ] satisfies [number, number, number, number, number][])
    stone(...rock)
  stoneBatch(scene, material, matrices.splice(large), shade.splice(large), 3)
  for (let i = 0; i < 370; i++) {
    const x = (random() - 0.5) * 10,
      z = random() * 8
    const edge = Math.abs(x) > 1.08 && (z < 0.5 || Math.abs(x) > 1.73)
    const size = edge ? 0.046 + 0.43 * random() ** 3 : 0.014 + 0.085 * random() ** 3
    if (Math.abs(x) > 0.27) stone(x, z, size, size * (0.25 + random() * 0.36), size * 0.8)
  }
  const positions: number[] = [],
    colors: number[] = []
  function vertex(x: number, y: number, z: number, color: number[], light: number) {
    positions.push(x, y, z)
    colors.push(color[0] * light, color[1] * light, color[2] * light)
  }
  for (let i = 0; i < 570; i++) {
    const x = (random() - 0.5) * 10,
      z = cliff.z + random() * 8
    const density = T.MathUtils.smoothstep(Math.abs(x) + 0.52 * noise(x, z), 0.57, 2.6)
    if (density < 0.04) continue
    const amber = random() < 0.24
    const color = amber ? [0.96, 0.66, 0.27] : random() < 0.47 ? [0.63, 0.66, 0.27] : [0.32, 0.49, 0.25]
    const size = (0.13 + random() * 0.45) * density
    const sun = 0.6 + 0.49 * random()
    for (let j = 0; j < 19; j++) {
      const px = x + (random() - 0.5) * 0.34,
        pz = z + (random() - 0.5) * 0.34
      const py = ground(px, pz) - 0.024
      const h = size * (0.4 + 0.72 * random()),
        a = random() * 6.28
      const w = 0.004 + 0.018 * h
      const dx = h * (0.69 * Math.cos(a) + 0.26),
        dz = h * 0.67 * Math.sin(a)
      const tipX = px + dx,
        tipZ = pz + dz
      const midX = px + 0.32 * dx,
        midY = py + 0.61 * h,
        midZ = pz + 0.32 * dz
      const intensity = sun * (0.63 + random() * 0.5)
      const middle = intensity * 0.66
      vertex(px - w, py, pz, color, 0.19)
      vertex(px + w, py, pz, color, 0.23)
      vertex(midX - w * 0.61, midY, midZ, color, middle)
      vertex(px + w, py, pz, color, 0.23)
      vertex(midX + w * 0.61, midY, midZ, color, middle)
      vertex(midX - w * 0.61, midY, midZ, color, middle)
      vertex(midX - w * 0.61, midY, midZ, color, middle)
      vertex(midX + w * 0.61, midY, midZ, color, middle)
      vertex(tipX, py + h, tipZ, color, intensity)
      if (amber && j % 4 === 0 && h > 0.15) {
        vertex(tipX - w * 0.67, py + h, tipZ, color, intensity)
        vertex(tipX + w * 0.67, py + h, tipZ, color, intensity)
        vertex(tipX + dx * 0.22, py + h * 1.15, tipZ + dz * 0.22, color, intensity * 1.23)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const grass = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { time, weather, height: { value: cliff.y } },
      side: T.DoubleSide,
      vertexShader: `
      uniform float time,height;
      uniform vec4 weather;
      attribute vec3 color;
      varying vec3 tint;
      void main(){
        tint=color*(vec3(1.)-vec3(.68,.51,.31)*weather.z-vec3(.29,.19,.12)*weather.w);
        vec3 v=position;
        float breeze=sin(3.*time+v.z*1.5+.6*v.x)+.55*sin(4.2*time+3.9*v.x);
        v.x+=breeze*.085*clamp(v.y-height,0.,.8);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }`,
      fragmentShader: `
      varying vec3 tint;
      void main(){gl_FragColor=vec4(tint,1.);}
    `,
    })
  )
  scene.add(grass)
}
