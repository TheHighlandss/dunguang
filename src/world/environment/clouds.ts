import * as T from 'three'
import { sun } from './sun.ts'

// A small periodic volume shared by the sky, the valley and the high cloud
// sea. Bake the light travelling through it once, along the terrain's sun.
export function cloudField() {
  const size = 64, mask = size - 1
  const density = new Float32Array(size ** 3)
  const puffs = new Float32Array(density.length)
  let seed = 72819
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const at = (x: number, y: number, z: number) => (x & mask) + size * ((y & mask) + size * (z & mask))
  for (const step of [16, 8, 4]) {
    puffs.fill(0)
    for (let z = 0; z < size; z += step)
      for (let y = 0; y < size; y += step)
        for (let x = 0; x < size; x += step) {
          const cx = x + step * random(), cy = y + step * random(), cz = z + step * random()
          const radius = step * (.62 + .41 * random())
          const scale = 1 / (radius * radius)
          for (let k = Math.ceil(cz - radius); k <= cz + radius; k++)
            for (let j = Math.ceil(cy - radius); j <= cy + radius; j++) {
              const d = 1 - ((k - cz) ** 2 + (j - cy) ** 2) * scale
              if (d <= 0) continue
              for (let i = Math.ceil(cx - radius); i <= cx + radius; i++) {
                const index = at(i, j, k)
                puffs[index] = Math.max(puffs[index], d - (i - cx) ** 2 * scale)
              }
            }
        }
    const amplitude = step === 16 ? .58 : step === 8 ? .28 : .14
    for (let i = 0; i < density.length; i++) density[i] += puffs[i] * amplitude
  }
  const data = new Uint8Array(density.length * 2)
  const towardsSun = [2, 4, 7, 11, 16].map(d => [
    Math.round(d * sun.x), Math.round(d * sun.y), Math.round(d * sun.z),
  ])
  for (let i = 0; i < density.length; i++) {
    const x = i % size, y = Math.floor(i / size) % size, z = Math.floor(i / (size * size))
    let depth = 0
    for (const [dx, dy, dz] of towardsSun)
      depth += Math.max(0, density[at(x + dx, y + dy, z + dz)] - .34)
    data[2 * i] = density[i] * 255
    data[2 * i + 1] = 255 * Math.exp(-1.12 * depth)
  }
  const field = new T.Data3DTexture(data, size, size, size)
  field.format = T.RGFormat
  field.wrapS = field.wrapT = field.wrapR = T.RepeatWrapping
  field.minFilter = field.magFilter = T.LinearFilter
  field.needsUpdate = true
  return field
}

// Trace only the short chord through a visible bank, using the front of
// its bounding box for depth testing. The chase camera dissolves nearby
// banks into the smaller streaks of mist that follow the flight path.
export function cloudBanks(uniforms: Record<string, T.IUniform>, atmosphere: string) {
  return new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 center, radius, local;
      varying float fade;
      void main(){
        center=modelMatrix[3].xyz;
        radius=.5*vec3(modelMatrix[0][0],modelMatrix[1][1],modelMatrix[2][2]);
        vec3 ray=cameraPosition-center;
        float k=length(ray);
        fade=smoothstep(1.64,2.64,length(ray/radius))*smoothstep(.78,1.76,k/radius.x);
        fade*=1.-smoothstep(340.,690.,k);
        local=2.*position;
        gl_Position=fade>0.?projectionMatrix*modelViewMatrix*vec4(position,1.):vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: atmosphere + `
      varying vec3 center, radius, local;
      varying float fade;
      uniform highp sampler3D cloudMap;
      void main(){
        vec3 dir=normalize(center+local*radius-cameraPosition);
        vec3 axis=normalize(dir/radius);
        vec3 middle=local-axis*dot(local,axis);
        float chord=1.-dot(middle,middle);
        if(chord<=0.)discard;
        vec3 q=center+middle*radius;
        vec3 wind=vec3(-.83,-.07,.23)*time;
        vec3 origin=(q+wind)/71.;
        vec2 curl=texture(cloudMap,(q+wind)/15.).rg-vec2(.54,.26);
        origin.xy+=curl*.061;
        float light=0., alpha=0., openAir=1.;
        for(int i=0;i<5;i++){
          vec3 stepAlong=axis*(sqrt(chord)*(float(i)-2.)*.4);
          vec3 samplePos=middle+stepAlong;
          vec3 sampleWorld=q+stepAlong*radius;
          vec3 terrain=terrainLight(sampleWorld.xz);
          openAir=min(openAir,smoothstep(-3.,12.,sampleWorld.y-terrain.g*255.));
          float lit=sunlightAt(sampleWorld.y,terrain.b);
          vec2 vapor=texture(cloudMap,origin+stepAlong*radius/71.).rg;
          float fill=vapor.r-.49*dot(samplePos,samplePos)+.22*curl.x;
          float density=smoothstep(.32,.63,fill)*.68*openAir*sqrt(chord);
          float transmittance=clamp(.27+vapor.g+.71*samplePos.y+.22*dot(samplePos,sun),0.,1.)*(.61+.39*lit);
          float weight=(1.-alpha)*density;
          light+=weight*transmittance;
          alpha+=weight;
        }
        if(alpha<.005)discard;
        float phase=pow(max(0.,dot(dir,sun)),5.);
        float clear=(1.-weather.z)*(1.-weather.w);
        float sunlit=smoothstep(.06,.83,light/alpha+.29*curl.y+.1*curl.x);
        vec3 color=cloudLight(sunlit,.26*weather.x+.74*phase);
        color+=vec3(.46,.31,.18)*phase*sunlit*clear*(1.-alpha);
        color=mix(color,air(dir),.54*smoothstep(146.,803.,length(q-cameraPosition)));
        gl_FragColor=vec4(color,fade*alpha*(.88-.24*weather.w-.16*weather.z));
      }`,
  })
}
