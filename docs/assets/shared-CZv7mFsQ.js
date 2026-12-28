import{$r as e,Hn as t,Ja as n,Qa as r,Rn as i,Rt as a,Wi as o,_r as s,ei as c,ft as l,io as u,ir as d,no as f}from"./three.core-BYoksY3U.js";var p=(e,t,n,r,i,a)=>{let o=new l(e,t,n,r,i);return a&&(o.internalFormat=a),o.magFilter=o.minFilter=s,o.generateMipmaps=!1,o.needsUpdate=!0,o},m=new Uint32Array(17152);m.fill(0xffffffff,0,16384);var h=new Float32Array(12288),g=new Float32Array(2304),_=m.subarray(16384),v=h.subarray(0,6144),y=h.subarray(6144),b=new Uint8Array(m.buffer,0,65536),x=p(g,192,3,e,a),S=p(m,64,67,c,r,`RGBA32UI`),C=S,w=p(h,512,6,e,a),T=p(new Uint8Array([128,128,128,255]),1,1,e,n),E=e=>({value:e}),D={uNow:E(0),uPass:E(0),uFrame:E(0),uWet:E(1),uEmis:E(new u(8,6,7,3.4)),tAlb:E(null),tNrm:E(null),tHgt:E(null),tSign:E(T),tScreen:E(T),tRoom:E(T),tNoise:E(function(){let e=new Uint8Array(262144),n=(()=>{let e=1234567;return()=>(e=e*1664525+0x3c6ef35f>>>0)/4294967296})(),r=(e,t,r,i)=>{let a=new Float32Array(65536),o=1,s=0;for(let e=0;e<r;e++){let r=t<<e,c=new Float32Array(r*r);for(let e=0;e<c.length;e++)c[e]=n();for(let e=0;e<256;e++)for(let t=0;t<256;t++){let n=t/256*r,s=e/256*r,l=n|0,u=s|0,d=n-l,f=s-u,p=d*d*(3-2*d),m=f*f*(3-2*f),h=(l+1)%r,g=(u+1)%r,_=(c[u*r+l]*(1-p)+c[u*r+h]*p)*(1-m)+(c[g*r+l]*(1-p)+c[g*r+h]*p)*m;i&&(_=1-Math.abs(_*2-1)),a[e*256+t]+=_*o}s+=o,o*=.55}let c=1e9,l=-1e9;for(let e of a)c=Math.min(c,e),l=Math.max(l,e);for(let e=0;e<a.length;e++)a[e]=(a[e]-c)/(l-c);return a},a=r(1,4,6,!1),s=r(2,6,5,!1),c=r(3,5,5,!0);for(let t=0;t<65536;t++)e[t*4]=a[t]*255,e[t*4+1]=s[t]*255,e[t*4+2]=c[t]*255,e[t*4+3]=n()*255;let u=new l(e,256,256);return u.wrapS=u.wrapT=o,u.magFilter=i,u.minFilter=t,u.generateMipmaps=!0,u.anisotropy=2,u.needsUpdate=!0,u}()),tDecalA:E(null),uLay:E(Array.from({length:32},()=>new u(1,0,1,.5))),tPal:E(T),tLights:E(x),tDecals:E(w),tGrid:E(S),tLightVis:E(T),tRefl:E(null),uReflMat:E(new d),uReflCam:E(new u(0,-2,0,0)),uReflK:E(1),uPower:E(new Float32Array(32)),uPowerN:E(0),uDecN:E(0),uFlash:E(new u(0,1,0,0)),uHeroR:E(0),uDeadN:E(0),uDead:E(new Float32Array(16)),tSkyVis:E(T),uSkyVisOn:E(0),tSky:E(T),uSkyR:E(new f(-3,7.6))},O=`
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`,k=`
uniform sampler2D tSky; uniform vec2 uSkyR; uniform vec4 uFlash;
vec3 skyCol(vec3 d, float lod){ vec2 q=vec2(atan(d.z,d.x)*.15915494+.5, 1.-asin(clamp(d.y,.004,1.))*.63661977); return exp2(uSkyR.x+textureLod(tSky,q,lod).rgb*uSkyR.y)*(1.+uFlash.w*vec3(1.6,1.8,2.2)*(.25+1.1*pow(max(dot(d,uFlash.xyz),0.),4.))); }
`,A=`
uniform sampler2D tSkyVis; uniform float uSkyVisOn;
float skyVisAt(float keep, vec3 P, vec3 n){ if(uSkyVisOn<.5) return 1.; vec2 q=(P.xz+n.xz*.8)/256.+.5; if(any(greaterThan(abs(q-.5),vec2(.495)))) return 1.; float s=clamp(sqrt(max(P.y+n.y*.6,0.)/48.)*7.,0.,6.999); float i=floor(s); q.x=(q.x+keep)*.5;
 vec4 a=textureLod(tSkyVis,vec2(q.x,(clamp(q.y,.004,.996)+i)/8.),0.), b=textureLod(tSkyVis,vec2(q.x,(clamp(q.y,.004,.996)+i+1.)/8.),0.); vec4 v=mix(a,b,s-i); return clamp(v.x+dot(v.yzw*2.-1.,n)*.75,.03,1.); }
float skyVis(vec3 P, vec3 n){ return skyVisAt(0.,P,n); }
`,j=`
uniform sampler2D tLights; uniform highp usampler2D tGrid;
bool gridCell(vec3 P, out ivec2 c){ c=ivec2(floor((P.xz+${128 .toFixed(1)})/${4 .toFixed(1)})); return all(greaterThanEqual(c,ivec2(0)))&&all(lessThan(c,ivec2(64))); }
uvec4 gridSlot(ivec2 c, int t){ uvec4 v=texelFetch(tGrid,c,0); uint w=t==0?v.x:t==1?v.y:t==2?v.z:v.w; return uvec4(w&255u,w>>8u&255u,w>>16u&255u,w>>24u); }
#ifdef SURFACE_LIGHTS
uniform sampler2D tLightVis;
uvec4 lightAt(int id){ return texelFetch(tGrid,ivec2(id&63,64+(id>>6)),0); }
// 灯到这一点有没有被楼挡住：每盏灯一张八面体距离图（由俯视高度图算出，见 LVIS），存距离的均值和平方均值，一次采样就有软边
float lightVis(float sl, vec3 L, float len, float R, vec2 jit){ // jit：逐像素逐帧的小偏移（图的格子数），交给 TAA 抹平
#ifdef OFF_VISMAP
 return 1.;
#endif
 if(sl>254.) return 1.; vec3 d=-L/len, a=abs(d); vec2 p=d.xz/(a.x+a.y+a.z); if(d.y<0.) p=(1.-abs(p.yx))*vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.);
 vec2 m=textureLod(tLightVis,(vec2(mod(sl,16.),floor(sl/16.))*96.+1.+clamp((p*.5+.5)*94.+jit,-.5,94.5))/vec2(1536.,1152.),0.).rg; float k=(len-1.1-.035*len)/R-m.x; if(k<=0.) return 1.; float v=max(m.y-m.x*m.x,1.5e-4); return smoothstep(.25,.95,v/(v+k*k)); }
#endif
float lightFall(float d2, float R){ float w=d2/(R*R); w=1.-w*w; return w*w/(d2+.12); }
float coneFall(vec3 n, vec3 dir, float c){ float x=-dot(n,dir); if(abs(dir.y)<.5) return x<0.?0.:exp(-(1.-x)*3.4/(1.-c)); /* 平射的车灯：高斯状散开，没有边界。湿路面的高光会把任何边界放大成一道硬弧 */ float q=clamp((x-c)/(1.-c),0.,1.); return q*q*(3.-2.*q); }
#ifdef SURFACE_LIGHTS
/** 表面用：n 是指向灯的单位向量。col 已含距离和束角衰减，不含阴影；ex = 阴影格号, 光源半径, 是否常亮 */
vec3 lightPos(uvec4 c){ return vec3(float(c.x&65535u)*${(320/65535).toFixed(9)}-160.,float(c.y&65535u)*.001953125-8.,float(c.x>>16u)*${(320/65535).toFixed(9)}-160.); }
float lightRange(uvec4 c){ return float(c.y>>16u&255u)*.75; }
bool lightCol(uvec4 c, vec3 n, float d2, float R, out vec3 col, out vec3 ex){ uint ck=c.w>>16u&127u; if(ck==126u) return false; /* 投影的那盏由 three 的点光画 */ float k=lightFall(d2,R); ex=vec3(float(c.w>>24u),float(c.y>>24u)*.015625,float(c.w>>23u&1u));
 if(ck<126u){ vec2 e=vec2(float(c.w&255u),float(c.w>>8u&255u))/127.5-1.; vec3 d=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y); if(d.y<0.) d.xz=(1.-abs(d.zx))*vec2(d.x<0.?-1.:1.,d.z<0.?-1.:1.); k*=coneFall(n,normalize(d),float(ck)*.008); if(k<=0.) return false; }
 col=vec3(float(c.z&511u),float(c.z>>9u&511u),float(c.z>>18u&511u))*(k*exp2(float(c.z>>27u)-15.)*${(1/511).toFixed(9)}); return true; }
#endif
/** 给树叶、特效用：一点处的漫射照度（不含方向） */
vec3 lightFlux(vec3 P){ ivec2 c; vec3 s=vec3(0); if(!gridCell(P,c)) return s; for(int t=0;t<2;t++){ uvec4 q=gridSlot(c,t); for(int k=0;k<4;k++){ if(q[k]==255u) return s; int id=int(q[k]);
#ifdef SURFACE_LIGHTS
 uvec4 c2=lightAt(id); vec3 L=lightPos(c2)-P, col, ex; float R=lightRange(c2), d2=dot(L,L); if(d2>=R*R) continue; float len=sqrt(d2)+1e-4; if(lightCol(c2,L/len,d2,R,col,ex)) s+=col*lightVis(ex.x,L,len,R,vec2(0.));
#else
 vec4 a=texelFetch(tLights,ivec2(id,0),0); vec3 L=a.xyz-P; float d2=dot(L,L); if(d2>=a.w*a.w) continue; float len=sqrt(d2)+1e-4;
 vec4 e=texelFetch(tLights,ivec2(id,1),0); float f=lightFall(d2,a.w); if(e.w>-1.5) f*=coneFall(L/len,texelFetch(tLights,ivec2(id,2),0).xyz,e.w); s+=e.rgb*f;
#endif
 } } return s; }
`,M=`
uniform vec4 uPower[8]; uniform int uPowerN;
float powerAt(vec3 P){ float p=1.; for(int i=0;i<uPowerN;i++){ vec4 z=uPower[i]; float d=length(P.xz-z.xy); p=min(p,mix(z.w,1.,smoothstep(z.z*.85,z.z,d))); } return p; }
`;export{A as a,w as c,y as d,g as f,C as h,k as i,b as l,x as m,j as n,D as o,_ as p,M as r,v as s,O as t,S as u};