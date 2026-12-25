import * as T from 'three'

// In millimetres relative to the chin: height, half-width, front and rear
// depth. Closer rows around the eye sockets, lips and nostrils hold the
// profile at conversation distance. The back of the skull is under hair.
const rings = [
  [0, 8, 66, -56], [6, 29, 77, -18], [16, 44, 83, 23], [28, 56, 83, 49],
  [35, 60, 84, 59], [41, 63, 84, 64], [46, 65, 84, 68], [53, 67, 84, 73],
  [61, 70, 85, 78], [66, 72, 85, 81], [71, 73, 85, 84], [78, 75, 86, 88],
  [90, 78, 87, 93], [102, 79, 86, 97], [109, 79, 85, 99], [115, 79, 85, 99],
  [121, 79, 86, 100], [128, 79, 88, 100], [136, 79, 89, 100], [146, 79, 89, 99],
  [165, 78, 86, 94], [185, 74, 76, 85], [203, 61, 60, 71], [218, 38, 35, 47],
  [226, 0, 0, 0],
]

export function crowdHead() {
  const cols = 32
  const mesh = new T.PlaneGeometry(1, 1, cols, rings.length - 1)
  const { position } = mesh.attributes
  const skin = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) {
    const [y, width, front, back] = rings[rings.length - 1 - Math.floor(i / (cols + 1))]
    const angle = (i % (cols + 1) / cols - .5) * Math.PI * 2
    const a = angle - .68 * Math.sin(angle)
    const c = Math.cos(a), x = -width * Math.sin(a)
    const bump = (cx: number, cy: number, w: number, h: number) =>
      Math.exp(-(((Math.abs(x) - cx) / w) ** 2 + ((y - cy) / h) ** 2))
    const nose = 13 * bump(0, 92, 10, 33) + 16 * bump(0, 71, 11, 10) + 6 * bump(13, 67, 7, 6)
    const orbit = 3 * bump(33, 133, 25, 9) - 5 * bump(32, 116, 21, 12) + 3 * bump(32, 115, 12, 6)
    const lips = 4 * bump(6, 46, 15, 4) + 5 * bump(0, 36, 17, 5) - 2 * bump(0, 28, 18, 5)
    const cheek = bump(43, 91, 23, 19)
    const z = (back - front) / 2 - (front + back) / 2 * (c > 0 ? c ** .78 : c)
      - Math.max(0, c) * (nose + orbit + lips + 5 * cheek)
    position.setXYZ(i, x * .001, y * .001, z * .001)
    const light = 1 - .24 * bump(32, 122, 23, 9) - .18 * bump(0, 60, 17, 6)
      + .11 * bump(0, 85, 7, 24) - .17 * bump(12, 88, 7, 21) - .11 * bump(17, 68, 5, 6)
      - .16 * T.MathUtils.smoothstep(Math.abs(x), 55, 83)
      - .11 * bump(0, 28, 22, 6) - .19 * T.MathUtils.smoothstep(y, 146, 187)
    skin.setXYZ(i, (.882 + .041 * cheek) * light, (.664 - .034 * cheek) * light, (.535 - .016 * cheek) * light)
  }
  mesh.setAttribute('skin', skin)
  return mesh
}

// Both lids meet on the same curve for a short interval before reopening.
// Keep phase tied to the actor, never to their slot in the visible batch.
export function eyeOpening(seconds: number, actor: number) {
  const phase = (seconds + actor * 1.793) % (3.55 + (actor % 7) * .29)
  return 1 - T.MathUtils.smoothstep(phase, 1.6, 1.67) + T.MathUtils.smoothstep(phase, 1.705, 1.84)
}

// Coordinates stay in head space as the character bows or turns. Fade fine
// features before their width falls below a pixel on distant flyers.
export const crowdFeatures = `
  float stroke(float distanceToEdge,float aa){
    return 1.-smoothstep(-aa,aa,distanceToEdge);
  }
  vec3 complexion(vec3 skin,vec4 face,vec2 gaze){
    float pixel=max(fwidth(face.x),fwidth(face.y));
    float detail=1.-smoothstep(4.,13.,pixel);
    if(detail<=0. || face.z<=0.)return skin;
    float aa=clamp(.54*pixel,.35,4.);
    float x=abs(face.x),y=face.y;
    bool elder=face.w>2.5;
    bool fine=face.w>1.5 && !elder;
    vec3 col=skin;
    if(y>96. && y<158.){
      float u=(x-32.)/16.;
      float arch=pow(max(0.,1.-u*u),.68);
      float line=115.+(elder?.55:1.65)*u;
      float slit=line-1.5*arch;
      float top=slit+arch*gaze.x*(elder?5.6:fine?7.4:6.35);
      float bottom=slit-arch*gaze.x*(elder?2.2:2.45);
      float width=abs(x-32.)-16.;
      float opening=stroke(max(width,max(y-top,bottom-y)),aa)*smoothstep(.0,.32,gaze.x);
      vec2 q=vec2(face.x-sign(face.x)*32.-gaze.y,y-115.85);
      float d=length(q);
      float iris=stroke(d-5.85,aa);
      float pupil=stroke(d-3.05,aa);
      vec3 white=vec3(.89,.838,.765)-.17*abs(u);
      vec3 brown=vec3(.12,.071,.054)+vec3(.19,.119,.063)*smoothstep(.8,4.3,-q.y);
      brown*=1.-.62*smoothstep(4.4,5.9,d);
      vec3 eye=mix(white,mix(brown,vec3(.049,.033,.03),pupil),iris);
      eye*=.68+.32*smoothstep(0.,4.,top-y);
      float glint=stroke(length(q-vec2(1.56,1.71))-.88,aa);
      eye+=vec3(.73,.68,.59)*glint*(1.-smoothstep(.8,2.7,pixel));
      col=mix(col,eye,opening);
      float lid=stroke(max(width-.65,abs(y-top)-(.64+.55*arch)),aa);
      col=mix(col,vec3(.155,.087,.07),.87*lid);
      col*=1.-.19*stroke(max(width,abs(y-bottom)-.48),aa)*gaze.x;
      col*=1.-.24*stroke(max(width,abs(y-top-2.15-1.5*arch)-.48),aa)*arch;

      float b=(x-34.)/23.;
      float browY=132.+2.8*b+(elder?5.:3.)*(1.-b*b)-3.3*smoothstep(.49,1.,b);
      float strand=sin(3.8*x-1.2*y)*(1.-smoothstep(.48,1.1,pixel));
      float h=(elder?4.7:fine?2.35:3.58)*max(0.,1.-b*b)*(.96-.27*b)+.41*strand;
      float brow=stroke(max(abs(x-34.)-23.,abs(y-browY)-h),aa+.62);
      vec3 hair=elder?vec3(.834,.787,.706):vec3(.171,.103,.081);
      col*=1.-.25*stroke(abs(y-browY+1.6)-h,aa+.67)*max(0.,1.-b*b);
      col=mix(col,hair+.086*strand,.92*brow);
      if(elder){
        float fold=105.+.016*(x-33.)*(x-33.);
        col*=1.-.22*stroke(max(width,abs(y-fold)-.76),aa);
        float crease=abs(y-146.+.002*x*x);
        col*=1.-.116*stroke(crease-.62,aa+.4)*(1.-smoothstep(23.,45.,x));
      }
    }else if(y>52. && y<80.){
      vec2 nostril=vec2((x-9.7)*.62,y-64.-.16*(x-9.7));
      col=mix(col,vec3(.31,.157,.114),.88*stroke(length(nostril)-1.95,aa));
      col+=vec3(.054,.039,.025)*stroke(length(vec2(face.x,y-72.))-2.8,aa+2.);
    }else if(y>24. && y<=52.){
      float t=x/(fine?21.:23.);
      float bow=max(0.,1.-t*t);
      float seam=42.+1.64*t*t-.82*smoothstep(0.,.23,t);
      float top=seam+bow*(4.1+1.37*smoothstep(.0,.29,t));
      float bottom=seam-5.75*bow;
      float mask=stroke(max(22.*(t-1.),max(y-top,bottom-y)),aa+.83);
      vec3 lips=mix(vec3(.79,.42,.357),vec3(.597,.255,.212),smoothstep(seam-2.,seam+1.4,y));
      col=mix(col,lips,mask*(fine?.84:.63));
      col*=1.-.42*stroke(max(22.*(t-1.),abs(y-seam)-.76),aa+.39);
    }
    return mix(skin,col,face.z*detail);
  }
`
