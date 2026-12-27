/** All GLSL lives here. Colours are linear light until the very last step. */

const COMMON = /* glsl */ `
precision highp float;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.03+7.1)*.3+noise(p*4.1+3.7)*.15; }
`;

const LIGHT = /* glsl */ `
uniform vec3 uCam,uKeyDir,uKeyCol,uFillDir,uFillCol,uRimDirA,uRimColA,uRimDirB,uRimColB,uSky,uGround,uFogCol;
uniform float uFogDensity,uShadowOn,uMirror;
uniform sampler2D uShadow; uniform mat4 uShadowM;
float shadowAt(vec3 p){
  if(uShadowOn<.5) return 1.;
  vec4 s=uShadowM*vec4(p,1.); vec3 q=s.xyz/s.w*.5+.5;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 1.;
  float o=0.; const float e=1./1024.; float z=q.z-.0012;
  o+=step(z,texture2D(uShadow,q.xy+vec2(-e,-e)).r); o+=step(z,texture2D(uShadow,q.xy+vec2(e,-e)).r);
  o+=step(z,texture2D(uShadow,q.xy+vec2(-e,e)).r);  o+=step(z,texture2D(uShadow,q.xy+vec2(e,e)).r);
  return o*.25;
}
vec3 eye(){ return vec3(uCam.x,uCam.y*uMirror,uCam.z); }
vec3 fogged(vec3 c,vec3 p){ float d=length(eye()-p)*uFogDensity; return mix(uFogCol,c,exp(-d*d)); }
`;

/* ---------- boxes: the whole 3D world is made of rounded boxes ---------- */

export const BOX_VERT = /* glsl */ `
precision highp float;
attribute vec3 aCorner,aNrm;
attribute vec4 iM0,iM1,iM2,iHalf,iCol,iMisc;
uniform mat4 uVP; uniform float uMirror;
varying vec3 vN,vP; varying vec4 vCol,vMisc;
void main(){
  float r=min(iHalf.w,min(iHalf.x,min(iHalf.y,iHalf.z)));
  vec4 p=vec4(aCorner*(iHalf.xyz-r)+aNrm*r,1.);
  vec3 w=vec3(dot(iM0,p),dot(iM1,p),dot(iM2,p));
  vec3 n=vec3(dot(iM0.xyz,aNrm),dot(iM1.xyz,aNrm),dot(iM2.xyz,aNrm));
  // A reflection is the same thing, lit the same way, seen from under the floor.
  vP=w; vN=n; vCol=iCol; vMisc=iMisc;
  gl_Position=uVP*vec4(w.x,w.y*uMirror,w.z,1.);
}`;

// iCol.a = own light (glow), iMisc.x = gloss, iMisc.y = 1 for flat unlit colour
export const BOX_FRAG = /* glsl */ `
${COMMON}${LIGHT}
varying vec3 vN,vP; varying vec4 vCol,vMisc;
void main(){
  if(vMisc.y>.5){ gl_FragColor=vec4(fogged(vCol.rgb*(1.+vCol.a),vP),1.); return; }
  vec3 N=normalize(vN),V=normalize(eye()-vP),R=reflect(-V,N);
  float up=vP.y, ndv=max(dot(N,V),0.), gloss=vMisc.x;
  float ao=mix(.5,1.,smoothstep(0.,4.5,up))*mix(.72,1.,N.y*.5+.5);
  float sh=shadowAt(vP), key=max(dot(N,uKeyDir),0.)*sh;
  vec3 c=vCol.rgb*(mix(uGround,uSky,N.y*.5+.5)*ao+uKeyCol*key+uFillCol*max(dot(N,uFillDir)*.6+.4,0.)*ao);
  float ex=mix(10.,140.,gloss);
  c+=uKeyCol*pow(max(dot(R,uKeyDir),0.),ex)*(.04+.5*gloss)*sh;
  float edge=pow(1.-ndv,3.);
  vec3 body=mix(vec3(1.),vCol.rgb*1.3,.55);
  c+=uRimColA*body*(max(dot(N,uRimDirA),0.)*(.12+edge)+pow(max(dot(R,uRimDirA),0.),ex*.35)*(.15+gloss));
  c+=uRimColB*body*(max(dot(N,uRimDirB),0.)*(.12+edge)+pow(max(dot(R,uRimDirB),0.),ex*.35)*(.15+gloss));
  c+=vCol.rgb*vCol.a;
  gl_FragColor=vec4(fogged(c,vP),1.);
}`;

export const BOX_DEPTH_FRAG = /* glsl */ `void main(){ gl_FragColor=vec4(1.); }`;

/* ---------- floor ---------- */

export const FLOOR_VERT = /* glsl */ `
precision highp float; uniform mat4 uVP; varying vec3 vP;
void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=uVP*vec4(vP,1.); }`;

export const FLOOR_FRAG = /* glsl */ `
${COMMON}${LIGHT}
varying vec3 vP;
uniform vec3 uCol,uPoolCol,uTileCol; uniform vec4 uPool; uniform float uReflect,uTiles,uTick,uBeat,uShadowDark,uTileSize;
void main(){
  vec3 V=normalize(uCam-vP);
  float d=length((vP.xz-uPool.xy)/uPool.z), pool=exp(-d*d);
  float sh=mix(1.,shadowAt(vP),uShadowDark);
  vec3 c=(uCol+uPoolCol*pool)*sh;
  float wet=mix(1.,.35+.9*smoothstep(.3,.75,fbm(vP.xz*.09)),step(uTiles,.5));
  if(uTiles>.001){
    vec2 q=vP.xz/uTileSize, id=floor(q), f=abs(fract(q)-.5);
    float line=smoothstep(.5,.47,max(f.x,f.y));
    float on=step(.8,hash(id+floor(uTick)*17.31))*uBeat;
    float was=step(.8,hash(id+floor(uTick-1.)*17.31))*uBeat*.15;
    float far=exp(-dot(vP-uCam,vP-uCam)*.00009);
    c=c*mix(.25,1.,line)+uTileCol*(on+was)*line*uTiles*far;
  }
  float fres=mix(uReflect,1.,pow(1.-max(V.y,0.),5.))*step(.001,uReflect);
  float a=1.-clamp(fres*wet,0.,.96);
  gl_FragColor=vec4(fogged(c,vP),max(a,1.-exp(-pow(length(uCam-vP)*uFogDensity,2.))));
}`;

/* ---------- soft sprites: glows add light, blobs take it away ---------- */

export const SPRITE_VERT = /* glsl */ `
precision highp float; attribute vec2 aQuad;
attribute vec4 iPos,iAxis,iCol; // iPos.w = spin, iAxis = width,height,shape,flat
uniform mat4 uVP; uniform vec3 uRight,uUp; varying vec2 vQ; varying vec4 vCol; varying float vShape;
void main(){
  float s=sin(iPos.w),c=cos(iPos.w); vec2 q=mat2(c,s,-s,c)*(aQuad*iAxis.xy);
  vec3 w=iAxis.w>.5?iPos.xyz+vec3(q.x,0.,q.y):iPos.xyz+uRight*q.x+uUp*q.y;
  vQ=aQuad; vCol=iCol; vShape=iAxis.z; gl_Position=uVP*vec4(w,1.);
}`;
export const SPRITE_FRAG = /* glsl */ `
precision highp float; varying vec2 vQ; varying vec4 vCol; varying float vShape;
void main(){
  float a;
  if(vShape<.5) a=exp(-dot(vQ,vQ)*5.)*smoothstep(1.,.6,length(vQ));            // round glow
  else if(vShape<1.5) a=exp(-abs(vQ.y)*7.)*exp(-vQ.x*vQ.x*3.)*(1.-abs(vQ.x));   // flare streak
  else if(vShape<2.5){ vec2 b=max(abs(vQ)-vec2(.45),0.)/.55; a=pow(max(1.-length(b),0.),2.); } // boxy blob
  else if(vShape<3.5){ float r=length(vQ); a=smoothstep(.72,.9,r)*smoothstep(1.,.92,r); }      // ring
  else a=smoothstep(1.,.86,abs(vQ.x))*smoothstep(1.,.86,abs(vQ.y));              // solid tile
  gl_FragColor=vec4(vCol.rgb,1.)*vCol.a*a;
}`;

/* ---------- the burst behind the mascot ---------- */

export const BURST_VERT = /* glsl */ `
precision highp float; uniform mat4 uVP; varying vec2 vQ;
void main(){ vQ=position.xy; gl_Position=uVP*modelMatrix*vec4(position,1.); }`;
export const BURST_FRAG = /* glsl */ `
precision highp float; varying vec2 vQ; uniform vec3 uCore,uTip; uniform float uAlpha;
void main(){ gl_FragColor=vec4(mix(uCore,uTip,smoothstep(.05,.95,length(vQ))),1.)*uAlpha; }`;

/* ---------- pictures and words ---------- */

export const QUAD_VERT = /* glsl */ `
precision highp float; uniform mat4 uVP; varying vec2 vUv; varying vec3 vP;
void main(){ vUv=uv; vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=uVP*vec4(vP,1.); }`;
export const QUAD_FRAG = /* glsl */ `
${COMMON}
varying vec2 vUv; varying vec3 vP;
uniform sampler2D tMap; uniform vec3 uColor; uniform float uAlpha,uGlitch,uSeed,uText,uRound,uAspect,uWipe; uniform vec4 uCrop;
void main(){
  vec2 uv=vUv;
  if(uGlitch>0.){ float row=floor(uv.y*13.+uSeed); float h=hash(vec2(row,uSeed)); uv.x+=(h-.5)*uGlitch*step(.45,hash(vec2(row,uSeed+3.))); }
  float inside=step(0.,uv.x)*step(uv.x,1.)*step(vUv.x,uWipe);
  if(uText>.5){ float a=texture2D(tMap,uv).r*uAlpha*inside; gl_FragColor=vec4(uColor*a,a); return; }
  vec3 c=texture2D(tMap,mix(uCrop.xy,uCrop.zw,uv)).rgb; c=c*c*(c*.305+.682)+c*.0125;
  vec2 q=abs(vUv-.5)*vec2(uAspect,1.); vec2 b=vec2(uAspect,1.)*.5-uRound; vec2 d=q-b; float e=length(max(d,0.))+min(max(d.x,d.y),0.)-uRound;
  float a=uAlpha*inside*(1.-smoothstep(-.004,.004,e));
  gl_FragColor=vec4(c*uColor*a,a);
}`;

export const BACKDROP_FRAG = /* glsl */ `
${COMMON}
varying vec2 vUv; uniform vec3 uInner,uOuter; uniform vec4 uSpot; uniform float uTime,uSmoke;
void main(){
  vec2 q=(vUv-uSpot.xy)*vec2(.5625,1.)/uSpot.z; float d=length(q);
  float g=exp(-d*d*1.4);
  if(uSmoke>0.) g*=mix(1.,.35+1.1*fbm(vUv*vec2(2.2,3.)+vec2(uTime*.05,-uTime*.12)),uSmoke);
  gl_FragColor=vec4(mix(uOuter,uInner,g),1.);
}`;

/* ---------- lens and film ---------- */

export const SCREEN_VERT = /* glsl */ `
precision highp float; varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export const ADD_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform float uK;
void main(){ gl_FragColor=vec4(texture2D(tMap,vUv).rgb*uK,1.); }`;

export const BRIGHT_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uK;
vec3 b(vec2 o){ vec3 c=min(texture2D(tMap,vUv+o*uPx).rgb,vec3(24.)); float l=max(c.r,max(c.g,c.b)); return c*smoothstep(uK,uK+.6,l); }
void main(){ gl_FragColor=vec4((b(vec2(-1,-1))+b(vec2(1,-1))+b(vec2(-1,1))+b(vec2(1,1)))*.25,1.); }`;

export const DOWN_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx;
void main(){ vec3 c=texture2D(tMap,vUv).rgb*4.; c+=texture2D(tMap,vUv+uPx).rgb+texture2D(tMap,vUv-uPx).rgb+texture2D(tMap,vUv+uPx*vec2(1,-1)).rgb+texture2D(tMap,vUv+uPx*vec2(-1,1)).rgb; gl_FragColor=vec4(c/8.,1.); }`;

export const UP_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uK;
void main(){ vec2 h=uPx; vec3 c=texture2D(tMap,vUv+vec2(-h.x*2.,0.)).rgb+texture2D(tMap,vUv+vec2(h.x*2.,0.)).rgb+texture2D(tMap,vUv+vec2(0.,h.y*2.)).rgb+texture2D(tMap,vUv+vec2(0.,-h.y*2.)).rgb;
  c+=(texture2D(tMap,vUv+vec2(-h.x,h.y)).rgb+texture2D(tMap,vUv+h).rgb+texture2D(tMap,vUv+vec2(h.x,-h.y)).rgb+texture2D(tMap,vUv-h).rgb)*2.; gl_FragColor=vec4(c/12.*uK,1.); }`;

export const RAYS_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uFrom; uniform float uK;
void main(){ vec2 d=(uFrom-vUv)*uK/12.; vec3 c=vec3(0.); float w=1.,s=0.; for(int i=0;i<12;i++){ c+=texture2D(tMap,vUv+d*float(i)).rgb*w; s+=w; w*=.95; } gl_FragColor=vec4(c/s,1.); }`;

/**
 * The final look. LOOK is compiled in:
 * 0 film, 1 terminal characters, 2 print dots, 3 heat camera, 4 big pixels, 5 outlines.
 */
export const finalFrag = (look: number) => /* glsl */ `
#define LOOK ${look}
${COMMON}
varying vec2 vUv; uniform sampler2D tMap,tBloom,tRays,tGlyphs; uniform vec2 uRes;
uniform float uBloom,uRays,uFringe,uSplit,uVignette,uGrain,uExposure,uSat,uContrast,uScan,uFrame,uBulge,uFade;
uniform vec3 uFlash,uInk,uPaper; uniform float uFlashK;
// Leaves ordinary colours exactly alone and rolls bright ones off gently. Half the
// roll-off works per channel (fire turns yellow, then white), half keeps the hue.
vec3 knee(vec3 x){ vec3 t=max(x-.88,0.)/.12; return mix(x,.88+.12*(1.-exp(-t*.5)),step(.88,x)); }
vec3 soft(vec3 x){ float m=max(x.r,max(x.g,x.b)); return mix(knee(x),x*(knee(vec3(m)).x/max(m,1e-4)),.5*smoothstep(.88,1.6,m)); }
vec3 toSRGB(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 scene(vec2 uv){
  vec2 c=uv-.5; float r2=dot(c*vec2(.5625,1.),c*vec2(.5625,1.));
  c*=1.+uBulge*(r2-.12); vec2 o=c*r2*uFringe+vec2(uSplit,uSplit*.25);
  vec3 col=vec3(texture2D(tMap,.5+c+o).r,texture2D(tMap,.5+c).g,texture2D(tMap,.5+c-o).b);
  return (col+texture2D(tBloom,.5+c).rgb*uBloom+texture2D(tRays,.5+c).rgb*uRays)*uExposure;
}
void main(){
  vec2 px=vUv*uRes; vec3 c;
#if LOOK==1
  vec2 cell=uRes/vec2(72.,80.), id=floor(px/cell), f=fract(px/cell);
  vec3 s=scene((id+.5)*cell/uRes); float l=pow(clamp(luma(soft(s)),0.,1.),.45);
  float n=floor(l*11.99); float g=texture2D(tGlyphs,vec2((n+f.x)/12.,f.y)).r;
  c=s/max(max(s.r,max(s.g,s.b)),.02)*g*(.25+l*1.25)+s*.10;
#elif LOOK==2
  float k=uRes.x/1080., p=10.*k; mat2 m=mat2(.7071,-.7071,.7071,.7071); vec2 q=m*px/p, g=fract(q)-.5;
  vec2 mid=transpose(m)*((floor(q)+.5)*p)/uRes; float l=pow(clamp(luma(soft(scene(mid))),0.,1.),.5);
  c=mix(uInk,uPaper,smoothstep(-.05,.05,length(g)-sqrt(1.-l)*.78));
#elif LOOK==3
  float l=pow(clamp(luma(soft(scene(vUv)))*1.15,0.,1.),.55);
  c=l<.25?mix(vec3(0.,0.,.03),vec3(.12,0.,.35),l*4.):l<.5?mix(vec3(.12,0.,.35),vec3(.75,.02,.12),l*4.-1.):l<.75?mix(vec3(.75,.02,.12),vec3(1.,.42,0.),l*4.-2.):mix(vec3(1.,.42,0.),vec3(1.,1.,.75),l*4.-3.);
#elif LOOK==4
  vec2 cell=vec2(uRes.x/36.), id=floor(px/cell), f=fract(px/cell);
  c=soft(scene((id+.5)*cell/uRes)); c=floor(pow(c,vec3(.45))*5.+.5)/5.; c=pow(c,vec3(2.2));
  c*=.82+.18*step(.06,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
#elif LOOK==5
  vec2 e=1.6/uRes; float a=luma(soft(scene(vUv+vec2(-e.x,-e.y)))),b=luma(soft(scene(vUv+vec2(e.x,-e.y)))),d=luma(soft(scene(vUv+vec2(-e.x,e.y)))),h=luma(soft(scene(vUv+vec2(e.x,e.y))));
  float g=length(vec2(sqrt(b)+sqrt(h)-sqrt(a)-sqrt(d),sqrt(d)+sqrt(h)-sqrt(a)-sqrt(b)));
  c=mix(uInk,uPaper,smoothstep(.05,.22,g));
#else
  c=scene(vUv);
#endif
  float l0=luma(c); c=mix(vec3(l0),c,uSat);
  c=soft(c);
  c=toSRGB(c); c=mix(vec3(.5),c,uContrast);
  vec2 v=(vUv-.5)*vec2(.8,1.); c*=1.-uVignette*smoothstep(.12,.62,dot(v,v)*1.7);
  c*=1.-uScan*(.5+.5*sin(px.y*3.14159*1080./uRes.x/2.))*.5;
  c=mix(c,uFlash,uFlashK)*uFade;
  c+=(hash(px+fract(uFrame*.618)*911.)-.5)*uGrain;
  gl_FragColor=vec4(c,1.);
}`;
