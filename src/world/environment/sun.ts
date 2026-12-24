import { Vector3 } from 'three'

export const sun = new Vector3(0.163, 0.263, -1).normalize()

// Hair and woven fabric use different highlights, but share the same
// backlight. Work in view space like their existing interpolated normals.
export const rimLight = `
uniform vec3 sunDirection;
uniform vec4 weather;
vec3 rimLight(vec3 n,vec3 eye,float edge){
  vec3 key=mat3(viewMatrix)*sunDirection;
  float back=smoothstep(.25,.96,-dot(key,eye));
  float facing=smoothstep(-.29,.31,dot(n,key)+.64*back*dot(n,eye));
  vec3 tint=mix(vec3(1.,.84,.6),vec3(1.,.53,.26),weather.y);
  tint=mix(tint,vec3(.19,.36,.58),weather.z);
  return tint*facing*back*edge*(1.-.92*weather.w);
}
`
