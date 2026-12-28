import{n as ie}from"./bus-DASm48NR.js";import{t as _}from"./pool-BE6V2Nha.js";import{$r as M,A,E as i,Fr as a,Hn as o,Lt as s,Ni as c,Qi as l,Rn as u,Rt as d,V,Wi as p,ar as m,fa as h,fn as ee,ft as g,j,ja as v,mr as y,pn as te,qt as ne,ro as b,ta as re,zi as x}from"./three.core-BYoksY3U.js";import{o as S,r as C}from"./shared-CZv7mFsQ.js";import{r as w}from"./material-Dol2TP9o.js";var T=new Map,E=(e,t=!1)=>{let n=e+(t?`#2`:``),r=T.get(n);return r?(T.delete(n),r):_().run({k:t?`rg`:`px`,url:e}).catch(async()=>{let t=await fetch(e);if(!t.ok)throw Error(`${e} ${t.status}`);return createImageBitmap(await t.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`})})};function e(e,t=!1){let n=E(e,t);n.catch(()=>0),T.set(e+(t?`#2`:``),n)}function D(e){if(e instanceof ImageBitmap)return new v(e);if(e.bitmap)return new v(e.bitmap);let t=new g(e.data,e.w,e.h,e.data.length===e.w*e.h*2?c:M);return t.magFilter=u,t.minFilter=o,t.generateMipmaps=!0,t.unpackAlignment=1,t}var O=`./assets/skyline/`;async function k(e){let t=await fetch(O+e);if(!t.ok)throw Error(`${e} ${t.status}`);let n=await t.arrayBuffer(),r=new Uint8Array(n,0,2);return r[0]!==31||r[1]!==139?n:new Response(new Blob([n]).stream().pipeThrough(new DecompressionStream(`gzip`))).arrayBuffer()}async function N(e){let t=await fetch(e);if(!t.ok)throw Error(`${e} ${t.status}`);return t.json()}async function ae(e,t={}){let n=await fetch(e);if(!n.ok)throw Error(`${e} ${n.status}`);return createImageBitmap(await n.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`,...t})}var oe=`
float mHash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float mNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mHash(i),mHash(i+vec2(1,0)),f.x),mix(mHash(i+vec2(0,1)),mHash(i+vec2(1,1)),f.x),f.y); }
`,t=`vec4 leafLook(vec2 q,float e){ float y1=q.y*.5+.5, hw=sin(3.1416*pow(clamp(y1,.001,.999),.72))*(1.-.18*y1)*(1.-.1*fract(y1*9.+abs(q.x))), ex=abs(q.x)/max(hw,.01); float rib=smoothstep(.08,.0,abs(q.x))*.45+.15*smoothstep(.2,.0,abs(fract(y1*8.-abs(q.x)*1.5)-.5)); float h=fract(e*17.); vec3 c=h<.25?vec3(.10,.125,.025):h<.55?vec3(.235,.175,.032):h<.85?vec3(.27,.115,.028):vec3(.11,.055,.025); return vec4(c*(.75+rib),ex<1.?1.:0.); }`,n=`uniform vec4 uBl[10]; uniform highp sampler2D uHgt;
float landY(vec2 p){ vec2 q=(p+120.)*4.; return textureLod(uHgt,q/960.,0.).r; }
vec3 blown(vec3 p,float e,float now,float light,out float spin){ vec3 o=vec3(0.); spin=0.; for(int i=0;i<10;i++){ vec4 b=uBl[i]; float a=now-b.z; if(b.w<=0.||a<=0.) continue; vec2 d=p.xz+o.xz-b.xy; float l=length(d); if(l>b.w) continue; a=max(0.,a-l/90.); float k=1.-l/b.w, D=(1.2+8.*k)*(.35+.9*fract(e*7.1+float(i)*.37))*light, T=(.5+.9*k); float s=1.-exp(-a/T*2.2), h=clamp(a/T/1.7,0.,1.); o.xz+=(d+vec2(1e-3))/(l+1e-3)*D*s; o.y+=4.*h*(1.-h)*(.25+2.4*k*fract(e*3.3))*light; spin+=s*(3.+7.*fract(e*5.)); } if(spin>0.) o.y+=landY(p.xz+o.xz)-landY(p.xz); return o; }`,r=`vec3 sucked(float g,float e,float now,out float keep){ float a=now-g; keep=1.; if(a<=0.) return vec3(0.); float w=5.+4.*fract(e*11.), R=.25+1.9*a, h0=e*40.; keep=1.-smoothstep(1.3,1.9,a); return vec3(cos(h0+a*w)*R-cos(h0)*.25,(1.6+3.2*fract(e*5.3))*a*a+.5*a,sin(h0+a*w)*R-sin(h0)*.25); }`,P=7,F=90,I=[],L=NaN,R=[],z=new Map,se=e=>e-Math.floor(e),B=e=>se(Math.sin(e*127.1)*43758.5453),ce=e=>`${e.x.toFixed(1)},${e.z.toFixed(1)},${e.r.toFixed(1)}`;function le(e,t){let n=t-e.t0;if(n<0)return 1;if(n<.8)return B(Math.floor(n*16)+e.seed)>.35+n*.6?.45+.5*B(Math.floor(n*16)+e.seed+7):.04;if(n<e.back)return 0;let r=n-e.back;return r>1?1:B(Math.floor(r*14)+e.seed+31)>.55-r*.55?.45+.54*r:.05}function f(e){if(e===L)return R;L=e,R.length=0;for(let t of I){let n=le(t,e);if(n>=1)continue;let r=R.find(e=>Math.hypot(e.x-t.x,e.z-t.z)<.5&&Math.abs(e.r-t.r)<.5);r?r.l=Math.min(r.l,n):R.push({x:t.x,z:t.z,r:t.r,l:n})}return R.length>P&&(R.sort((e,t)=>(1-t.l)*t.r-(1-e.l)*e.r||e.x-t.x||e.z-t.z),R.length=P),R}function ue(e,t,n){let r=1;for(let i of f(n)){let n=Math.hypot(e-i.x,t-i.z),a=Math.min(1,Math.max(0,(n/i.r-.85)/.15));r=Math.min(r,i.l+(1-i.l)*a*a*(3-2*a))}return r}function de(e){e.bus.on(`blackout`,t=>{if(e.time.rewinding)return;let n=e.time.now,r=Math.max(t.duration,2),i=Math.floor(n*60)%997;L=NaN,(I=I.filter(e=>e.t0+e.back+1>n-F)).push({x:t.pos[0],z:t.pos[2],r:t.radius,t0:n,back:r*.72,seed:i,ev:n}),[[-52,-40],[-6,-52],[44,-40],[-58,34],[34,44],[92,6]].forEach(([e,a],o)=>{let s=Math.hypot(e-t.pos[0],a-t.pos[2]);s<t.radius&&I.push({x:e,z:a,r:46,t0:n+.05+.1*B(o+i)+s*.002,back:r*(.76+.22*B(o*3.7+i)),seed:i+o*13,ev:n})})}),e.bus.on(`reset`,()=>{I=[],L=NaN}),e.bus.on(`rewind`,t=>{t.active||(I=I.filter(t=>t.ev<=e.time.now+.001),L=NaN)})}var H=[0,0,0];function et(e){if(!I.length&&!z.size)return;let t=f(e.time.now),n=(t,n)=>{H[0]=t.x,H[2]=t.z,e.render.setPower(H,t.r,n)};for(let[e,r]of z)t.some(t=>ce(t)===e)||(n(r,1),z.delete(e));for(let e of t){let t=ce(e);z.get(t)?.l!==e.l&&(n(e,e.l),z.set(t,{...e}))}}var tt=()=>R.length,U=`
float cityMist(vec3 w, float dist, float now){ vec2 q=w.xz*.0085+vec2(now*.030,-now*.013); float n=mNoise(q)*.6+mNoise(q*2.9+vec2(9.,now*.02))*.4; return clamp((dist-90.)/380.,0.,1.)*exp(-max(w.y,0.)/(9.+34.*n))*smoothstep(.34,.80,n)*.8; }`,W=`vec3(.42,.47,.56)+vec3(.30,.19,.10)`,G=null,nt=()=>_().run({k:`far`,url:O+`far.bin.gz`,meta:O+`far.json`}),rt=()=>{(G=nt()).catch(()=>0)};async function it(e){let t=await(G??nt()),n=t.meta,r=new ne,o=function(){let e=new y({color:0xffffff,roughness:.8,metalness:0});return e.name=`skyline`,e.onBeforeCompile=e=>{w(e),Object.assign(e.uniforms,S),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec2 fuv; attribute vec4 fat; varying vec2 vF; varying vec3 vW; flat varying vec4 vA; varying vec3 vWN;`).replace(`#include <project_vertex>`,`#include <project_vertex>
vF=fuv; vA=fat; vW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normal;`),e.fragmentShader=e.fragmentShader.replace(`void main() {`,`varying vec2 vF; varying vec3 vW; flat varying vec4 vA; varying vec3 vWN; vec3 fEm; float fRo, fMe; uniform sampler2D tNoise;
${C}${oe}${U}
float pulse(float x,float a,float b,float w){ w=max(w,1e-4); float p=x-.5*w,q=x+.5*w,d=b-a; return clamp(((floor(q)-floor(p))*d+clamp(fract(q)-a,0.,d)-clamp(fract(p)-a,0.,d))/w,0.,1.); }
vec3 warm(float k){ return mix(vec3(1.,.66,.37),vec3(.86,.94,1.),k); }
vec4 tn(vec2 p){ return texture(tNoise,p); }
// 屋里的模糊影子：柜子、人高的隔断、灯管。t 是窗内高度 0..1，x 沿墙（格）
float inner(float x,float t,float h,float sd){ float s1=tn(vec2(x*.31+h*3.,sd*7.)).r, tube=smoothstep(.70,.80,t)*smoothstep(.95,.86,t)*smoothstep(.15,.3,abs(fract(x*1.5+h*3.)-.5)); return .30+.34*t+1.25*tube-.30*smoothstep(.07,-.07,t-.05-.34*s1*step(.25,h)); }
vec3 facade(){
  int st=int(vA.x+.5); float sd=vA.y/255., street=vA.z/255., H=vA.w, h1=fract(sd*7.13),h2=fract(sd*13.7),h3=fract(sd*29.3), pw=powerAt(vW); fMe=0.; fEm=vec3(0.); fRo=.7;
  if(st==6){ float n=tn(vW.xz*.021).r*.6+tn(vW.xz*.11).g*.4; fRo=.5; return mix(vec3(.10,.105,.11),vec3(.21,.21,.2),h1)*(.5+.75*n); }
  if(st==7) return vec3(.16,.16,.155)*(.55+.7*tn(vec2(vW.x+vW.z,vW.y)*.05).r);
  if(st==8){ fRo=.12; fMe=.0; return h1<.4?vec3(.42,.43,.43):h1<.65?vec3(.05,.052,.06):h1<.8?vec3(.22,.23,.24):h1<.9?vec3(.03,.05,.12):vec3(.25,.03,.025); }
  if(st==9){ fEm=(sd>.5?vec3(1.,.97,.9)*16.:vec3(1.,.8,.55)*11.)*(sd>.5?1.:pw); return vec3(.3); }
  if(st==10){ fEm=vec3(3.2,.10,.06); return vec3(.1,.01,.01); }
  if(st==11){ fRo=.25; return vec3(.02,.021,.022); }
  vec2 fw=fwidth(vF), id=floor(vF); float side=floor(dot(vWN.xz,vec2(31.3,17.7))); id.x+=side; float far=smoothstep(.35,1.1,max(fw.x,fw.y)), ht=vF.y*3.4;
  // 墙色：东京常见的灰白、米、褐、深灰
  vec3 wall=h1<.34?vec3(.42,.41,.385):h1<.55?vec3(.36,.31,.245):h1<.72?vec3(.215,.165,.13):h1<.86?vec3(.25,.265,.28):vec3(.1,.105,.115); wall*=.72+.5*h2;
  float a,b,c,d,lit;
  if(st==0){ a=.035;b=.965;c=.2;d=.97;lit=.42; wall=mix(vec3(.05,.06,.07),vec3(.2,.21,.215),h2); }
  else if(st==1){ a=.07;b=.93;c=.3;d=.84;lit=.45; }
  else if(st==2){ a=.2;b=.8;c=.28;d=.78;lit=.36; }
  else if(st==3){ a=.06;b=.94;c=.36;d=.9;lit=.34; }
  else if(st==4){ a=.08;b=.92;c=.2;d=.75;lit=.3; }
  else { a=.16;b=.86;c=.28;d=.82;lit=.42; }
  c+=(h3-.5)*.12; d-=(fract(sd*41.7)-.5)*.10; a+=max(0.,fract(sd*53.1)-.5)*.14*step(.5,float(st)); b=1.-a; lit*=.6+.8*fract(sd*67.3); // 每栋的窗下墙、窗间墙、亮灯比例都不同
  float dirt=tn(vec2(vF.x*.13+sd*40.,vF.y*.021)).r, tc=clamp(.08+h3*.95,0.,1.);
  if(vF.y<1.){ // 一层：四到八米一间店，四成拉着卷帘或黑着
    float bm=st==0?1.6:st==1?4.8:st==2?2.9:st==3?3.4:st==4?6.:2.6, sx=vF.x*bm/(4.6+2.6*h2), un=floor(sx)+side, q=fract(sx), k=mHash(vec2(un+3.,sd*173.)), k2=mHash(vec2(un+31.,sd*71.)), y=max(vF.y,0.)*3.8, fx=max(fwidth(sx),1e-3), fy=max(fwidth(y),1e-3);
    float pier=pulse(sx,.045,.955,fx), gl=pier*smoothstep(-fy,fy,y-.12)*smoothstep(fy,-fy,y-2.75), fas=pier*smoothstep(-fy,fy,y-2.95)*smoothstep(fy,-fy,y-3.6), open=step(.42,k)*step(.3,street+h2);
    float shelf=tn(vec2(sx*2.3,floor(y*2.4)*.173+k)).g, lv=.35+.9*k2*k2; vec3 lc=warm(fract(k*9.7)), in_=lc*mix(.10+.34*smoothstep(0.,1.6,y)+.55*smoothstep(2.35,2.5,y),.45,far)*(1.-(1.-far)*smoothstep(1.9,1.7,y)*(.35+.9*(.6-shelf)))*lv; in_*=1.-.45*smoothstep(.06,.0,abs(fract(sx*3.)-.5)-.0)*(1.-far)*.6;
    float hue=fract(k2*7.7); vec3 sc=hue<.3?vec3(1.,.93,.82):hue<.45?vec3(.95,.16,.08):hue<.6?vec3(.1,.34,.9):hue<.75?vec3(1.,.6,.1):hue<.87?vec3(.12,.6,.3):vec3(.16,.14,.12); float ink=smoothstep(.47,.60,tn(vec2(sx*1.1+k*5.,y*.16)).b)*smoothstep(3.04,3.12,y)*smoothstep(3.52,3.44,y)*smoothstep(.1,.16,q)*smoothstep(.9,.84,q)*(1.-far); sc=mix(sc,hue<.3?vec3(.35,.04,.03):vec3(1.,.95,.86),ink);
    vec3 col=wall*(.55+.5*dirt); float cor=.8+.2*step(.5,fract(y*9.)); col=mix(col,mix(vec3(.16,.165,.17)*cor,vec3(.012,.014,.016),open),gl); col=mix(col,sc*.35,fas*open); fRo=mix(.75,mix(.5,.1,open),gl);
    fEm=(in_*gl*open+sc*fas*open*step(.25,k2)*.55)*pw*2.; fEm+=col*vec3(1.,.72,.45)*street*.3*pw*2.; return col*(vF.y<0.?.5:1.); }
  if(st==4){ float band=step(.62,mHash(vec2(id.y,sd*91.))); d=mix(c+.001,d,band); }
  float win=pulse(vF.x,a,b,fw.x)*pulse(vF.y,c,d,fw.y);
  // 分层开灯：写字楼一层一层亮，住宅一户一户亮
  float fl=mHash(vec2(id.y+3.,sd*211.)), bay=st==0||st==1?floor(vF.x/4.):id.x, r=mHash(vec2(bay+sd*97.,id.y*1.7+sd*31.)), one=mHash(id+sd*53.);
  float on=st==3||st==5?step(1.-lit,r):step(1.-lit,mix(fl,r,.45)*1.12); on*=.35+.65*one;
  float k=st==3?one*.5:clamp(tc+(r-.5)*.35,0.,1.), inside=.5;
  if(far<.98&&uPass<.5){ vec2 q=fract(vF); float t=clamp((q.y-c)/(d-c),0.,1.); inside=inner(vF.x,t,r,sd)*(.7+.6*one); float bl=one>.62?smoothstep(.0,.03,t-(1.-(one-.62)*2.2)):0.; inside=mix(mix(inside,.36,bl*.9),.5,far);
    // 竖向分格和窗框，近处才看得见
    win*=mix(pulse(vF.x*2.,.03,.97,fw.x*2.),1.,far*.5); }
  on=mix(on,lit*.5,far); vec3 col=mix(wall*(.70+.5*dirt)*(1.-.3*(1.-far)*(1.-pulse(vF.x,.012,.988,fw.x))),vec3(.018,.022,.026),win); fRo=mix(.82,.12,win);
  if(st==3){ float slab=pulse(vF.y,.0,.33,fw.y); col*=mix(1.,.62,(1.-slab)*(1.-win)); }           // 阳台下的暗
  else col*=1.-.22*pulse(vF.y,d,min(d+.1,1.),fw.y)*(1.-win);
  fEm=warm(k)*on*win*inside*.62*pw;
  // 临街低层的招牌和街灯映上来的光
  if(street>.5&&ht<26.&&(st==5||st==2||st==1&&H<30.)){ float bm=st==1?4.8:st==2?2.9:2.6; vec2 sg=vec2(vF.x*bm/2.6+sd*9.,vF.y*.62), si=floor(sg),sf=fract(sg); float tall=step(.5,mHash(vec2(si.x,sd*61.))), has=step(tall>.5?.72:.9,mHash(vec2(si.x+sd*177.,tall>.5?floor(si.y/3.):si.y+.5))); if(has>.5){ float m1=smoothstep(.0,.04,sf.x-.1)*smoothstep(.0,.04,(tall>.5?.46:.86)-sf.x)*smoothstep(.0,.04,sf.y-.08)*smoothstep(.0,.04,.92-sf.y), hue=mHash(si+4.7); vec3 sc=hue<.3?vec3(1.,.93,.82):hue<.5?vec3(1.,.2,.1):hue<.65?vec3(.1,.38,1.):hue<.8?vec3(1.,.66,.1):vec3(.15,.8,.4);
    float txt=smoothstep(.45,.58,tn(vec2(sf.x*.62,sf.y*(tall>.5?.5:.8))+si*.17).b); sc=mix(sc,hue<.3?vec3(.5,.04,.03):vec3(1.,.96,.88),txt*.85); fEm=mix(fEm,sc*.55*pw,m1*(1.-far)); fEm+=sc*far*.09*pw; } }
  fEm+=wall*vec3(1.,.72,.45)*street*.24*exp(-ht/7.)*pw;
  fEm*=2.4; return col; }
void main() {`).replace(`#include <color_fragment>`,`diffuseColor.rgb=facade();`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor=fRo;`).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor=fMe;`).replace(`#include <emissivemap_fragment>`,`totalEmissiveRadiance+=fEm;`).replace(`#include <opaque_fragment>`,`#include <opaque_fragment>
 { float ds=distance(vW,cameraPosition), mi=cityMist(vW,ds,uNow); gl_FragColor=vec4(mix(gl_FragColor.rgb,${W}*exp(-vW.y/20.)*powerAt(vW),mi),uPass>.5?ds:1.); }`)},e.customProgramCacheKey=()=>`skyline`,e}(),c=t.tris;r.name=`far`;let l={position:new A(t.pos,3),normal:new A(t.nor,4,!0),fuv:new A(t.uv,2),fat:new A(t.at,4)};for(let e of t.sec){if(!e.idx.length)continue;let t=new j,n=new i(new b(...e.box.slice(0,3)),new b(...e.box.slice(3)));for(let[e,n]of Object.entries(l))t.setAttribute(e,n);t.setIndex(new A(e.idx,1)),t.boundingBox=n,t.boundingSphere=n.getBoundingSphere(new h);let a=new m(t,o);a.name=`far`,a.matrixAutoUpdate=!1,a.renderOrder=5,r.add(a)}return n.beacons?.length&&r.add(function(e){let t=new j;t.setAttribute(`position`,new s(e.flat(),3)),t.computeBoundingSphere();let n=new re({transparent:!0,depthWrite:!1,blending:2,uniforms:{uNow:S.uNow},vertexShader:`uniform float uNow; varying float b; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float h=fract(floor(position.x*.05)*.37+floor(position.z*.05)*.61); b=.25+.75*pow(.5+.5*sin(uNow*2.1+h*6.28),2.); float s=1500./-v.z; b*=min(1.,s*.5); gl_PointSize=clamp(s,2.5,9.); }`,fragmentShader:`varying float b; void main(){ float d=length(gl_PointCoord-.5)*2.; float k=exp(-d*d*5.)*smoothstep(1.,.8,d); gl_FragColor=vec4(vec3(14.,.7,.3)*b*k,1.); }`}),r=new a(t,n);return r.name=`beacons`,r.matrixAutoUpdate=!1,r}(n.beacons)),e.render.scene.add(r),{group:r,tris:c,material:o}}var at=420,K=null,q=960,J=120,ot=null,Y=()=>ot??=k(`height.bin`).then(e=>(K=new Int16Array(e),e));function X(e,t){if(!K)return 0;let n=Math.floor((e+J)*4),r=Math.floor((t+J)*4);return n<0||r<0||n>=q||r>=q?0:K[r*q+n]/1e3}var Z=null;function st(){if(Z)return Z;let e=new Float32Array(q*q);for(let t=0;t<e.length;t++)e[t]=K[t]/1e3;return Z=new g(e,q,q,x,d),Z.needsUpdate=!0,Z}function Q(e,t={}){let n=D(e);return n.colorSpace=t.srgb?l:``,n.wrapS=n.wrapT=t.repeat?p:V,n.flipY=!1,n.premultiplyAlpha=!1,n.generateMipmaps=t.mips!==!1,n.minFilter=t.mips===!1?u:o,n.anisotropy=t.aniso??4,n.needsUpdate=!0,n}function $(e,t,n,r,i,a,o={}){let s=e.render.cityMaterial(`opaque`),c=new y({roughness:1,metalness:0,...o});return c.name=t,c.customProgramCacheKey=()=>`cityx-`+t,c.onBeforeCompile=(e,t)=>{e.fragmentShader=e.fragmentShader.replace(`#include <map_fragment>`,`/*SURFACE*/`),s.onBeforeCompile(e,t),Object.assign(e.uniforms,a),e.vertexShader=e.vertexShader.replace(`void main() {`,r[0]+`
void main() {`).replace(`#include <project_vertex>`,`#include <project_vertex>
`+r[1]),e.fragmentShader=e.fragmentShader.replace(`void main() {`,n+`
void main() {`).replace(`/*SURFACE*/`,`vec3 wP=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz; vec3 gV=normalize(vNormal), gW=transformNormalByInverseViewMatrix(gV,viewMatrix), Vw=normalize(cameraPosition-wP); float dist=length(vViewPosition); cPud=0.; cPud2=0.; cE=vec3(0.); cMet=0.; cF0=.04; cAO=1.; cSpecAO=1.;
${i}`)},c}var ct=`uniform sampler2D uGlow; uniform float uGlowK; vec3 glowAt(vec3 w){ vec3 g=texture(uGlow,w.xz/240.+.5).rgb; return g*g*uGlowK*powerAt(w); }
`;async function lt(e,t=null){let n=e.quality.level!==`low`,r=e.quality.ultra?16:n?6:4,i=t?ae:E,[a,o,c,l,u,d,V]=await Promise.all([k(`ground.bin`),Y(),N(O+`ground.json`),i(O+`mark.png`),i(O+`field.png`),i(O+`glow.png`),E(O+`cover.png`)]);t&&([l,u,d]=await Promise.all([t.patchMap(`mark`,l),t.patchMap(`field`,u),t.patchMap(`glow`,d)]),t.dig(K)),q=c.heightN,J=c.R,e.destruction.setGround?.({x0:-J+c.heightStep/2,z0:-J+c.heightStep/2,step:c.heightStep,nx:q,nz:q,y:K,scale:.001});let p={uMark:{value:Q(l,{aniso:r})},uField:{value:Q(u)},uGlow:{value:Q(d,{mips:!1})},uGlowK:{value:c.glow*13}},h=c.verts,g=new Int8Array(a,h*12,h*4),v=new Float32Array(h);for(let e=0;e<h;e++)v[e]=g[e*4+3]/127*2;let y=new j;y.setAttribute(`position`,new A(new Float32Array(a,0,h*3),3)),y.setAttribute(`normal`,new te(new ee(g,4),3,0,!0)),y.setAttribute(`zone`,new A(v,1)),y.setIndex(new A(new Uint32Array(a,h*16,c.tris*3),1)),y.computeBoundingSphere(),t&&(y=t.hole(y));let b=`
in float vZ; in vec3 vWN; uniform sampler2D uMark,uField;
${oe}${ct}
#ifdef FARG
${U}
#endif
vec2 rot(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
// 屋檐和电线上偶尔滴下来的水：圈圈涟漪
vec2 drips(vec2 p){ vec2 r=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?.9:1.45)+float(k)*17.3, c=floor(q); float h=mHash(c+3.1), T=5.+h*9., t=fract(uNow/T+h)*T; if(t<1.1&&h>.6){ vec2 o=vec2(mHash(c+floor(uNow/T+h)*7.),mHash(c+11.+floor(uNow/T+h)*3.))*.5+.25, d=fract(q)-o; float l=length(d), R=t*.42, u=(l-R)*24.; r+=d/max(l,1e-3)*sin((l-R)*88.)*exp(-u*u)*(1.-t/1.1)*(1.-t/1.1)*.13; } } return r; }
void groundShade(vec3 vW, vec3 gW, float dist, out vec3 oAlb){
  vec2 p=vW.xz, gpx=dFdx(p), gpy=dFdy(p); float gwyx=dFdx(vW.y), gwyy=dFdy(vW.y); vec3 gN, gAlb; float gRo, bord=smoothstep(104.,119.,max(abs(p.x),abs(p.y))), pn=texture(tNoise,p*.0113).r*.6+texture(tNoise,p*.047+.3).g*.4;
#ifdef FARG
  vec3 fm=texture(uFarM,p/${(at*2).toFixed(1)}+.5).rgb, mk=vec3(0.), fd=vec3(.5); vec2 fl=max(abs(p.x),abs(p.y))<299.?textureGrad(uFarL,p/600.+.5,gpx/600.,gpy/600.).rg:vec2(0.); float kd=(fm.r-.5)*12.8;
#else
  vec2 guv=p/240.+.5; vec3 mk=texture(uMark,guv).rgb, fd=mix(texture(uField,guv).rgb,vec3(.5),vec3(0.,bord,bord));
#endif
  vec3 sd=(mk-.5)*.8; float fw=max(length(fwidth(p))*.7,.004); vec4 t1=texture(tNoise,p*.037),t2=texture(tNoise,p*.23+.37); float n1=clamp((t1.r-.5)*1.5+.5,0.,1.),n2=clamp((t2.g-.5)*1.6+.5,0.,1.),n3=clamp((texture(tNoise,p*1.13).r-.5)*1.5+.5,0.,1.); vec2 nrm; float rough; vec3 alb; float mm=mix((fd.r*255.-128.)*.2,(pn-.60)*34.,bord);
  
#ifdef FARG
  float zk=kd>0.?0.:2., wetK=uWet; if(fm.g<.5) zk=3.;
#else
  float zk=vZ, wetK=uWet;
#endif
  if(zk<.5){ // —— 车道
    vec2 u1=p/2.5, u2=rot(p,1.1)/3.7+.37; float bl=smoothstep(.40,.60,(t1.g*.5+t2.r*.5)); vec2 gx=gpx/2.5,gy=gpy/2.5; vec4 a=vec4(0.); vec2 nn=vec2(0.); // 两份错位的贴图互相打散，只在交界处才两份都采
    if(bl<1.){ a=textureGrad(tAlb,vec3(u1,13.),gx,gy)*(1.-bl); nn=textureGrad(tNrm,vec3(u1,13.),gx,gy).rg*(1.-bl); }
    if(bl>0.){ vec2 hx=rot(gx,1.1)*.676,hy=rot(gy,1.1)*.676; a+=textureGrad(tAlb,vec3(u2,13.),hx,hy)*bl; nn+=textureGrad(tNrm,vec3(u2,13.),hx,hy).rg*bl; }
    vec3 c=a.rgb,mm3=vec3(nn,a.a); nrm=mm3.xy*2.-1.; float agg=dot(c,vec3(.33));
    float wear=(fd.g-.5)*2., tone=(fd.b-.5)*2.; float gr=dot(c,vec3(.333)); c=max(c+(gr-.083)*.75,vec3(.012)); nrm*=1.35; alb=c*.62*(1.+tone*.5+wear*.18+min(wear,0.)*.55+(n1-.5)*.34); alb=mix(alb,alb*vec3(.8,.83,.92),.35);
    float seam=1.-smoothstep(.006,.016+fw,abs(sd.b)+n3*.008); alb*=1.-seam*.34*n2*step(-.39,sd.b); nrm*=1.-.35*clamp(wear,0.,1.);
    // 裂缝：细而断续
    if(dist<30.){ float cr=abs(mNoise(p*.8+n3*.12)-.5); cr=(1.-smoothstep(.0,.007+fw*.12,cr))*smoothstep(.55,.72,t1.g)*(1.-smoothstep(8.,30.,dist)); alb*=1.-cr*.6; }
    // 灌缝的沥青胶：蜿蜒的亮黑条；停车处滴的油
    float tar=0.; if(dist<45.){ float tm=smoothstep(.56,.66,textureGrad(tNoise,p*.0091+.61,gpx*.0091,gpy*.0091).r); if(tm>0.){ float tl=min(abs(mNoise(p*.27+n3*.05)-.5),abs(mNoise(p*.27+37.)-.47)); tar=(1.-smoothstep(.006,.011+fw*.25,tl))*tm*(1.-smoothstep(25.,45.,dist)); alb=mix(alb,vec3(.012),tar*.85); nrm*=1.-tar*.8; } }
    if(dist<22.){ vec2 oc=floor(p*1.7), of=fract(p*1.7)-.5; float oh=mHash(oc+71.); if(oh>.93){ float od=length(of-(vec2(mHash(oc+5.),mHash(oc+8.))-.5)*.5)/(.10+.16*fract(oh*31.)); alb*=1.-.55*smoothstep(1.,.55,od+n3*.4)*(1.-smoothstep(14.,22.,dist)); } }
    rough=mix(.5,.62,mm3.z); rough-=wear*.1; rough=mix(rough,.24,tar); rough-=clamp(-wear,0.,1.)*.12;
    // 标线：热熔漆有厚度，车辙里磨掉一些，露出骨料
    float aa=fw*.75+.004; float w=smoothstep(-aa,aa,sd.r), ye=smoothstep(-aa,aa,sd.g);
#ifdef FARG
    w=fl.r; ye=fl.g;
#endif
    float ag=(agg-.083)/.037; float er=smoothstep(-.3,.3,ag*.45+1.55-clamp(wear,0.,1.)*2.-smoothstep(.45,.9,n2)*1.5-n1*.7); float age=mix(1.,er,mix(.92,.6,smoothstep(6.,40.,dist)));
    vec3 paint=mix(vec3(.60,.60,.575),vec3(.56,.31,.05),ye); paint*=.8+.16*n1-.2*n3-clamp(wear,0.,1.)*.2+.05*ag; paint*=1.+min(wear,0.)*.95; paint*=mix(1.,.72,smoothstep(.5,.85,t1.b)); float pt=max(w,ye)*age; alb=mix(alb,paint,pt); rough=mix(rough,.36,pt); nrm=mix(nrm,nrm*.45,pt);
    // 街渠：靠路沿半米是浇筑混凝土，颜色浅一点

#ifdef FARG
    float gut=smoothstep(.7,.4,kd);
#else
    float gut=smoothstep(-.0215,-.0235,vW.y);
#endif
    alb=mix(alb,vec3(.17,.168,.16)*(.75+.5*n2)*(.8+.4*agg*3.),gut*.55);
  } else if(zk<1.5){ // —— 路沿石：一米一块
    vec3 an=abs(vWN); bool top=an.y>.6; vec2 q=top?p:vec2(p.x+p.y,vW.y), qx=top?gpx:vec2(gpx.x+gpx.y,gwyx), qy=top?gpy:vec2(gpy.x+gpy.y,gwyy); vec4 a1=textureGrad(tAlb,vec3(q,16.),qx,qy); vec3 c=a1.rgb,mm3=vec3(textureGrad(tNrm,vec3(q,16.),qx,qy).rg,a1.a); nrm=(mm3.xy*2.-1.)*.5; alb=c*.62*(.75+.5*n2); rough=mix(.45,.6,mm3.z); float base=smoothstep(.08,-.03,vW.y); alb*=1.-.5*base; mm=-9.; alb*=.9+.2*step(.5,fract((p.x+p.y)*.5));
  } else { // —— 人行道
    vec2 q=p/2., qx=gpx*.5, qy=gpy*.5; vec4 a1=textureGrad(tAlb,vec3(q,15.),qx,qy); vec3 c=a1.rgb,mm3=vec3(textureGrad(tNrm,vec3(q,15.),qx,qy).rg,a1.a); nrm=mm3.xy*2.-1.; vec2 br=floor(p*2.); alb=c*.47*mix(vec3(.93,.9,.84),vec3(1.02,1.,.98),mHash(br))*(.72+.5*n1+.14*(n2-.5)); { float fo=clamp(-(fd.g-.5)*2.,0.,1.); alb*=1.-.75*fo*(.7+.5*n3); } rough=mix(.42,.66,mm3.z);
    // 开挖过又补上的一片：砖新旧不一；个别碎角；砖缝里的青苔和水泥灰
    if(dist<48.){ float fd2=1.-smoothstep(30.,48.,dist); vec2 rc=floor(p/vec2(5.5,4.)+.31), rf=p-(rc+.5-.31)*vec2(5.5,4.); float rh=mHash(rc+17.); if(rh>.70){ vec2 hs=vec2(.5+fract(rh*13.)*1.5,.4+fract(rh*29.)*1.1); hs=floor(hs*2.)*.5; vec2 rq=abs(rf-floor(rf*0.)); float in_=step(rq.x,hs.x)*step(rq.y,hs.y); alb=mix(alb,alb*(rh>.86?vec3(1.32,1.29,1.22):vec3(.70,.70,.73)),in_*.8*fd2); }
     float jn=smoothstep(.55,.25,mm3.z)*smoothstep(.45,.7,n1); alb=mix(alb,vec3(.045,.055,.025)*(.6+n3),jn*.5*fd2); float st=smoothstep(.60,.74,textureGrad(tNoise,p*.31+.17,gpx*.31,gpy*.31).r)*smoothstep(.45,.65,n2); alb*=1.-.38*st*fd2; rough+=.08*st; }
    // 口香糖印
    vec2 gq=p*2.3,gc=floor(gq); float gh=mHash(gc+9.); float gu=smoothstep(.09,.05,length(fract(gq)-.5-(vec2(mHash(gc),mHash(gc+4.))-.5)*.6)*(1.+gh))*step(.72,gh); alb*=1.-gu*.42;
    // 导盲砖：0.3 米一块，警示砖圆点，引导砖条
    float aa=fw*.7+.003, tk=smoothstep(-aa,aa,sd.g); if(tk>.001){ float warn=smoothstep(-aa,aa,sd.b); vec2 t=p/.3,f=fract(t),e=min(f,1.-f); float jt=smoothstep(.0,.02+fw*2.,min(e.x,e.y)); vec2 d5=fract(f*5.)-.5; float dome=smoothstep(.36,.2,length(d5)); float bar=smoothstep(.34,.2,abs(fract((abs(vWN.x)>2.?t.x:t.y)*4.)-.5)); float hgt=mix(bar,dome,warn); float lod=1.-smoothstep(.02,.07,fw);
      vec3 yel=vec3(.52,.335,.035)*(.62+.5*n2-.1*n3)*mix(.86,1.,mHash(floor(t)))*mix(1.,.9+.22*hgt,lod); alb=mix(alb,yel*mix(.55,1.,jt),tk); nrm=mix(nrm,mix(vec2(0.),d5*dome*2.2,warn*lod),tk); rough=mix(rough,.46,tk); mm-=tk*.5; }
  }
#ifdef FARG
  if(zk>2.5) alb=mix(vec3(.05,.052,.055),vec3(.11,.108,.10),n1)*(.7+.5*n2); // 地块里面：停车场、后院
  { float ke=smoothstep(.2+fw,.08,abs(kd+.08)); alb=mix(alb,vec3(.15,.148,.14),ke*step(.5,fm.g)*.8); }
#endif
  // 贴花（焦痕、裂缝、霜、积灰）先改表面，再按剩下的湿度走
  vec3 nb=normalize(vec3(vWN.x+nrm.x*.85,vWN.y,vWN.z+(zk>.5&&zk<1.5?0.:-nrm.y*.85))); float dw=1.; vec3 em=vec3(0.); vec3 n0=nb; if(uPass<.5) decals(vW,gW,dist*.0011,alb,rough,nb,dw,em); cE=em;
  // —— 湿度：整体潮，低洼处积水
  float rim=smoothstep(-3.2,-.1,mm+(n3-.5)*1.4), pud=smoothstep(-.12,.3,mm+(n3-.5)*.7+(n2-.5)*1.1); float damp=clamp((zk<.5?.8:.66)+.34*rim+(n1-.5)*.4,0.,1.)*wetK*dw; pud=max(pud*wetK*dw,cPud2)*step(.7,vWN.y);
  float film=smoothstep(.3,.75,n1*.55+n2*.3+rim*.35)*dw; alb*=mix(1.,.46,damp); rough=mix(rough,mix(.24,.115,film),damp*.94); nb=normalize(mix(nb,normalize(vWN*.6+n0*.4),damp*(.34+.36*film)*dw));
  vec2 rp=vec2(0.); if(pud>.02&&dist<34.){ rp=drips(p)*(1.-smoothstep(16.,34.,dist)); rp+=(vec2(mNoise(p*7.+uNow*.7),mNoise(p*7.+40.-uNow*.6))-.5)*.012; }
  vec3 np=normalize(vec3(rp.x,1.,rp.y)); gN=normalize(mix(nb,np,pud)); gRo=mix(rough,.03,pud); gAlb=mix(alb,alb*.55+vec3(.004,.0045,.004),pud);
  // 远处法线细节滤掉，补成粗糙度，防闪烁
  float lf=smoothstep(12.,70.,dist); gN=normalize(mix(gN,mix(vWN,np,pud),lf*.75)); gRo=clamp(gRo+lf*.05*(1.-pud),.028,1.);
  cPud=pud; cR=gRo; cN=normalize((viewMatrix*vec4(gN,0.)).xyz); oAlb=gAlb; 
#ifdef FARG
  cE+=gAlb*vec3(1.,.77,.50)*fm.b*fm.b*5.5*powerAt(vW); cF0=.04;
#else
  cE+=gAlb*glowAt(vW);
#endif
 }`,re=$(e,`ground`,b,[`in float zone; out float vZ; out vec3 vWN;`,`vZ=zone; vWN=normal;`],`groundShade(wP,gW,dist,diffuseColor.rgb);`,p,{polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:60}),x=new ne;x.name=`ground`;for(let e of ut(y,1e3)){let t=new m(e,re);t.name=`ground`,t.receiveShadow=!0,t.matrixAutoUpdate=!1,t.userData.reflect=!1,t.renderOrder=3,x.add(t)}e.render.scene.add(x);let S=await dt(e,b,p),C=[...c.covers,...function(e){let t=ie(33),n=[],r=0;for(;n.length<230&&r++<6e3;){let r=(t()-.5)*150,i=(t()-.5)*130,a=X(r,i),o=t(),s=a>.12,c=s?o<.45?.1:o<.7?.16:o<.9?.24:.36:o<.5?.11:o<.78?.17:.33,l=c+.12;if([[-l,0],[l,0],[0,-l],[0,l]].some(([e,t])=>Math.abs(X(r+e,i+t)-a)>.012)||[...e,...n].some(e=>Math.hypot(e[0]-r,e[1]-i)<.5+c+e[4]))continue;let u=s&&o>.7?2:t()<.5?0:1;if(n.push([r,i,s?Math.floor(t()*4)*1.5708+.05:t()*6.28,u,c,u===2&&t()<.4?c*1.6:c]),t()<.35&&c<.2){let e=t()*6.28;n.push([r+Math.cos(e)*.55,i+Math.sin(e)*.55,t()*6,1,c,c])}}return n}(c.covers)].filter(e=>!t?.indoor(e[0],e[1])),w=[],T=[],D=[],_=[];for(let[e,t,n,r,i,a]of C){let o=w.length/3,s=Math.cos(n),c=Math.sin(n),l=Math.max(...[[0,0],[i,0],[-i,0],[0,a],[0,-a]].map(([n,r])=>X(e+n*.8,t+r*.8)))+.007;for(let[o,u]of[[-1,1],[1,1],[1,-1],[-1,-1]]){let d=o*i,V=u*a;w.push(e+d*s+V*c,l,t-d*c+V*s),T.push((r%2+(o*.49+.5))/2,(Math.floor(r/2)+(u*.49+.5))/2),_.push(n)}D.push(o,o+1,o+2,o,o+2,o+3)}let M=new j;M.setAttribute(`position`,new s(w,3)),M.setAttribute(`normal`,new s(w.map((e,t)=>+(t%3==1)),3)),M.setAttribute(`cuv`,new s(T,2)),M.setAttribute(`cyaw`,new s(_,1)),M.setIndex(D);let P=$(e,`covers`,`in vec2 vCu; in float vYw; uniform sampler2D uCov;${ct}`,[`in vec2 cuv; in float cyaw; out vec2 vCu; out float vYw;`,`vCu=cuv; vYw=cyaw;`],`vec4 cv=texture(uCov,vCu); if(cv.a<.5) discard; diffuseColor.rgb=vec3(.20,.185,.17)*cv.b*(.6+.6*texture(tNoise,wP.xz*.8).r); cMet=.55; cR=mix(.30,.5,cv.b); vec2 cn=(cv.xy*2.-1.)*.8; float cc=cos(vYw),cs=sin(vYw); vec3 nw=normalize(vec3(cn.x*cc+cn.y*cs,1.,-cn.x*cs+cn.y*cc)); float dw=1.; vec3 em=vec3(0.); if(uPass<.5) decals(wP,gW,dist*.0011,diffuseColor.rgb,cR,nw,dw,em); cN=normalize((viewMatrix*vec4(nw,0.)).xyz); cE=em+diffuseColor.rgb*glowAt(wP);`,{uCov:{value:Q(V,{aniso:r})},uGlow:p.uGlow,uGlowK:p.uGlowK},{polygonOffset:!0,polygonOffsetFactor:-4,polygonOffsetUnits:-90}),F=new m(M,P);return F.name=`covers`,F.receiveShadow=!0,F.matrixAutoUpdate=!1,F.userData.reflect=!1,F.renderOrder=4,e.render.scene.add(F),{mesh:x,meta:c,tris:c.tris+C.length*2+S}}function ut(e,t){let n=e.index.array,r=e.getAttribute(`position`).array,a=new Map,o=e=>Math.floor(e/t)+8;for(let e=0;e<n.length;e+=3){let t=n[e]*3,i=n[e+1]*3,s=n[e+2]*3,c=o((r[t]+r[i]+r[s])/3)*32+o((r[t+2]+r[i+2]+r[s+2])/3);(a.get(c)??a.set(c,[]).get(c)).push(n[e],n[e+1],n[e+2])}return[...a.values()].map(t=>{let n=new j,a=new i,o=new b;for(let[t,r]of Object.entries(e.attributes))n.setAttribute(t,r);n.setIndex(new A(new Uint32Array(t),1));for(let e of t)a.expandByPoint(o.fromArray(r,e*3));return n.boundingBox=a,n.boundingSphere=a.getBoundingSphere(new h),n})}async function dt(e,t,n){let[r,i,a,o]=await Promise.all([k(`farground.bin`),N(O+`far.json`),E(O+`farmask.png`),E(O+`farline.png`,!0)]),s=i.ground.verts,l=i.ground.tris,u=new j;u.setAttribute(`position`,new A(new Float32Array(r,0,s*3),3)),u.setAttribute(`normal`,new A(new Float32Array(r,s*12,s*3),3)),u.setIndex(new A(new Uint32Array(r,s*24,l*3),1)),u.computeBoundingSphere();let d=Q(o,{aniso:8});d.format=c;let V=$(e,`farground`,t.replace(`uniform sampler2D uMark`,`uniform sampler2D uFarM,uFarL,uMark`),[`out float vZ; out vec3 vWN;`,`vZ=0.; vWN=normal;`],`groundShade(wP,gW,dist,diffuseColor.rgb);`,{...n,uFarM:{value:Q(a,{aniso:4})},uFarL:{value:d}});V.defines={...V.defines,FARG:1};let p=V.onBeforeCompile;V.onBeforeCompile=(e,t)=>{p(e,t),e.fragmentShader=e.fragmentShader.replace(`cRef=pr.a*`,`cRef=(1.-smoothstep(.12,.45,abs(wP.y)))*pr.a*`).replace(`if(uPass>.5) gl_FragColor.a=`,`{ float mi=cityMist(wP,distance(wP,cameraPosition),uNow); gl_FragColor.rgb=mix(gl_FragColor.rgb,${W}*exp(-max(wP.y,0.)/20.)*powerAt(wP),mi); }
 if(uPass>.5) gl_FragColor.a=`)};let h=new m(u,V);return h.name=`farground`,h.matrixAutoUpdate=!1,h.userData.reflect=!1,h.renderOrder=6,e.render.scene.add(h),l}export{e as _,it as a,tt as c,n as d,t as f,E as g,N as h,Y as i,ue as l,O as m,X as n,rt as o,r as p,st as r,de as s,lt as t,et as u,D as v};