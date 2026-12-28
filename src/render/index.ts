// 渲染模块入口。一帧：灯和贴花进网格 → 阴影（隔帧）→ 平面反射（半分辨率，隔帧）→ 主场景 HDR → 线性深度+遮蔽（半分辨率）→ 特效层 → 合成（雾、扭曲）→ TAA 上采样 → 泛光 → 曝光 → 色调映射上屏。
// 给别的模块：
//   材质和伤痕参数的用法写在 material.ts 开头；灯的单位写在 lights.ts 开头。
//   fxScene 里的材质请输出预乘 alpha（premultipliedAlpha:true）：alpha=0 就是纯加光，alpha=1 就是完全挡住；depthTest 可以照常开，缓冲里已经有深度。
//   软粒子：depth.texture 的 r 通道是线性深度（米，视线方向 z），半分辨率，用 gl_FragCoord.xy/特效缓冲尺寸 采样即可；每帧同一个纹理对象，可以在初始化时绑定。
//   特效受光：从 './shared' 引 LIGHTS_PARS 和 U，着色器里调 lightFlux(世界坐标)。
//   进不进水面反射：城市材质、骨骼角色、半径 1 米以上的物体自动进；object.userData.reflect=false 可以排除，=true 强制。
//   全场景都进完以后调 bakeEnv() 一次（加载时自动调），让玻璃和金属反射到真正的街景。
import * as THREE from 'three';
import type { Ctx, Render, V3 } from '../core/contracts';
import { U, GRID, CELL, MAXD, DECAL_W, OCT, OCOLS, OROWS, decalData, gridData, decalTex, gridTex, SKY } from './shared';
import { Baker, loadCity, pixels, type LayerInfo } from './texload';
import { installStandardPatch, makeCityMaterial } from './material';
import { buildLights, clearLights, gridDirty, hero, glow, cube, blink, slotPos, slotDirty, slotDone } from './lights';
import { shareUniforms, touch } from './shareu';
import { dropTargets, fitTarget } from './pool';
import { mergeStatics } from './merge';
import { Pass, Raw, AO, FXDEPTH, REFLZ, COMP, TAA, DOWN, UP, EXPO, FINAL, VIS, LVIS } from './post';
import { GpuTimer, AutoQuality, STEPS, MAXW } from './quality';
import layoutJson from '../city/layout.json';

export { U, SKY, LIGHTS_PARS, SKYVIS, HASH } from './shared';
export { patchStandard } from './material';

const HF = THREE.HalfFloatType, KIND = { scorch: 0, frost: 1, crack: 2, dust: 3, wet: 4, bolt: 5 } as const;
interface Decal { pos: V3; n: V3; r: number; kind: number; birth: number; grow: number; seed: number }
type Cam = { pos: V3; look: V3; fov?: number } | null;
const TOWERS = layoutJson.buildings.filter(b => b.a.startsWith('tower')) as { a: string; front: number[]; yaw: number; want: number[] }[];

export function create(ctx: Ctx): Render & { bakeEnv(): void; layers: LayerInfo[]; tune: Record<string, number>; refreshSkyVis(): void; resetLights(): void } {
  installStandardPatch();
  // 下载和解码从创建时就开始，和别的模块的加载并行
  const infoP = fetch('assets/mat/layers.json').then(r => r.json()) as Promise<LayerInfo[]>, early = Promise.all([pixels('assets/env/sky.avif'), fetch('assets/env/sky.json').then(r => r.json()), pixels('assets/mat/decals.avif')]), cityP = loadCity(infoP);
  const Q = ctx.quality, renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, depth: false }), scene = new THREE.Scene(), fxScene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 1500);
  const gl = renderer.getContext() as WebGL2RenderingContext, _t = Raw.track(gl), gpu = new GpuTimer(gl), auto = new AutoQuality(Q), prof = ctx.params.has('prof');
  // three 拿像素着色器的上限（Windows 上是 16）去管顶点加像素的总数，超了每帧刷十几条警告；真正的总数上限是另一个（Windows 上 32）
  (renderer.capabilities as { maxTextures: number }).maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
  renderer.info.autoReset = false; renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; scene.matrixWorldAutoUpdate = false; renderer.setPixelRatio(1);
  document.getElementById('app')!.append(renderer.domElement);
  const tune: Record<string, number> = { grey: .10, expLo: .10, expHi: .85, bloom: .055, grain: .014, sharp: .95, fog: .0024, fogFall: .022, fogSky: .7, sun: .9, wet: 1, bolt: 7, kick: 1.5, band: 0 };

  // 调节面板：直接改 tune 里的数，下一帧生效
  const knob = (k: string, label: string, min: number, max: number) => { const o = { min, max, label } as unknown as { value: number }; Object.defineProperty(o, 'value', { get: () => tune[k], set: (x: number) => { tune[k] = x; }, enumerable: true }); (ctx.tuning as Record<string, unknown>)['画面.' + k] = o; };
  // 大招会把 tune.grey 按比例压暗（spells/ult.ts），所以旋钮记玩家自己定的数，改的时候保住当时的比例，天亮回来才对得上
  { let mine = tune.grey; (ctx.tuning as Record<string, unknown>)['画面.grey'] = { min: .04, max: .3, label: '전체 밝기', get value() { return mine; }, set value(x: number) { tune.grey *= x / mine; mine = x; } }; }
  knob('fog', '안개 농도', 0, .02); knob('bloom', '블룸', 0, .2); knob('grain', '그레인', 0, .06); knob('sharp', '선명도', 0, 1.5); knob('sun', '서쪽 노을 세기', 0, 4); knob('wet', '노면 습도', 0, 1);

  // 缓冲
  const rt = (o: THREE.RenderTargetOptions = {}) => { const t = new THREE.WebGLRenderTarget(4, 4, { type: HF, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o }); t.texture.colorSpace = THREE.NoColorSpace; return t; };
  const main = rt({ depthBuffer: true, minFilter: THREE.LinearFilter }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); main.depthTexture.format = THREE.DepthFormat;
  const ao = rt({ type: THREE.FloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), fx = rt({ depthBuffer: true }), comp = rt(), hist = [rt(), rt()], bl = Array.from({ length: 6 }, () => rt()), expo = [rt({ type: THREE.FloatType }), rt({ type: THREE.FloatType })];
  const refl = rt({ depthBuffer: true, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }), top = rt({ depthBuffer: true, type: THREE.UnsignedByteType }); top.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); top.setSize(1024, 1024); const low = rt({ depthBuffer: true, type: THREE.UnsignedByteType }); low.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); low.setSize(1024, 1024); // 俯视和仰视的高度，0.25 米一格
  const lvis = rt({ format: THREE.RGFormat }); lvis.setSize(OCT * OCOLS, OCT * OROWS); U.tLightVis.value = lvis.texture;
  const vis = rt({ type: THREE.UnsignedByteType }), reflZ = rt({ type: THREE.FloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); vis.setSize(512, 2048); for (const e of expo) e.setSize(1, 1);
  const V2 = () => new THREE.Vector2(), v = <T>(value: T) => ({ value }), size = V2(), out = V2(), nf = new THREE.Vector2(.1, 1500), proj = new THREE.Vector4(), jit = V2(), invVP = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), curVP = new THREE.Matrix4(), invV = new THREE.Matrix4();
  const T = (t: THREE.WebGLRenderTarget) => v<THREE.Texture | null>(t.texture), dep = v<THREE.Texture | null>(main.depthTexture), aoSize = V2(), fxSize = V2();
  const pAO = new Raw('ao', AO, { tDepth: dep, uProj: v(proj), uNF: v(nf), uSize: v(aoSize), uFrame: U.uFrame, uOn: v(1) });
  const pFxD = new Pass('fxdepth', FXDEPTH, { tDepth: dep }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, colorWrite: false });
  const pReflZ = new Pass('reflz', REFLZ, { tRefl: T(refl), uProj: v(proj) });
  const da = Array.from({ length: 8 }, () => new THREE.Vector4()), db = Array.from({ length: 8 }, () => new THREE.Vector4());
  const gP = glow.map(() => new THREE.Vector4()), gC = glow.map(() => new THREE.Vector3());
  const pComp = new Raw('comp', COMP, { tCol: T(main), tDepth: dep, tAO: T(ao), tFx: T(fx), uNF: v(nf), uSize: v(size), uAOSize: v(aoSize), uFxSize: v(fxSize), uProj: v(proj), uInvV: v(invV), uAOOn: v(1), uFxOn: v(1), uTime: U.uNow, uDn: v(0), uDa: v(da), uDb: v(db), tNoise: U.tNoise, tSky: U.tSky, uSkyR: U.uSkyR, uFlash: U.uFlash, uFogP: v(new THREE.Vector3()), uFogP2: v(35), uGlowP: v(gP), uGlowC: v(gC) });
  const pTAA = new Raw('taa', TAA, { tCur: T(comp), tHist: v(null), tDepth: dep, uSize: v(size), uOut: v(out), uJit: v(jit), uNF: v(nf), uInvVP: v(invVP), uPrevVP: v(prevVP), uReset: v(1), uExp: v(.3), uGain: v(0), uMvA: v(new THREE.Vector4()), uMvB: v(new THREE.Vector4()) });
  const pDown = new Raw('down', DOWN, { tSrc: v(null), uPx: v(V2()), uFirst: v(0) }), pUp = new Raw('up', UP, { tSrc: v(null), uPx: v(V2()), uMix: v(.6) }, true);
  const pExp = new Raw('expo', EXPO, { tSrc: T(bl[3]), tPrev: v(null), uP: v(new THREE.Vector4()), uReset: v(1) });
  const pFinal = new Raw('final', FINAL, { tSrc: v(null), tBloom: T(bl[0]), tExp: v(null), uOut: v(out), uTime: v(0), uSharp: v(.7), uBloom: v(.06), uGrain: v(.02), uKick: v(0) });
  const pVis = new Pass('vis', VIS, { tTop: v(top.depthTexture), uTopY: v(200), uRange: v(202) });
  const lvP = Array.from({ length: OCOLS }, () => new THREE.Vector4()), pLV = new Raw('lvis', LVIS, { tTop: v(top.depthTexture), tLow: v(low.depthTexture), uTopY: v(200), uRange: v(202), uP: v(lvP) });
  const depth = { texture: ao.texture as THREE.Texture | null, near: .1, far: 1500 };

  // 天空、太阳
  const skyMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.NoBlending, uniforms: { tSky: U.tSky, uSkyR: U.uSkyR, uFlash: U.uFlash, uBolt: v(new THREE.Vector3(0, 1, 0)), uIP: v(new THREE.Matrix4()), uIV: v(new THREE.Matrix4()) }, vertexShader: 'in vec3 position; out vec3 vD; uniform mat4 uIP,uIV; void main(){ gl_Position=vec4(position.xy,1.,1.); vec4 q=uIP*vec4(position.xy,1.,1.); vD=mat3(uIV)*(q.xyz/q.w); }', fragmentShader: `precision highp float; in vec3 vD; out vec4 o; uniform vec3 uBolt; ${SKY} void main(){ vec3 d=normalize(vD); vec2 q=vec2(atan(d.z,d.x)*.15915494+.5,1.-asin(clamp(d.y,.004,1.))*.63661977); float l=log2(max(length(fwidth(d))*8192.*.159,1.)); l=mix(l,7.,smoothstep(.975,1.,d.y)); /* 经纬图的极点会收成一个尖，糊掉 */ vec3 c=skyCol(d,l); /* 头顶和东边再蓝一点，西边天际留一道暖光；只画在天上，不带进雾里 */ float h=max(d.y,0.), west=pow(clamp(.5-.5*d.x,0.,1.),5.); c*=mix(vec3(.88,.95,1.10),vec3(1.),west); c*=mix(vec3(1.),vec3(2.1,1.18,.66),west*exp(-h*h*42.)*(1.-.8*min(uFlash.w,1.))); /* 落雷：云从雷柱钻进去的地方透亮，薄处亮、厚处暗，往外很快暗下去 */ if(uFlash.w>.003){ float k=max(dot(d,uBolt),0.), n=dot(textureLod(tSky,q,max(l,1.)).rgb,vec3(.3333)), m=dot(textureLod(tSky,q,6.).rgb,vec3(.3333)), cl=clamp(1.+(n-m)*26.,.25,2.4); c+=vec3(.62,.72,1.)*uFlash.w*exp2(uSkyR.x+m*uSkyR.y)*cl*(.7+2.6*k*k+5.*pow(k,8.)); } o=vec4(c*mix(.10,1.,smoothstep(-.03,.0,d.y)),900.); }` });
  const sky = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), skyMat); sky.frustumCulled = false; sky.renderOrder = 1e4; sky.userData.reflect = true; sky.name = 'sky'; sky.onBeforeRender = (_r, _s, c) => { skyMat.uniforms.uIP.value.copy(c.projectionMatrixInverse); skyMat.uniforms.uIV.value.copy(c.matrixWorld); { const b = skyMat.uniforms.uBolt.value as THREE.Vector3, t = blink.seen, e = c.matrixWorld.elements; if (t && U.uFlash.value.w > .003) b.set(t[0] - e[12], Math.max(20, t[1] - e[13]), t[2] - e[14]).normalize(); } skyMat.uniformsNeedUpdate = true; }; scene.add(sky);
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .70, .46), 1.5), sunDir = new THREE.Vector3(-.80, .52, .30).normalize(), SR = 70; sun.castShadow = true; sun.shadow.mapSize.set(Q.shadows, Q.shadows); Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: 320 }); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .09; sun.shadow.autoUpdate = false; sun.name = 'sun'; for (const l of [sun, hero]) l.layers.enableAll(); scene.add(sun, sun.target, hero); // 灯对所有相机都可见：倒影、俯视图里要是没有灯，three 会以为灯的数量变了，每一趟都把所有材质的程序重找一遍，一帧白花近 1 毫秒
  let flashWas = 0; const lightDir = new THREE.Vector3(), s1 = new THREE.Vector3(), s2 = new THREE.Vector3(), c0 = new THREE.Vector3(); let flashing = false;
  function placeSun() {
    const f = U.uFlash.value, on = blink.live; if (on) lightDir.set(f.x, f.y, f.z); else lightDir.copy(sunDir); if (on !== flashing) { flashing = on; sun.shadow.needsUpdate = true; }
    if (on) { sun.color.setRGB(.80, .88, 1); sun.intensity = f.w * tune.bolt; } else { sun.color.setRGB(1, .74, .54); sun.intensity = tune.sun; }
    // 中心对齐到阴影贴图的像素，镜头动时影子不抖
    const px = 2 * SR / sun.shadow.mapSize.x; s1.set(0, 1, 0).cross(lightDir).normalize(); s2.crossVectors(lightDir, s1); c0.set(Math.round(camera.position.x / 6) * 6, 6, Math.round(camera.position.z / 6) * 6);  const a = Math.round(c0.dot(s1) / px) * px, b = Math.round(c0.dot(s2) / px) * px, c = c0.dot(lightDir); c0.set(0, 0, 0).addScaledVector(s1, a).addScaledVector(s2, b).addScaledVector(lightDir, c);
    sun.target.position.copy(c0); sun.position.copy(c0).addScaledVector(lightDir, 170); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); hero.updateMatrixWorld();
  }

  // 平面反射
  const vcam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), look = new THREE.Vector3(), up = new THREE.Vector3(); vcam.layers.set(1); vcam.matrixAutoUpdate = false;
  const seen = new WeakSet<THREE.Object3D>(); let childN = -1, scanAt = 0;
  // 不透明物体从近到远画，省掉重复着色。只看物体原点会把铺满全场的地面、远景排到最前，所以按包围球中心距离 + 0.7 倍半径排
  const K = new WeakMap<THREE.Object3D, { k: number; f: number }>(), sp = new THREE.Vector3(), sortKey = (o: THREE.Object3D) => { let e = K.get(o); if (!e) K.set(o, e = { k: 0, f: -1 }); if (e.f !== fr) { e.f = fr; const g = (o as THREE.Mesh).geometry, b = (o as THREE.BatchedMesh).isBatchedMesh ? null : g?.boundingSphere; if (!b || !(b.radius >= 0)) e.k = 0; else { sp.copy(b.center).applyMatrix4(o.matrixWorld); e.k = sp.distanceTo(camera.position) + b.radius * .7; } } return e.k; };
  const rank = (o: THREE.Object3D) => (o as THREE.BatchedMesh).isBatchedMesh ? 0 : (o as THREE.InstancedMesh).isInstancedMesh ? 1 : 2; // 批次、实例、普通网格用的贴图单元不一样，混着画每次都要重绑一遍
  renderer.setOpaqueSort((a: { groupOrder: number; renderOrder: number; object: THREE.Object3D; id: number; material: THREE.Material }, b: typeof a) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || rank(a.object) - rank(b.object) || (tune.band ? Math.floor(Math.log2(sortKey(a.object) / 25 + 1) * 1.2) - Math.floor(Math.log2(sortKey(b.object) / 25 + 1) * 1.2) : 0) || a.material.id - b.material.id || sortKey(a.object) - sortKey(b.object) || a.id - b.id); // 同一种材质聚在一起、从近到远：换一次材质要传六十多个 uniform、绑十七张贴图，比多画几个像素贵
  function tagReflect() { scene.traverse(o => { if (seen.has(o)) return; const m = o as THREE.Mesh; if (!m.isMesh) return; seen.add(o); if ((o as THREE.InstancedMesh).isInstancedMesh) { if (m.material === opaque) m.material = opaqueI; else if (m.material === glass) m.material = glassI; } else if ((o as THREE.BatchedMesh).isBatchedMesh) { if (m.material === opaque) m.material = opaqueB; else if (m.material === glass) m.material = glassB; } /* 同一个材质在批次、实例、普通网格之间来回换，three 每次都要重找程序 */ let yes = o.userData.reflect as boolean | undefined; if (yes === undefined) { const mt = m.material as THREE.Material, name = Array.isArray(mt) ? '' : mt.name; if (name === 'bark') yes = false; /* 倒影里树干藏在树冠底下，看不出少了 */ else if (name.startsWith('city-') || (o as THREE.SkinnedMesh).isSkinnedMesh || (o as THREE.BatchedMesh).isBatchedMesh || (o as THREE.InstancedMesh).isInstancedMesh) yes = true; else { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); yes = m.geometry.boundingSphere!.radius * m.scale.x > 1; } } const ct = (o as unknown as { _colorsTexture?: THREE.DataTexture })._colorsTexture; if (ct && !ct.version) ct.needsUpdate = true; /* 从没写过颜色的批次，颜色贴图不会上传，采到全 0 就成了满身霜灰 */ if (yes) o.layers.enable(1); if (!(o as THREE.SkinnedMesh).isSkinnedMesh && o !== sky && o.layers.mask & 1 && !(m.material as THREE.Material).transparent && !under(o, 'player')) o.layers.enable(4); }); }
  const under = (o: THREE.Object3D | null, n: string) => { for (; o; o = o.parent) if (o.name === n) return true; return false; };
  const fxVisible = () => { for (const c of fxScene.children) if (c.visible) return true; return false; };
  function reflectFx() {
    // 火球、烟也要倒映在湿路面上：深度换成镜像里的，alpha（距离）不许写
      pReflZ.run(renderer, reflZ); const a = renderer.properties.get(ao.texture) as { __webglTexture: WebGLTexture }, keep = a.__webglTexture; a.__webglTexture = (renderer.properties.get(reflZ.texture) as { __webglTexture: WebGLTexture }).__webglTexture; renderer.setRenderTarget(refl); gl.colorMask(true, true, true, false); vcam.layers.enable(0); renderer.render(fxScene, vcam); vcam.layers.set(1); gl.colorMask(true, true, true, true); a.__webglTexture = keep;
  }
  function renderReflection() {
    s1.copy(camera.position); vcam.position.set(s1.x, -s1.y, s1.z); camera.getWorldDirection(look); look.y *= -1; look.add(vcam.position); up.set(0, 1, 0).applyQuaternion(camera.quaternion); up.y *= -1; vcam.up.copy(up); vcam.lookAt(look); vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrix(); vcam.matrixWorld.copy(vcam.matrix); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert(); vcam.fov = 148; /* 只给构件批次估“看不清的小块”用，投影矩阵另外给：倒影里少画碎东西 */ vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrix.elements[8] = vcam.projectionMatrix.elements[9] = 0;
    U.uReflMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse); vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert();
    // 斜近平面：把路面以下裁掉
    plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), look.set(0, .012, 0)).applyMatrix4(vcam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const p = vcam.projectionMatrix.elements; q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); clip.multiplyScalar(2 / clip.dot(q)); p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    U.tRefl.value = null; U.uPass.value = 1; touch(); renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, vcam);
    if (warmFx || fxVisible()) { if (prof) { gpu.end(); gpu.begin('reflfx'); } reflectFx(); }
    U.uPass.value = 0; U.tRefl.value = refl.texture; U.uReflCam.value.set(vcam.position.x, vcam.position.y, vcam.position.z, refl.height * .5 * camera.projectionMatrix.elements[5]); touch();
  }

  // 天穹遮蔽：俯视高度图 → 切片。平时不更新，场面在变时每 1.5 秒重算一轮，分 8 帧画完
  // 仰视那张只为知道高架、横臂这类悬空物的底面高度，给灯的遮挡用
  const tcam = new THREE.OrthographicCamera(-128, 128, 128, -128, 0, 202), lcam = new THREE.OrthographicCamera(-128, 128, 128, -128, 0, 202), topMat = new THREE.MeshBasicMaterial({ colorWrite: false }); tcam.position.set(0, 200, 0); tcam.up.set(0, 0, -1); tcam.lookAt(0, 0, 0); lcam.position.set(0, -1, 0); lcam.up.set(0, 0, 1); lcam.lookAt(0, 9, 0); for (const c of [tcam, lcam]) { c.layers.set(4); c.userData.still = true; /* 正往下坐的大楼不进俯视图 */ c.updateMatrixWorld(); } let slice = -1, visAt = -1, sinkAt = 0, lowNext = false; /** 可破坏构件的大批次（破坏模块的 PartBatch）。shadowMin：半径比它小的不进太阳阴影，米 */ const big: { shadowMin: number }[] = [];
  function renderTop(c = tcam, t = top) { scene.overrideMaterial = topMat; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, c); renderer.shadowMap.autoUpdate = true; scene.overrideMaterial = null; }
  /** 灯的低精度阴影，一盏一格，只重画脏了的：瞬时灯（第 0 行）当帧画完，常亮灯一次最多 max 盏。要在 Raw.begin 之后调 */
  let slotAt = OCOLS; const N = OCOLS * OROWS, vpS = [0, 0, 0, OCT];
  function lightSpan(s: number, e: number) { const r = s / OCOLS | 0; for (let i = 0; i < OCOLS; i++) lvP[i].fromArray(slotPos, (r * OCOLS + i) * 4); vpS[0] = (s - r * OCOLS) * OCT; vpS[1] = r * OCT; vpS[2] = (e - s) * OCT; pLV.run(renderer, lvis, vpS); for (let i = s; i < e; i++) slotDone(i); }
  /** 从 s 起连着的脏格一次画 */
  const spanEnd = (s: number, max: number) => { const lim = Math.min((s / OCOLS | 0) * OCOLS + OCOLS, s + max); let e = s + 1; while (e < lim && slotDirty[e]) e++; return e; };
  function lightSlots(max: number) { for (let s = 0; s < OCOLS; s++) if (slotDirty[s]) { const e = spanEnd(s, OCOLS); lightSpan(s, e); s = e - 1; } if (max > 0) for (let k = 0, n = 0; k < N - OCOLS && n < max; k++) { if (slotAt >= N) slotAt = OCOLS; const s = slotAt; if (!slotDirty[s]) { slotAt++; continue; } if (slotPos[s * 4 + 3] <= 0) { slotDone(s); slotAt++; continue; } const e = spanEnd(s, max - n); lightSpan(s, e); n += e - s; k += e - s - 1; slotAt = e; } }
  const slotsDirty = () => { for (let i = 0; i < N; i++) if (slotDirty[i]) return true; return false; };
  function visStep(all: boolean) { if (slice < 0) return; do { for (let x = sinkAt === ctx.time.real || all ? 256 : 0; x >= 0; x -= 256) { /* 右半：大楼往下坐的时候留着原来的 */ vis.scissorTest = true; vis.scissor.set(x, all ? 0 : slice * 256, 256, all ? 2048 : 256); vis.viewport.set(x, 0, 256, 2048); pVis.run(renderer, vis); } slice = all ? 8 : slice + 1; } while (all && slice < 8); if (slice >= 8) { slice = -1; U.tSkyVis.value = vis.texture; U.uSkyVisOn.value = 1; } }

  // 环境图
  const pm = new THREE.PMREMGenerator(renderer); let envRT: THREE.WebGLRenderTarget | null = null, envWait = -1;
  function bakeEnv() { if (!skyReady) return; const f = U.uFrame.value; U.uPass.value = 1; touch(); renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; const n = pm.fromScene(scene, 0, .3, 1500, { size: 256, position: new THREE.Vector3(0, 9, 0) }); renderer.autoClear = false; renderer.shadowMap.autoUpdate = true; U.uPass.value = 0; U.uFrame.value = f; touch(); scene.environment = n.texture; envRT?.dispose(); envRT = n; }
  let skyReady = false;

  // 投影灯的六面阴影分帧画：three 一次画六面，这里让不该画的面既不清也不画
  const clear0 = renderer.clear.bind(renderer), hs = hero.shadow, cam0 = hs.getCamera.bind(hs), fru0 = hs.getFrustum.bind(hs), sfr0 = sun.shadow.getFrustum.bind(sun.shadow); let face = -1;
  (hs as unknown as { getCamera(f: number): THREE.Camera }).getCamera = f => { face = f; return (cam0 as (f: number) => THREE.Camera)(f); }; (hs as unknown as { getFrustum(f: number): THREE.Frustum }).getFrustum = f => { scene.visible = (cube.todo & 1 << face) !== 0; face = -1; return (fru0 as (f: number) => THREE.Frustum)(f); };
  (sun.shadow as unknown as { getFrustum(f: number): THREE.Frustum }).getFrustum = f => { scene.visible = true; return (sfr0 as (f: number) => THREE.Frustum)(f); }; renderer.clear = (c?: boolean, d?: boolean, t?: boolean) => { if (face >= 0 && !(cube.todo & 1 << face)) return; clear0(c, d, t); };
  /** 预热：第一帧前把所有物体（含暂时隐藏的）、六面阴影、反射、特效、每个全屏处理都真画一遍，运行中就不会再编译着色器、上传贴图 */
  let warmN = 0; function prewarm() {
    const off: THREE.Object3D[] = [], cull: THREE.Object3D[] = [], m = camera.layers.mask, one: [THREE.InstancedMesh, number][] = []; camera.layers.enableAll(); for (const r of [scene, fxScene]) r.traverse(o => { if (!o.visible) { off.push(o); o.visible = true; } if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } const im = o as THREE.InstancedMesh; if (im.isInstancedMesh && !im.count) { one.push([im, im.count]); im.count = 1; } });
    try {
      hero.position.copy(camera.position); hero.distance = 60; hero.updateMatrixWorld(); for (let k = 0; k < 2; k++) { cube.todo = 63; sun.shadow.needsUpdate = hs.needsUpdate = true; renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); scene.visible = true; } // 两遍：第一遍画阴影时 three 还没登记灯的数量，编出来的阴影着色器不是运行时用的那份
      Raw.begin(renderer); for (const p of [pAO, pComp, pTAA, pDown, pUp, pExp, pFinal, pLV]) p.build(renderer); Raw.end(renderer);
      renderer.setRenderTarget(fx); renderer.setClearColor(0, 0); renderer.clear(); pFxD.run(renderer, fx); renderer.render(fxScene, camera); warmFx = true; if (Q.reflections) renderReflection(); warmFx = false; renderTop(vcam as unknown as THREE.OrthographicCamera, refl); renderTop();
      gl.finish();
    } catch (e) { console.warn('预热没跑完：' + e); }
    // 自动画质用得到的每一档缓冲先开好、清一遍，运行中换档只是换个指针
    if (!Q.ultra && (Q.auto || ctx.params.has('test') || Q.level === 'high')) { const [a, b] = [Q.scale, Q.fxScale]; for (const [x, y] of STEPS) { Q.scale = x; Q.fxScale = y; resize(); for (const t of [main, comp, ao, fx, refl, reflZ]) { renderer.setRenderTarget(t); renderer.clear(); } } Q.scale = a; Q.fxScale = b; resize(); }
    scene.visible = true; cube.todo = cube.valid = 0; for (const o of off) o.visible = false; for (const o of cull) o.frustumCulled = true; for (const [o, n] of one) o.count = n; camera.layers.mask = m; warmN = -1;
  }
  let warmFx = false;
  // 分趟计时：three 画完阴影会把目标切回主缓冲，趁这时把计时从 shadow 换成 main
  let split = false; if (prof) { const srt = renderer.setRenderTarget.bind(renderer); renderer.setRenderTarget = (t, ...a) => { srt(t, ...a); if (split && t === main) { split = false; gpu.end(); gpu.begin('main'); } }; }
  /** 测试模式下盯着着色器数量：运行中又编译了就打出来，谁的材质一看名字就知道 */
  const keys = new Set<string>(); function watchPrograms() { const P = renderer.info.programs as unknown as { cacheKey: string; name: string }[]; if (P.length === warmN) return; for (const p of P) { if (keys.has(p.cacheKey)) continue; keys.add(p.cacheKey); if (warmN >= 0) { const a = p.cacheKey.split(','); let near = '', nd = 1e9; for (const k of keys) { const b = k.split(','); if (b[0] !== a[0] || b.length !== a.length || k === p.cacheKey) continue; const d = a.map((v, i) => v === b[i] ? '' : `${i}:${b[i].slice(-40)}→${v.slice(-40)}`).filter(Boolean); if (d.length < nd) { nd = d.length; near = d.join(' '); } } console.warn(`运行中编译了着色器 ${p.name || a[0].slice(-40)}，和最像的那份差在 ${near || '（没有同类）'}`); } } warmN = P.length; }

  // 尺寸
  let W = 0, H = 0, reset = 2, dirty = true;
  /** 按屏幕的真实像素出图。系统缩放 125%、150% 时 innerWidth 比真实像素少，照它画再由浏览器拉大就是一片糊。最多两倍，横向不超过 3840 */
  function fit() { const k = Math.max(1, Math.min(devicePixelRatio || 1, 2, 3840 / innerWidth)); W = Math.max(8, Math.round(innerWidth * k)); H = Math.max(8, Math.round(innerHeight * k)); renderer.setSize(W, H, false); const st = renderer.domElement.style; st.width = '100vw'; st.height = '100vh'; camera.aspect = W / H; camera.updateProjectionMatrix(); dirty = true; }
  function resize() { dirty = false; const same = hist[0].width === W && hist[0].height === H; const sc = Q.scale > 1 ? Math.max(1, Math.min(Q.scale, MAXW / W)) : Q.scale, w = Math.round(W * sc), h = Math.round(H * sc), rw = Q.ultra ? Math.round(w * .67) : w >> 1, rh = Q.ultra ? Math.round(h * .67) : h >> 1; size.set(w, h); out.set(W, H); fitTarget(renderer, main, w, h); fitTarget(renderer, comp, w, h); aoSize.set(w >> 1, h >> 1); fitTarget(renderer, ao, w >> 1, h >> 1); fxSize.set(Math.round(w * Q.fxScale), Math.round(h * Q.fxScale)); fitTarget(renderer, fx, fxSize.x, fxSize.y); fitTarget(renderer, refl, rw, rh); fitTarget(renderer, reflZ, rw, rh); for (const t of hist) t.setSize(W, H); bl.forEach((t, i) => t.setSize(Math.max(1, W >> i + 1), Math.max(1, H >> i + 1))); if (!same) { reset = 2; dropTargets(renderer); } } // 只换渲染比例时历史还能用，不会闪
  addEventListener('resize', fit); fit(); let key = '';

  // 贴花
  const decals: Decal[] = [], keep: Decal[] = []; let decalDirty = true, decalNow = 0;
  function buildDecals(now: number) { // 贴花写进网格的后 8 个槽；新的盖旧的
    let live = 0; for (const d of decals) if (d.birth <= now) live++; if (!gridDirty && !decalDirty && live === decalNow) return; gridTex.needsUpdate = true; if (!gridDirty) for (let i = 0; i < gridData.length; i += 16) gridData.fill(255, i + 8, i + 16);
    const redo = decalDirty || live !== decalNow || fr % 30 === 0;
    // 每格只有 8 个槽。被同类新贴花整个盖住的旧贴花不画；剩下的大的先占槽，挤掉的只会是小块，不会露出方格直边
    if (redo) { keep.length = 0; for (let i = decals.length - 1; i >= 0 && keep.length < MAXD; i--) { const d = decals[i]; if (d.birth > now) continue; let hid = false; for (const e of keep) if (e.kind === d.kind && now > e.birth + e.grow && e.r > d.r && Math.hypot(e.pos[0] - d.pos[0], e.pos[1] - d.pos[1], e.pos[2] - d.pos[2]) + d.r * .75 < e.r && e.n[0] * d.n[0] + e.n[1] * d.n[1] + e.n[2] * d.n[2] > .9) { hid = true; break; } if (!hid) keep.push(d); } if (keep.length > 8) keep.sort((a, b) => (b.r >= 2.5 ? 1 : 0) - (a.r >= 2.5 ? 1 : 0)); decalTex.needsUpdate = true; }
    let n = 0; for (const d of keep) { const o = n * 4, o1 = (DECAL_W + n) * 4, o2 = (DECAL_W * 2 + n) * 4; decalData.set(d.pos, o); decalData[o + 3] = d.r; decalData.set(d.n, o1); decalData[o1 + 3] = d.kind + .25; decalData[o2] = d.birth; decalData[o2 + 1] = d.grow; decalData[o2 + 2] = d.seed;
      const h = GRID * CELL / 2, x0 = Math.max(0, Math.floor((d.pos[0] - d.r + h) / CELL)), x1 = Math.min(GRID - 1, Math.floor((d.pos[0] + d.r + h) / CELL)), z0 = Math.max(0, Math.floor((d.pos[2] - d.r + h) / CELL)), z1 = Math.min(GRID - 1, Math.floor((d.pos[2] + d.r + h) / CELL)); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const cx = Math.max(0, Math.abs((x + .5) * CELL - h - d.pos[0]) - CELL / 2), cz = Math.max(0, Math.abs((z + .5) * CELL - h - d.pos[2]) - CELL / 2); if (cx * cx + cz * cz > d.r * d.r) continue; /* 圆碰不到的角上那几格不占名额 */ const g = z * GRID * 16 + x * 16 + 8; let s = 0; while (s < 8 && gridData[g + s] !== 255) s++; if (s < 8) gridData[g + s] = n; } n++; }
    decalDirty = false; decalNow = live; U.uDecN.value = n;
  }

  const zones: { x: number; z: number; r: number; l: number }[] = [], opaque = makeCityMaterial('opaque'), glass = makeCityMaterial('glass'), opaqueI = makeCityMaterial('opaque'), glassI = makeCityMaterial('glass'), opaqueB = makeCityMaterial('opaque'), glassB = makeCityMaterial('glass'); let nd = 0, fr = 0, hi = 0, ei = 0; const layers: LayerInfo[] = [], jv = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, lastPos = new THREE.Vector3(), lastP = new THREE.Vector3(), lastC = new THREE.Vector3(1e9, 0, 0); let lastFov = 0, activeVis = 0, busyMs = 0, reflK = 1;
  const warps = Array.from({ length: 8 }, () => ({ p: new THREE.Vector3(), r: 1, s: 0, k: 0 })), projectWarps = () => { let n = 0; const f = camera.projectionMatrix.elements; for (let i = 0; i < nd; i++) { const w = warps[i], p = s2.copy(w.p).applyMatrix4(camera.matrixWorldInverse), z = -p.z; if (z < .2) continue; da[n].set(p.x * f[0] / z * .5 + .5, p.y * f[5] / z * .5 + .5, w.r * f[5] / z * .5, z); db[n].set(w.s, w.r, w.k, 0); n++; } nd = 0; return n; }; // 扭曲源投到屏幕
  // 倒流松手、重置：当帧就把不该在的东西清掉，不等周期清理
  /** 断电的圈，着色器里只有四个。大楼又长又扁，一个圆要么盖不住两头、要么把隔壁铺面也灭了：沿长边放两个（dx、dz 是离楼心多远，q 是各自的半径）；楼塌得多、圈不够时，早塌的退回一个 */
  const dead: { x: number; z: number; r: number; t: number; dx: number; dz: number; q: number }[] = [], putDead = () => { const n = Math.min(4, dead.length); let spare = 4 - n, k = 0; for (let i = 0; i < n; i++) { const d = dead[dead.length - 1 - i]; if (d.q && spare > 0) { spare--; U.uDead.value.set([d.x + d.dx, d.z + d.dz, d.q, d.t, d.x - d.dx, d.z - d.dz, d.q, d.t], k * 4); k += 2; } else U.uDead.value.set([d.x, d.z, d.r, d.t], k++ * 4); } U.uDeadN.value = k; for (; k < 4; k++) U.uDead.value.set([0, 0, 0, 1e9], k * 4); };
  const putPower = () => { U.uPowerN.value = zones.length; zones.forEach((z, k) => U.uPower.value.set([z.x, z.z, z.r, z.l], k * 4)); };
  ctx.bus.on('rewind', e => { if (e.active) return; const now = ctx.time.now + 1e-6; for (let i = decals.length - 1; i >= 0; i--) if (decals[i].birth > now) decals.splice(i, 1); decalDirty = true; for (let i = dead.length - 1; i >= 0; i--) if (dead[i].t > now) dead.splice(i, 1); putDead(); visAt = -1; activeVis = 3; });
  ctx.bus.on('reset', () => { decals.length = 0; decalDirty = true; zones.length = 0; putPower(); dead.length = 0; putDead(); visAt = -1; activeVis = 4; reset = Math.max(reset, 1); });
  // 楼一开始塌，屋里的电先断：窗灯闪几下灭掉（按 now 求值，倒流会亮回来）
  ctx.bus.on('collapse', e => { if (e.size[1] < 3.7 || ctx.time.rewinding) return; if (dead.some(d => Math.hypot(d.x - e.pos[0], d.z - e.pos[2]) < 6 && d.t <= ctx.time.now)) return; const o = { x: e.pos[0], z: e.pos[2], r: Math.max(e.size[0], e.size[2]) * .62, t: ctx.time.now, dx: 0, dz: 0, q: 0 }, L = /^tower/.test(e.building) ? TOWERS.find(b => e.building.startsWith(b.a)) : undefined;
    if (L) { const [w, , d] = L.want, c = Math.cos(L.yaw), s = Math.sin(L.yaw), a = w / 2, h = d / 2; o.x = L.front[0] - s * h; o.z = L.front[1] - c * h; o.r = Math.min(Math.max(w, d) * .62, Math.min(w, d) * .5 + 4); if (w > d * 1.2) { const m = a * .48; o.dx = c * m; o.dz = -s * m; o.q = Math.hypot(a - m, h) + .5; } else o.r = Math.hypot(a, h) + .3; }
    dead.push(o); if (dead.length > 16) dead.shift(); putDead(); });
  const mvA = pTAA.u.uMvA.value as THREE.Vector4, mvB = pTAA.u.uMvB.value as THREE.Vector4, cpu: Record<string, number> = {}, cpuOn = ctx.params.has('cpu') || ctx.params.has('test');
  const trace = ctx.params.has('trace'); const pass = (n: string, f: () => void) => { if (prof) gpu.begin(n); const a = trace && fr < 6 ? performance.now() : 0, c = cpuOn ? performance.now() : 0; f(); if (cpuOn) cpu[n] = (cpu[n] ?? 0) + (performance.now() - c - (cpu[n] ?? 0)) * .06; if (prof) gpu.end(); if (a) { gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const t = performance.now() - a; if (t > 30) console.log(`@帧${fr} ${n} ${t.toFixed(0)}ms`); } };

  /** 还没有几何、先藏着的批 */ const bare: THREE.BatchedMesh[] = [];
  const self: ReturnType<typeof create> = {
    name: 'render', renderer, scene, fxScene, camera, depth, layers, tune, bakeEnv, resetLights: clearLights, refreshSkyVis() { visAt = -1; activeVis = 4; },
    async init() {
      const t0 = performance.now(), mark = (n: string) => { if (ctx.params.has('test')) console.log(`@渲染 ${n} ${(performance.now() - t0).toFixed(0)}ms`); }; if (ctx.params.has('auto')) Q.auto = true; auto.apply(); if (ctx.params.has('scale')) { Q.auto = false; Q.scale = +ctx.params.get('scale')!; }
      const bk = new Baker(renderer), info = await infoP; if (Q.ultra) { bk.fine = 2; hero.shadow.mapSize.set(2048, 2048); } layers.push(...info);
      const por: Record<string, number> = { concrete: .85, tile: .12, brick: .85, steel: 0, glass: 0, wood: .6, asphalt: .72, plastic: 0, car: 0, fabric: .9, soil: .95 }, pal = new Uint8Array(8 * 32 * 4), c = new THREE.Color();
      info.forEach((l, i) => { U.uLay.value[i].set(1 / l.metres, l.metal, l.rough, por[l.mat] ?? .5); for (let k = 0; k < 8; k++) { c.set('#' + l.palette[k]); pal.set([c.r * 255, c.g * 255, c.b * 255, 255].map(Math.round), (i * 8 + k) * 4); } });
      const pf = new Float32Array(8 * 32 * 4); info.forEach((l, i) => { for (let k = 0; k < 8; k++) { c.set('#' + l.palette[k]); pf.set([c.r, c.g, c.b, 1], (i * 8 + k) * 4); } }); const pt = new THREE.DataTexture(pf, 8, 32, THREE.RGBAFormat, THREE.FloatType); pt.needsUpdate = true; U.tPal.value = pt;
      const [skyIm, skyInfo, dec] = await early;
      if (skyIm) { U.tSky.value = bk.flat(skyIm, 'bc7', false, true); { const g = bk.gl; bk.begin(); g.bindTexture(g.TEXTURE_2D, (U.tSky.value as unknown as { sourceTexture: WebGLTexture }).sourceTexture); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); bk.end(); } /* 上下不能绕回去，不然天顶的模糊层会混进地平线的暖色 */ U.uSkyR.value.set(skyInfo.lo, skyInfo.hi - skyInfo.lo); skyIm.close(); }
      if (dec) { bk.begin(); const g = bk.gl, s = bk.temp(dec, dec.width, dec.height, g.RGBA8, false), d = bk.alloc('bc7', 512, 512, 5, false); for (let i = 0; i < 5; i++) { const p = bk.prep(s, 512, 512, 6, i * 512, 0); bk.encode(p, d, i, false); bk.free(p); } bk.free(s); bk.end(); U.tDecalA.value = bk.wrapTex(d); }
      { const only = new THREE.Scene(); only.add(sky); renderer.autoClear = true; envRT = pm.fromScene(only, 0, .3, 1500, { size: 256, position: new THREE.Vector3(0, 9, 0) }); renderer.autoClear = false; scene.environment = envRT.texture; scene.add(sky);
        // 大楼、玻璃这几个最重的着色器现在就交出去编：它们的网格早就在场景里，几何和贴图还没到也不碍事。目标要先设成缓冲，不然编出来的是直接上屏的那一版，用不上
        if (!ctx.params.has('x_early')) { const at = renderer.getRenderTarget(); renderer.setRenderTarget(main); for (const o of scene.children) if ((o as THREE.BatchedMesh).isBatchedMesh) { if ((o as THREE.BatchedMesh).geometry.attributes.normal) renderer.compile(o, camera, scene); else { o.visible = false; bare.push(o as THREE.BatchedMesh); } } renderer.setRenderTarget(at); } /* 缓冲还没开的空批（测试场景才有）先藏着：没有 normal 时编出来的是平面着色那一版，几何到了 three 也不会自己换 */ /* 只编这两批：地面的材质特效模块还要接一手，编早了它就接不上（翘起的路面板会没有标线） */ performance.mark('细 环境占位'); } // 先用纯天空环境图占位，尺寸和正式的一样，免得换图时重编译
      mark('天空贴花'); const t = await cityP(bk, mark); mark('材质'); performance.mark('细 材质'); U.tAlb.value = t.albedo; U.tNrm.value = t.normal; U.tHgt.value = t.height; if (t.signage) U.tSign.value = t.signage; if (t.screen) U.tScreen.value = t.screen; if (t.interior) U.tRoom.value = t.interior;
      skyReady = true; vramTex = bk.bytes; envWait = 1; resize();
    },
    distort(o) { if (nd >= 8) return; const d = warps[nd++]; d.p.set(...o.pos); d.r = o.radius; d.s = o.strength; d.k = o.kind === 'lens' ? 0 : o.kind === 'haze' ? 1 : 2; }, // 先记下，等本帧机位定了再投影
    decal(o) { const n = Math.hypot(...o.normal) || 1; if (decals.length >= MAXD) decals.shift(); decals.push({ pos: [...o.pos], n: o.normal.map(x => x / n) as V3, r: o.radius, kind: KIND[o.kind], birth: o.birth, grow: o.grow ?? 0, seed: (o.seed ?? ctx.rand()) % 1 }); decalDirty = true; },
    cityMaterial: k => k === 'glass' ? glass : opaque,
    setPower(pos, radius, level) { const i = zones.findIndex(z => Math.hypot(z.x - pos[0], z.z - pos[2]) < .5 && Math.abs(z.r - radius) < .5); if (i >= 0) { if (level >= 1) zones.splice(i, 1); else zones[i].l = level; } else if (level < 1) { if (zones.length >= 8) zones.shift(); zones.push({ x: pos[0], z: pos[2], r: radius, l: level }); } putPower(); },
    mover(pos, delta, radius, height) { const d = Math.hypot(...delta); if (d < 1e-4 || d > 1.5) return; mvA.set(pos[0], pos[1], pos[2], radius); mvB.set(delta[0], delta[1], delta[2], height); },
    late() { const c = (window as never as { __game?: { cam: Cam } }).__game?.cam; if (c) { camera.position.set(...c.pos); camera.lookAt(...c.look); if (c.fov && c.fov !== camera.fov) { camera.fov = c.fov; camera.updateProjectionMatrix(); } } },
    render() {
      for (let i = bare.length; i--;) if (bare[i].geometry.attributes.normal) { bare[i].visible = true; bare.splice(i, 1); }
      renderer.info.reset(); if (prof || fr % 3 === 0) gpu.poll(); const tm = ctx.time, now = tm.now, fresh = fr++; if (Q.auto && auto.tick(gpu.fast('frame'), busyMs, tm.realDt)) dirty = true; const k = `${Q.scale}|${Q.fxScale}`; if (k !== key) { key = k; dirty = true; } if (dirty) resize(); if (!prof && fresh % 3 === 0) gpu.begin('frame'); /* 三帧量一次：每次开始、结束、取结果都要催一遍显卡进程 */
      camera.updateMatrixWorld(); scene.updateMatrixWorld(); fxScene.updateMatrixWorld(); U.uNow.value = now; U.uWet.value = tune.wet; U.uFrame.value = fresh % 64; proj.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5], 0, 0); { const a = cpuOn ? performance.now() : 0; buildLights(now, camera.position); buildDecals(now); if (cpuOn) cpu.grid = (cpu.grid ?? 0) * .94 + (performance.now() - a) * .06; } placeSun(); touch(); shareUniforms(renderer);
      if (scene.children.length !== childN || fresh > scanAt) { childN = scene.children.length; scanAt = fresh + 40; tagReflect(); }
      if (camera.position.distanceTo(lastPos) > 4 || Math.abs(camera.fov - lastFov) > 6) reset = Math.max(reset, 1); lastPos.copy(camera.position); lastFov = camera.fov;
      // 天穹遮蔽和环境图：加载完整跑一次，之后只在场面变化时慢慢更新
      if (skyReady && envWait > 0 && --envWait === 0) { const cut = ctx.params.has('nomerge') ? 0 : mergeStatics(scene); if (cut) scene.updateMatrixWorld(); if (ctx.params.has('test')) console.log(`@渲染 静态街景并掉 ${cut} 笔`); for (const o of scene.children) if ('shadowMin' in o) big.push(o as never); const T0 = performance.now(), say = (n: string) => { if (ctx.params.has('test')) { gl.finish(); console.log(`@渲染 第一帧 ${n} ${(performance.now() - T0).toFixed(0)}ms`); } }; tagReflect(); renderTop(); renderTop(lcam, low); say('俯视图'); slice = 0; pass('vis0', () => visStep(true)); slotDirty.fill(1); Raw.begin(renderer); lightSlots(999); Raw.end(renderer); say('灯影'); pass('env0', bakeEnv); say('环境图'); pass('warm', prewarm); say('预热'); }
      if (!ctx.destruction?.settled()) activeVis = 3; if (tm.rewinding && tm.dt < 0) visAt = tm.real + .1; /* 正往回倒：半空的碎块在俯视图里会当成顶天立地的柱子，把楼面压黑，停住了再重画 */ if (!ctx.destruction?.sinking?.()) sinkAt = tm.real; if (activeVis > 0 && slice < 0 && tm.real > visAt) { visAt = tm.real + 1.5 + (Q.lite ?? 0); activeVis--; pass('top', renderTop); slice = 0; lowNext = true; } else if (lowNext) { lowNext = false; pass('low', () => renderTop(lcam, low)); slotDirty.fill(1); } else if (slice >= 0) pass('vis', () => visStep(false));
      if (U.uSkyVisOn.value && cube.fresh) pass('lvis', () => { Raw.begin(renderer); lightSlots(0); Raw.end(renderer); }); cube.fresh = false; // 只有刚亮起来的灯要当帧画，其余的留到帧尾一起
      // 阴影：有东西在动就四帧画一次（余晖很弱、影子很软，一秒十五次看不出；落雷当帧重画），只有人在走四帧一次，全静止十二帧一次；中心按 6 米一格跳，转头不用重画。反射放在另一帧
      const still = (self as { calm?: number }).calm ?? 0; if (still > 0) (self as { calm?: number }).calm = still - 1; /* 全屏强光的头几帧（陨石落地）：太阳阴影和倒影先用旧的，看不出 */ const every = (Q.ultra ? 1 : 2) + (Q.lite ?? 0), turn = fresh % every, first = reset > 0; const pp = ctx.player?.pos, moved = pp ? pp.distanceToSquared(lastP) > 1e-6 : false; if (pp) lastP.copy(pp); const cx = sun.target.position.distanceToSquared(lastC) > .01, busy = ctx.destruction && !ctx.destruction.settled();
      hs.needsUpdate = cube.todo !== 0; if (first || !still && (cx || (busy ? fresh % (every * 2) === 0 : moved ? fresh % 4 === 0 : fresh % 12 === 0))) { sun.shadow.needsUpdate = true; lastC.copy(sun.target.position); for (const b of big) b.shadowMin = busy ? .6 : .2; /* 乱飞的小碎块在余晖里本来就没有影子，全画一遍要四五毫秒 */ } touch(); reflK += Math.sign((Q.reflections ? 1 : 0) - reflK) * Math.min(.03, Math.abs((Q.reflections ? 1 : 0) - reflK)); U.uReflK.value = reflK; const wantRefl = reflK > 0 && camera.position.y > .15; if (wantRefl && ((turn === 1 || every === 1) && !still || first)) { renderer.shadowMap.autoUpdate = false; pass('refl', renderReflection); renderer.shadowMap.autoUpdate = true; } if (!wantRefl) U.uReflCam.value.w = 0; touch();
      // 主场景，带亚像素抖动
      const pe = camera.projectionMatrix.elements; nf.set(camera.near, camera.far); const ji = fresh % 16 + 1; jit.set(jv(ji, 2) - .5, jv(ji, 3) - .5); curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); invVP.copy(curVP).invert(); invV.copy(camera.matrixWorld);
      pe[8] = -2 * jit.x / size.x; pe[9] = -2 * jit.y / size.y; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      pass(prof ? 'shadow' : 'main', () => { renderer.setRenderTarget(main); renderer.setClearColor(0, 1); renderer.clear(); split = prof; renderer.render(scene, camera); split = false; scene.visible = true; if (cube.todo) { cube.valid |= cube.todo; cube.todo = 0; } });
      pAO.u.uOn.value = Q.ao ? 1 : 0; Raw.begin(renderer); pass('ao', () => pAO.run(renderer, ao));
      const fxOn = fxVisible(); pComp.u.uFxOn.value = fxOn ? 1 : 0; if (fxOn) pass('fx', () => { touch(); Raw.end(renderer); renderer.setRenderTarget(fx); renderer.setClearColor(0, 0); renderer.clear(); pFxD.run(renderer, fx); renderer.render(fxScene, camera); Raw.begin(renderer); });
      pe[8] = pe[9] = 0; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      pComp.u.uAOOn.value = Q.ao ? 1 : 0; pComp.u.uDn.value = projectWarps(); (pComp.u.uFogP.value as THREE.Vector3).set(tune.fog, tune.fogFall, tune.fogSky); for (let i = 0; i < 4; i++) { const g = glow[i], c = gC[i].copy(g.c), m = Math.max(c.x, c.y, c.z), l = g.l; gP[i].copy(g.p); if (l && g.s > 0) { if ((fresh & 15) === i * 4 && m > 300 && ctx.destruction) { s1.copy(g.p as unknown as THREE.Vector3).sub(camera.position); const d = s1.length(); l.gt = d < 4 || !ctx.destruction.raycast(camera.position, s1.divideScalar(d), d - 2) ? 1 : .15; } l.gv += (l.gt - l.gv) * .2; } c.multiplyScalar(g.s > 0 ? .75 * (l?.gv ?? 1) / (1 + m / 180) : 0); } // 很亮的爆炸光压一下，免得整条街一片白雾
      pass('comp', () => pComp.run(renderer, comp));
      const h0 = hist[hi], h1 = hist[hi ^= 1]; pTAA.u.tHist.value = h0.texture; pTAA.u.uReset.value = first ? 1 : 0; { const w = U.uFlash.value.w; pTAA.u.uGain.value = Math.abs(w - flashWas) > .05 ? 1 : 0; flashWas = w; } pass('taa', () => pTAA.run(renderer, h1)); mvA.w = 0; prevVP.copy(curVP);
      pass('bloom', () => { let src = h1; bl.forEach((t, i) => { pDown.u.tSrc.value = src.texture; pDown.u.uPx.value.set(1 / src.width, 1 / src.height); pDown.u.uFirst.value = i ? 0 : 1; pDown.run(renderer, t); src = t; }); const e0 = expo[ei], e1 = expo[ei ^= 1]; pExp.u.tPrev.value = e0.texture; pExp.u.uReset.value = first && fresh < 60 || reset > 1 ? 1 : 0; pExp.u.uP.value.set(tune.grey, tune.expLo, tune.expHi, Math.min(.1, Math.abs(tm.realDt)) * (U.uFlash.value.w > .03 ? .08 : 1)); pExp.run(renderer, e1); pFinal.u.tExp.value = e1.texture; for (let i = bl.length - 2; i >= 0; i--) { pUp.u.tSrc.value = bl[i + 1].texture; pUp.u.uPx.value.set(1 / bl[i + 1].width, 1 / bl[i + 1].height); pUp.u.uMix.value = .62; pUp.run(renderer, bl[i]); } });
      pFinal.u.tSrc.value = h1.texture; pFinal.u.uTime.value = fresh * .0173 % 10; pFinal.u.uSharp.value = tune.sharp; pFinal.u.uBloom.value = tune.bloom; pFinal.u.uGrain.value = tune.grain; { const w = Math.min(1.1, U.uFlash.value.w); pFinal.u.uKick.value = w * w * tune.kick - .52 * blink.dark * (1 - Math.min(1, w * 1.5)); } pass('final', () => pFinal.run(renderer, null)); if (U.uSkyVisOn.value && slotsDirty()) pass('lvis', () => lightSlots(10)); Raw.end(renderer); if (reset > 0) reset--; if (!prof) gpu.end(); busyMs = performance.now() - ((document.timeline.currentTime as number | null) ?? performance.now()); if (cpuOn && fresh > 8) watchPrograms();
    },
    stats: () => ({ gpu: gpu.ok ? JSON.stringify(Object.fromEntries(Object.keys(gpu.ms).map(k => [k, +gpu.med(k).toFixed(2)]))) : 'none', scale: Q.scale, fxScale: Q.fxScale, level: auto.lv, lite: Q.lite ?? 0, decals: decalNow, cpu: cpuOn ? JSON.stringify(Object.fromEntries(Object.entries(cpu).map(([k, v]) => [k, +v.toFixed(2)]))) : '', texMB: +(vramTex / 1e6).toFixed(0) }),
  };
  Object.assign(self, { gpu, buf: { main, refl, fx, comp, lvis, top, low } }); // 测试台用
  (self as unknown as { probe: unknown }).probe = (x: number, z: number) => { const o: number[][] = [], b = new Uint8Array(4); for (let i = 0; i < 8; i++) { renderer.readRenderTargetPixels(vis, Math.floor(x + 128), Math.floor(z + 128) + i * 256, 1, 1, b); o.push([...b]); } return o; };
  let vramTex = 0; return self;
}
