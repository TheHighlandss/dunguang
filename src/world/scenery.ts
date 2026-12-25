import type { ValleyAssets } from '../core/assets.ts'
import type { Weather } from '../core/channel.ts'
import type { TalkTarget } from '../story/tales.ts'
import { weatherAt } from './environment/almanac.ts'
import { makeDrift } from './environment/drift.ts'
import { fractureMap } from './environment/rock.ts'
import { cloudBanks, cloudField } from './environment/clouds.ts'
import { paintedSilk } from '../ferry/airship.ts'
import { makeMeadow } from './vegetation/meadow.ts'
import { makeAncientTree } from './vegetation/ancient-tree.ts'
import { makeHorizon } from './environment/horizon.ts'
import { makeHighlands } from './environment/highlands.ts'
import { abode, eastPeak, makeSkyCrags } from './sky-crags.ts'
import { makeRetreats } from './retreats.ts'
import { gardenSpring } from './environment/garden-spring.ts'
import { makeBlossoms } from './vegetation/blossom.ts'
import { gardenEdge } from './vegetation/garden-edge.ts'
import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ChunkStream } from '../core/chunks.ts'
import { type Terrain, basinZ, boundary, cliff, stele, meadow, random, terrain, sun, halls, ground, noise } from './valley.ts'
import { plantForest } from './vegetation/forest.ts'
import { streamLife } from './vegetation/stream-life.ts'
import { bankX, bankZ, ravine, spring } from './ravine.ts'
import { makeVisitors } from '../npc/visitors.ts'
import { makeLandmarks } from './landmarks.ts'
import { gardenSeal, inscription } from './inscriptions.ts'
import { palaceArt } from './palace.ts'
import { valleyStele } from './stele.ts'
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
const atmosphere = `
uniform sampler2D noiseMap;
uniform sampler2D shadowMap;
uniform float width;
const float basinZ = ${basinZ.toFixed(1)};
uniform vec3 sun;
uniform vec4 weather;
uniform float cloudHeight;
vec3 lighting(vec3 color) {
  color*=vec3(1.)+weather.x*vec3(.05,-.01,-.03)+weather.y*vec3(.21,-.16,-.28);
  color=mix(color,color*vec3(.31,.46,.71)+vec3(.008,.021,.046),weather.z);
  return mix(color,color*vec3(.61,.74,.82)+vec3(.027,.039,.047),weather.w);
}
uniform float time;
float fbm(vec2 q){
  return dot(texture2D(noiseMap,q),vec4(.52,.26,.14,.08));
}
vec3 air(vec3 d){
  float s=max(0.,dot(d,sun));
  vec3 sky=mix(vec3(.55,.715,.846),vec3(.95,.843,.719),pow(s,6.));
  sky=mix(sky,mix(vec3(.59,.697,.765),vec3(1.,.835,.61),pow(s,8.)),weather.x);
  sky=mix(sky,mix(vec3(.545,.409,.514),vec3(1.,.592,.275),s*s*s*s),weather.y);
  sky=mix(sky,vec3(.099,.172,.29),weather.z);
  return mix(sky,vec3(.52,.606,.65),weather.w);
}
vec3 terrainLight(vec2 xz){
  float grid=float(textureSize(shadowMap,0).x);
  return texture2D(shadowMap,(xz-vec2(0.,basinZ))/width*(1.-1./grid)+.5).rgb;
}
float sunlightAt(float y, float encoded){
  return smoothstep(-14.,19.,y-encoded*510.);
}
vec3 cloudLight(float exposure, float glow){
  vec3 shade=mix(vec3(.373,.498,.61),vec3(.57,.563,.59),glow);
  vec3 lit=mix(vec3(.953,.969,.998),vec3(1.07,.933,.752),glow);
  return lighting(mix(shade,lit,exposure));
}
// A soft fan of gaps between high clouds. Use the sun's tangent plane so
// the bands continue from the sky into the mist and reflect on the water.
float shafts(vec3 d){
  vec3 across=d-sun*dot(sun,d);
  vec2 angle=vec2(dot(across.xz,normalize(vec2(-sun.z,sun.x))),across.y);
  float radius=length(angle);
  float gaps=fbm(.51*angle/max(.038,radius)+vec2(.0017*time,.31));
  return smoothstep(.24,.77,gaps)*smoothstep(.035,.15,radius);
}
float sanctuaryMist(vec2 xz){
  vec2 basin=(xz-vec2(-155.,-457.))/vec2(356.,235.);
  return 1.-smoothstep(.24,1.,dot(basin,basin));
}
vec3 aerialPerspective(vec3 color,vec3 point){
  vec3 ray=point-cameraPosition;
  float dist=length(ray);
  vec3 d=ray/max(dist,.01);
  vec3 tint=air(d);
  float phase=pow(max(0.,dot(sun,d)),13.);
  float clear=(1.-weather.z)*(1.-weather.w);
  // Sample the precomputed mountain shadow through the air. Positions are
  // in world space so the lit gaps follow the ridges even in the lake mirror.
  float light=0., valley=0.;
  bool shaftsVisible=phase*clear>.002;
  for(int i=0;i<3;i++){
    vec3 q=cameraPosition+ray*(.2+.315*float(i));
    if(shaftsVisible)light+=sunlightAt(q.y,terrainLight(q.xz).b);
    float h=q.y-24.;
    valley+=exp(-h*h*.00065);
  }
  light*=.33333;
  vec3 mid=cameraPosition+.54*ray;
  vec2 projected=mid.xz-mid.y*sun.xz/sun.y;
  float breaks=smoothstep(.28,.76,fbm(projected*.00085+vec2(.00046*time,.17)));
  float depth=dist*(.00134+.00054*weather.x+.00148*weather.w+
      (.00043+.00048*weather.x)*valley*(.48+breaks));
  float fog=1.-exp(-depth*(1.-.27*smoothstep(145.,456.,mid.y)));
  float beam=light*(.54+.46*breaks)*clear;
  vec3 scatter=mix(tint*vec3(.39,.58,.73),tint,smoothstep(.07,.92,fog));
  scatter=mix(scatter,vec3(1.1,.92,.72),phase*beam*.62);
  vec3 col=mix(color,scatter,fog);
  float rays=shaftsVisible?shafts(d):0.;
  col+=phase*beam*vec3(.299,.231,.159)*(.49+rays)*(1.-exp(-dist*.005));
  // Keep a cooler silhouette above the warm, densely scattering valley.
  float ridge=smoothstep(820.,1730.,dist)*smoothstep(96.,383.,point.y);
  col*=1.-ridge*clear*vec3(.163,.122,.068);
  // On a grazing view the horizontal cloud layers disappear. Scatter
  // light through the gap below the terraces, fading out at close range.
  float mist=sanctuaryMist(point.xz)*smoothstep(30.,212.,dist);
  mist*=1.-smoothstep(1.,49.,abs(point.y-cloudHeight-9.*breaks));
  col=mix(col,tint,mist*(.38+.43*breaks));
  // Two broken banks fade independently when the camera crosses them.
  if(cameraPosition.y>cloudHeight-21. && ray.y<0.){
    for(int i=0;i<2;i++){
      float layer=float(i);
      float l=(cameraPosition.y-cloudHeight+21.-layer*21.)/max(.015,-d.y);
      float fade=smoothstep(6.,120.,l)*smoothstep(0.,70.,dist-l)*smoothstep(.03,.24,-d.y);
      if(fade>0.){
        vec3 q=cameraPosition+d*l;
        vec2 st=q.xz*.00131+vec2(-.001*time,.013)+layer*.43;
        vec2 curl=texture2D(noiseMap,st*2.9).rg-.5;
        st+=curl*.009;
        float base=fbm(st);
        float bank=base+.15*curl.x+.075*curl.y;
        float edge=base-fbm(st+.015*sun.xz);
        float cap=smoothstep(.16,.84,bank+edge*1.13);
        vec3 cloud=cloudLight(cap,min(1.,phase+.31*weather.x));
        cloud=mix(cloud,tint,smoothstep(120.,980.,l));
        // The northern basin catches a deeper sea of cloud below the pier.
        float density=smoothstep(.34+.09*layer,.74,bank+.18*sanctuaryMist(q.xz));
        col=mix(col,cloud,density*fade*mix(.58,.93,smoothstep(90.,212.,cameraPosition.y)));
      }
    }
  }
  return col;
}
`
const common = atmosphere + `
varying vec3 p;
vec3 haze(vec3 color,vec3 point){
  return aerialPerspective(lighting(color),point);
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
uniform highp sampler3D cloudMap;
void main(){
  vec3 d=normalize(p-cameraPosition);
  float up=max(.0,d.y);
  float s=max(0.,dot(d,sun));
  float u=.59473+(atan(d.x,-d.z)-.1616)*.159155;
  float v=.5-atan(up*4.26,length(d.xz))*.31831;
  vec3 hdr=texture2D(skyMap,vec2(fract(u),v)).rgb;
  // Compress the HDR sun before tinting it. Preserve the cloud detail
  // around the disk instead of clipping all three channels to white.
  float radiance=dot(hdr,vec3(.26,.63,.11));
  float clouds=sqrt(radiance/(radiance+1.13));
  float gold=pow(s,8.)*(.58+.42*max(weather.x,weather.y));
  vec3 clearSky=mix(vec3(.29,.514,.748),vec3(.954,.704,.416),gold);
  clearSky=mix(clearSky,vec3(.33,.28,.49)+gold*vec3(.57,.171,-.31),weather.y);
  vec3 sunward=mix(vec3(1.,.975,.9),vec3(1.12,.893,.683),gold);
  sunward=mix(sunward,vec3(1.09,.63,.32),weather.y);
  vec3 sky=mix(clearSky,sunward,smoothstep(.56,.966,clouds));
  sky*=.54+.56*clouds;
  // A thin, wind-driven layer breaks up the very broad HDR clouds.
  vec2 st=d.xz/(.24+up)*.27+vec2(.00053*time,.057);
  float detail=fbm(st*2.43);
  vec2 vapor=texture(cloudMap,d*1.32+vec3(.00053*time,0.,.12)+.084*(detail-.5)).rg;
  float mass=fbm(st);
  float billow=.44*mass+.37*vapor.r+.19*detail-.081*pow(s,78.);
  vec2 toSun=sun.xz/(.24+sun.y)-d.xz/(.24+up);
  float rim=mass-fbm(st+toSun*(.025/max(.03,length(toSun))));
  vec3 cloud=mix(vec3(.302,.374,.478),sunward,smoothstep(.34,.91,billow+rim*.72+.33*(vapor.g-.19)));
  cloud+=sunward*gold*(.52-.52*smoothstep(.47,.69,billow));
  sky=mix(sky,cloud,smoothstep(.386,.55,billow)*.89);
  sky=mix(air(d),sky,smoothstep(.036,.311,up));
  sky+=vec3(.224,.167,.093)*pow(s,23.)*(.31+shafts(d))+vec3(.21,.182,.154)*pow(s,226.);
  sky=mix(sky,vec3(1.,1.,.953),smoothstep(.99948,.99965,s));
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
uniform vec2 field, marker;
varying float hollow;
uniform sampler2D stone;
uniform sampler2D canopy;
#ifdef OUTER_RANGE
varying vec2 soil;
#endif
uniform sampler2D crevices;
uniform sampler2D fractures;
varying vec3 norm;
varying float shadow;
void main(){
  if(p.y<0.)discard;
  vec3 d=normalize(p-cameraPosition);
  vec3 n=normalize(norm);
  if(n.y<0. && hollow>=0.)n=-n;
  vec3 local=p-ledge;
  float top=1.-smoothstep(14.,20.,length(vec3(local.x,local.y*2.,local.z-12.)));
  // The adjoining vertical face shares the rim vertices with the flat top.
  // Use the actual top normal here so triplanar mapping cannot stretch over it.
  if(top>0. && abs(local.y)<.015)n=vec3(0.,1.,0.);
  vec3 w=pow(abs(n),vec3(4.));
  w/=w.x+w.y+w.z;
  float cliff=(1.-smoothstep(.32,.9,n.y))*smoothstep(0.,24.,p.y);
  // Bend the fault lines with the hillside. Cross two scales of stone
  // so neither the long ribs nor the small chips tile along a sheer wall.
  vec3 q=p*vec3(.034,.021,.034);
  vec3 stress=texture2D(noiseMap,vec2(p.x+.67*p.z,p.y*.43)*.0043).rgb-.5;
  q+=cliff*(.041*stress+.014*stress.zxy);
  vec3 stoneColor=texture2D(stone,q.zy).rgb*w.x+texture2D(stone,q.xz).rgb*w.y+texture2D(stone,q.xy).rgb*w.z;
  vec2 surface=(abs(n.x)>abs(n.z)?q.zy:q.xy);
  if(n.y>.77)surface=q.xz;
  float dist=length(p-cameraPosition);
  float close=1.-smoothstep(35.,210.,dist);
  vec3 detail=vec3(.47);
  vec2 cracks=texture2D(crevices,surface).rg*2.-1.;
  // Match the normal-map axes to the dominant projection. The fine layer
  // uses the same coordinates as the close-range stone colour.
  vec2 relief=cracks;
  if(close>0.){
    detail=texture2D(stone,surface*4.15).rgb;
    relief+=close*(texture2D(crevices,surface*4.15).rg-.5)*1.15;
  }
  vec3 slope=abs(n.x)>abs(n.z)?vec3(0.,relief.y,relief.x):vec3(relief,0.);
  if(n.y>.77)slope=vec3(relief.x,0.,relief.y);
  vec2 joint=vec2(1.,.55);
  if(cliff>0.){
    vec2 bed=vec2(dot(p.xz,vec2(.041,.027)),p.y*.0096)+stress.xy*.058;
    vec2 cleft=vec2(dot(p.xz,vec2(-.055,.065)),p.y*.043)+stress.yz*.052;
    vec4 a=texture2D(fractures,bed), b=texture2D(fractures,cleft);
    joint=.59*a.ba+.41*b.ba;
    vec2 bevel=vec2(a.r,b.r)*2.-1.;
    slope+=cliff*vec3(.78*bevel.x-.43*bevel.y,.5*a.g+.36*b.g-.43,.51*bevel.x+.46*bevel.y);
  }
  vec3 perturbed=normalize(n+.83*(slope-n*dot(n,slope)));
  float mottling=fbm(p.xz*.009);
  float moss=smoothstep(.49,.99,n.y+.52*(mottling-.5)+cracks.y*.33);
  float gravel=smoothstep(-.2,2.8,p.y);
  vec3 albedo=stoneColor*(.87+.34*mottling)*mix(vec3(1.),detail*1.8,.69*close);
  vec3 grass=mix(vec3(.073,.126,.071),vec3(.354,.282,.097),smoothstep(.3,.76,mottling));
  albedo=mix(albedo,grass*(.23+1.72*stoneColor.g),moss*gravel);
  float direct=max(.0,dot(perturbed,sun))*shadow;
  float ridges=fbm(vec2(p.x+p.z*.77,p.y*.2)*.066);
  float weathering=(.44+1.17*joint.y)*(.54+.46*joint.x);
  albedo*=mix(1.,(.53+.99*ridges)*weathering,cliff);
  float seep=smoothstep(.32,.77,1.-ridges+.21*stress.r-.3*joint.x);
  float ledgeMoss=smoothstep(.33,.73,perturbed.y+.42*seep+.24*(mottling-.5));
  albedo*=mix(vec3(1.),vec3(.61,.768,.71),cliff*seep);
  albedo=mix(albedo,grass*(.45+1.38*stoneColor.g),ledgeMoss*cliff*.78);
  float side=max(0.,dot(perturbed,normalize(vec3(.69,.58,-.24))));
  direct+=cliff*(.093+.59*pow(side,1.6))*(.39+.61*shadow);
  direct*=mix(1.,.53+.4*joint.x,cliff);
  albedo*=mix(vec3(1.),vec3(.98,1.06,1.12),cliff);

  float strata=fbm(vec2(p.x+p.z*.74,p.y*.22+p.z*.08)*.018);
  albedo*=.21+1.19*strata+.35*detail.g;
  albedo*=.71+.52*smoothstep(.26,.72,stoneColor.r);
  float cracksAO=clamp(.46+stress.g*.52+.18*(stoneColor.g-.42),.12,.96);
  albedo*=.64+.84*cracksAO;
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
  vec2 massif=(p.xz-vec2(-190.,-555.))/vec2(331.,244.);
  float granite=cliff*(1.-smoothstep(.31,1.,dot(massif,massif)));
  albedo*=mix(vec3(1.),vec3(1.46,1.15,.95),granite);
  direct+=granite*side*(.17+.46*shadow)*joint.x;
  float bands=.5+.5*sin(p.y*.32+strata*5.+p.x*.024);
  albedo*=mix(vec3(1.),vec3(1.04+.24*bands,.82+.19*bands,.64+.17*bands),west*cliff);
  vec2 slopeUV=(p.xz-vec2(${eastPeak.x},${eastPeak.z}))/vec2(${eastPeak.rx},${eastPeak.rz});
  float grove=1.-smoothstep(.34,1.,dot(slopeUV,slopeUV));
  float ridge=smoothstep(548.,791.,-p.z)*(1.-smoothstep(1040.,1290.,-p.z));
  // A broken treeline leaves bare rock in the gullies. The south face
  // above the ravine stays green even at the crown.
  float leaf=smoothstep(.22,.76,n.y+.34*(mottling-.5)+.23*seep);
  vec3 canopyFall=mix(vec3(.112,.152,.062),vec3(.43,.208,.046),smoothstep(.43,.73,strata));
  vec3 canopyGreen=mix(vec3(.054,.134,.068),vec3(.223,.326,.094),smoothstep(.23,.76,mottling));
  float autumn=ridge*(1.-smoothstep(231.,337.,p.y))*smoothstep(65.,145.,p.y);
  albedo=mix(albedo,mix(canopyFall,canopyGreen,grove)*(.39+1.31*detail.g+.31*joint.y),
    leaf*max(.54*autumn,.87*grove));
  vec2 brook=(p.xz-vec2(555.,-321.))/vec2(284.,302.);
  float bank=(1.-smoothstep(.61,1.11,dot(brook,brook)))*(1.-smoothstep(7.,19.,p.y));
  albedo=mix(albedo,(vec3(.245,.352,.105)+vec3(.133,.096,.056)*mottling)*(.39+1.29*detail.g),bank*gravel);
  direct+=bank*.36*smoothstep(.26,.69,detail.g+.28*mottling);
  float frost=ridge*(1.-grove)*smoothstep(332.,375.,p.y+55.*(strata-.51)+21.*(n.y-.54));
  float snow=.78*frost*smoothstep(.28,.79,n.y+.29*cracks.y);
  albedo=mix(albedo,vec3(.81,.84,.84)*(.84+.28*mottling),snow);
  direct*=1.-snow*.32;
  vec3 herbs=mix(vec3(.22,.307,.087),vec3(.46,.45,.193),mottling);
  albedo=mix(albedo,herbs*(.5+1.06*detail.g+.27*mottling),max(0.,hollow));
  #ifdef OUTER_RANGE
    float seams=sin(p.y*.28+strata*4.+p.x*.018);
    albedo*=mix(vec3(1.),vec3(1.39+.17*seams,.82+.08*seams,.63),smoothstep(1340.,1640.,-p.x));
    vec3 ochre=mix(vec3(.47,.29,.12),vec3(.96,.74,.34),mottling);
    albedo=mix(albedo,ochre*(.42+.97*stoneColor.g),soil.x);
    albedo=mix(albedo,vec3(.32,.24,.17)*(.65+stoneColor.r),soil.y);
    float terraces=abs(p.x-82.+22.*sin(p.z*.021))+p.z*.31+13.*mottling;
    float fields=(1.-smoothstep(171.,211.,abs(p.x-82.)))*smoothstep(577.,623.,p.z)*(1.-smoothstep(814.,890.,p.z));
    float crop=smoothstep(.33,.66,mottling+.19*sin(.29*floor(terraces*.066)));
    vec3 rice=mix(vec3(.39,.48,.14),vec3(.81,.61,.2),crop)*(.65+.35*smoothstep(.0,.16,fract(terraces*.066)));
    albedo=mix(albedo,rice*(.58+stoneColor.g),fields*smoothstep(.65,.89,n.y));
    direct+=.22*soil.x+.11*soil.y+.12*fields;
    float shade=0.;
  #else
    float shade=texture2D(canopy,vec2(p.x,basinZ-p.z)/width+.5).r;
  #endif
  direct*=1.-shade*.88;
  albedo*=1.-shade*.47;
  float ao=mix(.65,1.,n.y)*(.74+.26*shadow);
  vec3 col=albedo*(vec3(.48,.679,.79)*ao+vec3(1.45,1.17,.833)*direct);
  vec3 yard=p-vec3(${abode.x},${abode.y},${abode.z+23});
  if(dot(yard,yard)<2304.){
    float lawn=1.-smoothstep(.48,1.,length(yard*vec3(.026,.1,.034))+.2*cracks.x);
    vec3 turf=mix(vec3(.10,.18,.046),vec3(.37,.32,.102),smoothstep(.3,.77,detail.g+.38*(mottling-.5)));
    col=mix(col,turf*(.53+.62*detail.g+.26*direct)*(1.-.51*shade),.73*lawn);
  }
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
    float edge=min(abs(local.x)-1.7,length(vec2(min(local.x,0.),local.z-5.55))-1.);
    float path=1.-smoothstep(-.25,1.27,edge+grit.g-.42);
    vec3 slab=rock*(.42+grit*.79)*(.68+.62*fissure);
    slab*=mix(vec3(.53,.68,.34),vec3(.74,.67,.54),path);
    float relief=clamp(local.y*3.,0.,1.);
    slab*=mix(1.,.43+.86*direct+.25*abs(n.x),relief);
    col=mix(col,slab+vec3(.04,.06,.054),top*(.57+.36*path));
    vec2 foot=p.xz-marker;
    float base=length(foot*vec2(.54,.82));
    float across=abs(foot.x+.16*foot.y);
    float penumbra=(1.-smoothstep(1.16,1.97,across))*smoothstep(-.52,.7,foot.y)*(1.-smoothstep(8.,18.,foot.y));
    col*=1.-.56*(1.-smoothstep(.48,1.56,base))-.28*penumbra;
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
uniform mat4 mirrorVP;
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
  vec2 brook=(p.xz-vec2(555.,-321.))/vec2(284.,302.);
  float creek=1.-smoothstep(.62,1.15,dot(brook,brook));
  deep+=vec3(.025,.126,.082)*creek;
  float sunlight=terrainLight(p.xz).r*(1.-weather.w)*(1.-weather.z);
  vec3 col=mix(deep*(.79+.32*sunlight),ref,.25+(.74-.18*creek)*pow(1.-abs(dir.y),2.8));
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
    uniform vec3 sun;
    varying vec2 tc;
    varying float puff, fade, glow;
    varying vec3 p, world;
    void main(){
      tc=uv-.5;
      p=modelMatrix[3].xyz;
      float span=modelMatrix[0][0];
      vec3 ray=p-cameraPosition;
      float k=length(ray);
      // Dissolve large wisps before they fill the view. Cull fully faded
      // quads here, before their noise is sampled in either render pass.
      fade=smoothstep(.21,.79,k/span)*(1.-smoothstep(360.,790.,k));
      if(fade==0.){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      puff=1.-smoothstep(184.,338.,span);
      glow=pow(max(0.,dot(ray/k,sun)),8.);
      vec4 v=viewMatrix*vec4(p,1.);
      vec2 offset=position.xy*vec2(span,modelMatrix[1][1]);
      world=p+vec3(offset,0.)*mat3(viewMatrix);
      v.xy+=offset;
      gl_Position=projectionMatrix*v;
    }`,
    fragmentShader:
      common +
      `
    varying vec2 tc;
    varying vec3 world;
    varying float puff, fade, glow;
    void main(){
      vec2 uv=tc*vec2(.43,.156)+p.xz*.01;
      float curls=fbm(uv*4.6-time*.001);
      uv+=.028*(curls-.5);
      float mask=fbm(uv+time*vec2(.0032,.0004))*.58+fbm(uv*2.3+vec2(time*.004,.0))*.27+curls*.15;
      float body=1.-4.*dot(tc,tc);
      float density=mask+.32*body;
      float a=smoothstep(.60-.055*puff,.94-.115*puff,density)*smoothstep(.0,.67,body);
      // Fade the fog before its plane intersects the mountain.
      vec3 terrain=terrainLight(world.xz);
      a*=smoothstep(0.,18.,world.y-terrain.g*255.);
      float lit=sunlightAt(world.y,terrain.b);
      float cap=smoothstep(-.15,.21,tc.y+.42*mask-.23+.087*lit+.22*(curls-.5));
      vec3 col=cloudLight(cap*(.72+.28*lit),glow);
      float rim=puff*(1.-smoothstep(.62,.86,density))*smoothstep(-.16,.13,tc.y);
      col+=vec3(.28,.196,.132)*glow*lit*(.54*cap+rim)*(1.-weather.z)*(1.-weather.w);
      float opacity=.46+.21*puff+.21*smoothstep(30.,86.,p.y);
      gl_FragColor=vec4(col,a*fade*opacity*(1.-.22*weather.w-.17*weather.z));
    }`,
  })
  // Keep the bright drifting pockets under the balconies, with another
  // broken bank high among the needles beyond the main flight route.
  const banks = [
    [-43, 22, 93, 126, 51],
    [41, 29, 84, 106, 44],
    [3, 25, 35, 164, 58],
    [58, 49, 2, 143, 53],
    [-27, 57, -112, 155, 65],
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
    [-133, 78, -333, 217, 62],
    [-250, 86, -404, 184, 81],
    [-39, 85, -431, 158, 63],
    [-329, 132, -503, 255, 63],
    [-88, 149, -561, 247, 67],
    [-276, 213, -588, 295, 57],
    [814, 192, -388, 285, 63],
    [884, 204, -240, 180, 51],
    [965, 204, -315, 193, 60],
    [919, 209, -53, 190, 53],
    [862, 196, -148, 149, 72],
    [1043, 202, -241, 203, 76],
    [962, 196, -201, 181, 69],
    [910, 214, -357, 174, 61],
    [950, 201, -117, 303, 69],
    [586, 201, -473, 264, 74],
    [832, 194, 17, 258, 62],
    [520, 186, -59, 194, 66],
    [-824, 20, -117, 129, 57],
    [-717, 38, -311, 219, 53],
    [-764, 63, 232, 161, 92],
    [-123, 177, -822, 363, 87],
    [206, 192, -812, 257, 81],
    [-756, 187, -503, 187, 38],
    [-703, 256, -558, 248, 31],
    [651, 191, -1504, 196, 48],
    [739, 268, -1587, 178, 29],
    [101, 198, -1950, 171, 40],
    [233, 202, -1859, 186, 49],
    [421, 32, 721, 240, 64],
  ]
  const volume = cloudBanks(uniforms, atmosphere)
  const box = new T.BoxGeometry()
  for (const [x, y, z, w, h] of banks) {
    const wispy = h < 36 || w > 238
    const mist = wispy ? new T.Mesh(geo, material) : new T.Mesh(box, volume)
    mist.position.set(x, y, z)
    if (wispy) mist.scale.set(w, h, 1)
    else mist.scale.set(w * .85, h * .94, w * .44)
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
  cloudMap: T.IUniform<T.Data3DTexture>
  sun: T.IUniform<T.Vector3>
  skyMap: T.IUniform<T.Texture>
  stone: T.IUniform<T.Texture>
  crevices: T.IUniform<T.Texture>
  fractures: T.IUniform<T.Texture>
  mirrorMap: T.IUniform<T.Texture>
  mirrorVP: T.IUniform<T.Matrix4>
  ledge: T.IUniform<T.Vector3>
  marker: T.IUniform<T.Vector2>
  field: T.IUniform<T.Vector2>
  rider: T.IUniform<T.Vector3>
  heading: T.IUniform<T.Vector3>
  speed: T.IUniform<number>
  width?: T.IUniform<number>
  shadowMap?: T.IUniform<T.Texture>
  canopy?: T.IUniform<T.Texture>
}

// The lowest corner of the frustum must reach lake level. Include camera
// roll and keep the conservative path for off-centre dialogue cameras.
export function canSeeLake(camera: T.PerspectiveCamera) {
  if (camera.view?.enabled) return true
  const m = camera.matrixWorld.elements, projection = camera.projectionMatrix.elements
  const slope = -m[9] - Math.abs(m[1] / projection[0]) - Math.abs(m[5] / projection[5])
  return camera.position.y + Math.min(0, slope) * camera.far <= 0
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
    cloudMap: { value: cloudField() },
    sun: { value: sun },
    skyMap: { value: skyMap },
    stone: { value: stone },
    crevices: { value: crevices },
    fractures: { value: fractureMap() },
    mirrorMap: { value: mirror.texture },
    mirrorVP: { value: new T.Matrix4() },
    ledge: { value: cliff },
    marker: { value: new T.Vector2(stele.x, stele.z) },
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
  makeSkyCrags(scene, rock)
  const retreats = makeRetreats(scene, uniforms, common, rock)
  uniforms.width = { value: land.width }
  uniforms.shadowMap = { value: land.map }
  const sky = new T.Mesh(new T.SphereGeometry(2300, 36, 24), shader(skyShader, T.BackSide))
  const water = new T.Mesh(new T.PlaneGeometry(3400, 3400).rotateX(-Math.PI / 2), shader(waterShader))
  water.position.z = basinZ
  scene.add(sky, water)
  const fog = scene.fog = new T.FogExp2(0xd0d9dd, 0.00235)
  const key = new T.DirectionalLight(0xffe8c6, 3.65)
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
  const fill = new T.DirectionalLight(0xc6dcef, 0.76)
  fill.position.set(-0.65, 0.58, 0.41)
  const ambient = new T.HemisphereLight(0xfff5df, 0x4e6370, 1.25)
  scene.add(key, fill, ambient)
  const weather = uniforms.weather.value
  const target = new T.Vector4()
  const sunColor = key.color.clone(), sunrise = new T.Color(0xffce91)
  const twilight = new T.Color(0xff9e57), moonlight = new T.Color(0x7eb4ff)
  const daylight = scene.fog.color.clone(), dusk = new T.Color(0xdf9474), night = new T.Color(0x243a58)
  const rain = new T.Color(0x869ca6)
  let lastTime = 0
  function changeSky(time: number, mode: Weather) {
    weatherAt(time, mode, target)
    weather.lerp(target, 1 - Math.exp(-2.1 * (time - lastTime)))
    lastTime = time
    const { x, y, z, w } = weather
    uniforms.cloudHeight.value = 78 + 10 * Math.sin(time * 0.021) - 11 * x - 15 * w
    key.color.copy(sunColor).lerp(sunrise, x).lerp(twilight, y).lerp(moonlight, z).lerp(daylight, w)
    key.intensity = 3.85 + 0.17 * x - 0.87 * y - 2.72 * z - 2.52 * w
    fill.intensity = 0.76 - 0.48 * z
    ambient.intensity = 1.25 - 0.23 * y - 0.96 * z - 0.3 * w
    ambient.color.setHex(0xfff5df).lerp(moonlight, z)
    fog.color.copy(daylight).lerp(dusk, y).lerp(night, z).lerp(rain, w)
    fog.density = 0.00235 + 0.001 * x + 0.0014 * w
  }
  const forest = plantForest(scene, uniforms, common, land, renderer, trees, chunks)
  makeHorizon(scene, land, uniforms, common, rock, forest.distantGrove)
  makeClouds(scene, uniforms)
  // Lambert materials already receive the weather-dependent key and fill.
  // Apply the same air as the terrain after their own lighting and colour conversion.
  function buildingFog(shader: T.WebGLProgramParametersWithUniforms) {
    const { noiseMap, shadowMap, width, sun, time, weather, cloudHeight } = uniforms
    Object.assign(shader.uniforms, { noiseMap, shadowMap, width, sun, time, weather, cloudHeight })
    shader.fragmentShader = atmosphere + shader.fragmentShader.replace(
      '#include <fog_fragment>',
      'gl_FragColor.rgb=aerialPerspective(gl_FragColor.rgb,cameraPosition-vViewPosition*mat3(viewMatrix));'
    )
  }
  const towers = makeHalls(scene, halls, buildingFog)
  const { hall, palace, furnishings, peaks, garden, sail } = makeLandmarks(
    scene,
    uniforms.stone,
    uniforms.rider,
    uniforms.time,
    paintedSilk(),
    buildingFog
  )
  palaceArt(palace, furnishings)
  inscription(palace, '黃楓主殿', 19.84, -14.20, 8.25)
  inscription(peaks.forge, '百機堂', 6.44, .21, 7.04)
  inscription(peaks.school, '傳功堂', 8.35, -3.43, 7.7)
  towers.push(peaks.forge, peaks.school, peaks.homes, peaks.lane, ...peaks.bridges)
  valleyStele(scene, uniforms, common)
  const fieldVisibility = makeMeadow(scene, uniforms, chunks)
  const showTree = makeAncientTree(scene, uniforms, common, trees)
  const showBanyan = makeAncientTree(scene, uniforms, common, trees, true)
  const showHighlands = makeHighlands(scene, uniforms, common)
  const bloom = makeBlossoms(garden, uniforms)
  inscription(hall, '議事殿', 12.55, 1.8, 9.2)
  gardenSeal(garden)
  gardenSpring(garden, uniforms, common)
  const showGardenEdge = gardenEdge(garden,uniforms)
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
  const wildlife = streamLife(scene, trees, uniforms.stone.value, uniforms.time)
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
    showBanyan(camera.position)
    showHighlands(camera.position)
    retreats.update(camera.position,time)
    // Beyond the fog, even small roof tiles were reaching both render passes.
    for (const tower of towers) tower.visible = camera.position.distanceToSquared(tower.position) < 740 ** 2
    peaks.armillary.rotation.y = time * .34
    const palaceDistance = camera.position.distanceToSquared(palace.position)
    palace.visible = palaceDistance < 930 ** 2
    furnishings.visible = palaceDistance < 145 ** 2
    hall.visible = camera.position.distanceToSquared(hall.position) < 830 ** 2
    garden.visible = camera.position.distanceToSquared(garden.position) < 830 ** 2
    if (garden.visible) showGardenEdge(camera)
    // Reset the cadence so re-entering the lake view always gets a fresh mirror.
    const lakeInView = canSeeLake(camera)
    if (!lakeInView) frame = 0
    const reflect = lakeInView && frame++ % (camera.position.y > 178 ? 4 : 2) === 0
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
    wildlife.update(player, time, speed, camera, reflect ? cam : null)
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
      // At close range the entire reflection ray is under the hillside.
      // Only the valley lake uses this pass, the garden spring shades itself.
      const gardenVisible = garden.visible
      if (camera.position.distanceToSquared(garden.position) < 92 ** 2) garden.visible = false
      renderer.setRenderTarget(mirror)
      renderer.render(scene, cam)
      renderer.setRenderTarget(null)
      garden.visible = gardenVisible
      water.visible = true
    }
    drift.group.visible = true
    drift.rain.visible = weather.w > 0.01
    drift.updateMist()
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
  return { prepare, render, bloom, callFireflies: wildlife.callFireflies, flower:retreats.flower, residents, weather, visitors, stats: chunks.stats, dispose, get startled() { return startled } }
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
  for (let z = basinZ - boundary; z < basinZ + boundary; z += 5)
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
  // Keep the overhang in its own small culling volume. The stone pieces
  // meet the terrain on three sides and leave the waterfall side open.
  const grotto: T.Matrix4[] = [], light: number[] = []
  function rock(s: number, v: number, y: number, l: number, h: number, w: number) {
    dummy.position.set(bankX(s,v), y, bankZ(s,v))
    dummy.scale.set(l,h,w)
    dummy.rotation.set(.06 * noise(s,v),ravine.angle + .1 * noise(v,s),.08 * noise(v,y),'YXZ')
    dummy.updateMatrix()
    grotto.push(dummy.matrix.clone())
    light.push(.16)
  }
  for (let i=-3;i<=3;i++) {
    rock(258, spring.v + i * 3, 15 + .55 * noise(21,i), 9.5, 3.1, 5.4)
    rock(261.8, spring.v + i * 3, 7, 4.3, 14, 4.7)
  }
  for (const side of [-1,1]) {
    for (let i=0;i<6;i++)
      rock(248+i*2.6, spring.v+side*(10.8+noise(i,side)), 7, 3.75, 12, 3.67)
    // Buttress both sides of the lip where the falling sheet narrows.
    for (let i=0;i<5;i++) {
      const r = noise(i, side * 37)
      rock(spring.s + i * 3.4, spring.v + side * (13 + 1.3 * r),
        spring.height - 1, 4.7, 5.1 + 2.4 * r, 5.9 + r)
    }
  }
  for (let i=-3; i<=3; i++) {
    const r = noise(i, 53)
    rock(spring.s + 85 + 4 * r, spring.v + i * 3, spring.height - .9, 5 + 3 * r, 3.3, 3.8)
  }
  stoneBatch(scene, material, grotto, light, 1)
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
    [-6.78, 4.41, 0.73, 0.57, 0.66],
    [-6.39, 6.29, 0.57, 0.31, 0.49],
    [-5.95, 6.87, 0.34, 0.21, 0.26],
    [-2.81, 4.41, 0.46, 0.34, 0.42],
    [-7.31, 4.8, 1.27, 0.83, 0.89],
    [4.7, 2.73, 1.23, 0.81, 0.92],
    [3.34, 3.24, 0.72, 0.45, 0.53],
    [5.6, 3.41, 0.75, 0.52, 0.68],
    [8.61, 10.22, 1.38, 1.26, 1.08],
    [7.42, 9.88, 1.28, 0.58, 0.89],
  ] satisfies [number, number, number, number, number][])
    stone(...rock)
  stoneBatch(scene, material, matrices.splice(large), shade.splice(large), 3)
  for (let i = 0; i < 370; i++) {
    const x = (random() - 0.5) * 10,
      z = random() * 8
    const edge = Math.abs(x) > 1.08 && (z < 0.5 || Math.abs(x) > 1.73)
    const size = edge ? 0.046 + 0.43 * random() ** 3 : 0.014 + 0.085 * random() ** 3
    if (Math.abs(x) > 1.94 && (x < 0 || Math.abs(z - 5.55) > 1.32))
      stone(x, z, size, size * (0.25 + random() * 0.36), size * 0.8)
  }
  const positions: number[] = [],
    colors: number[] = []
  function vertex(x: number, y: number, z: number, color: number[], light: number) {
    positions.push(x, y, z)
    colors.push(color[0] * light, color[1] * light, color[2] * light)
  }
  for (let i = 0; i < 570; i++) {
    const x = (random() - 0.5) * 16,
      z = cliff.z + random() * 15
    const edge = Math.min(Math.abs(x) - 1.68, Math.hypot(Math.min(0, x), z - cliff.z - 5.55) - 1)
    const density = T.MathUtils.smoothstep(edge + 0.44 * noise(x, z), 0, 1.55)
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
