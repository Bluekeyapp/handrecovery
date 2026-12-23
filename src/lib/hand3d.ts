// Realistic hand: one shared WebGL scene that draws any pose into ordinary 2D canvases.
// The skeleton bends at the real joints; angles are in degrees of flexion from a straight finger.
import * as T from "three";
import { withBase } from "./basePath";

export interface FingerPose { mcp: number; pip: number; dip: number; /** sideways, + = toward the thumb */ ab?: number }
/** thumb: opp = across the palm, ab = away from the palm, mcp/ip = bending of its two last joints */
export interface ThumbPose { opp: number; ab: number; mcp: number; ip: number; twist?: number }
export interface HandPose {
  /** index, middle, ring, little */
  f: [FingerPose, FingerPose, FingerPose, FingerPose];
  t: ThumbPose;
  /** + = palm side (flexion) */
  wrist?: number;
  /** + = toward the thumb */
  dev?: number;
  /** forearm rotation in degrees */
  roll?: number;
}
export interface View { /** camera turn around the arm, degrees */ az: number; el: number; /** roll of the picture */ tilt?: number; zoom?: number; at?: [number, number, number]; /** turn chosen by dragging */ yaw?: number; /** where the forearm fades out, along the arm */ fade?: [number, number] }
export type PropKind = "cup" | "ball" | "putty" | "dumbbell" | "band" | "cotton" | "towel";
export interface Shot { pose: HandPose; view: View; right?: boolean; prop?: PropKind; /** progress of the object: squeeze, slide… 0..1 */ x?: number; table?: "palm" | "back" }

const D = Math.PI / 180;
const FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"];
interface Joint { name: string; parent: number; pos: number[]; quat: number[] }

export class HandStage {
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(24, 1, 0.1, 60);
  private root = new T.Group();
  private arm = new T.Group();
  private bones: Record<string, T.Bone> = {};
  private rest: Record<string, T.Quaternion> = {};
  private restFlex: Record<string, number> = {};
  private props: Partial<Record<PropKind, T.Object3D>> = {};
  private table!: T.Mesh;
  private band!: T.Mesh;
  private size = { w: 0, h: 0 };

  constructor(data: ArrayBuffer) {
    const len = new DataView(data).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, len))) as { n: number; tris: number; joints: Joint[] };
    const { n, tris, joints } = head;
    let o = 4 + len;
    const si = new Uint8Array(data, o, n * 4); o += n * 4;
    const sw = new Uint8Array(data, o, n * 4); o += n * 4;
    const raw = new Int16Array(data.slice(o, o + n * 6)); o += n * 6;
    const idx = new Uint16Array(data.slice(o, o + tris * 6));
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = raw[i] / 10000;

    const list = joints.map((j) => { const b = new T.Bone(); b.name = j.name; return b; });
    joints.forEach((j, i) => {
      const q = new T.Quaternion(...(j.quat as [number, number, number, number]));
      const p = new T.Vector3(...(j.pos as [number, number, number]));
      if (j.parent < 0) { list[i].position.copy(p); list[i].quaternion.copy(q); }
      else {
        const pj = joints[j.parent];
        const pq = new T.Quaternion(...(pj.quat as [number, number, number, number])).invert();
        list[i].position.copy(p.sub(new T.Vector3(...(pj.pos as [number, number, number]))).applyQuaternion(pq));
        list[i].quaternion.copy(pq.clone().multiply(q));
        list[j.parent].add(list[i]);
        // How much this joint is already bent in the model's own resting pose.
        const d = new T.Vector3(0, 0, -1).applyQuaternion(list[i].quaternion);
        this.restFlex[j.name] = Math.atan2(-d.y, -d.z) / D;
      }
      this.bones[j.name] = list[i];
      this.rest[j.name] = list[i].quaternion.clone();
    });

    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    geo.setAttribute("skinIndex", new T.BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new T.BufferAttribute(sw, 4, true));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const mesh = new T.SkinnedMesh(geo, this.skin(joints));
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.add(list[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(list));
    this.arm.add(mesh);
    this.root.add(this.arm);
    this.scene.add(this.root);

    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.lights();
    this.makeProps();
  }

  /** Lights travel with the camera, so the hand is lit the same way from every angle. */
  private lights() {
    this.scene.add(this.camera);
    const target = new T.Object3D();
    target.position.set(0, 0, -6.4);
    const key = new T.DirectionalLight(0xfff0e0, 2.35);
    key.position.set(-3.2, 4.2, -2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 4;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.015;
    Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.5, far: 14 });
    const rim = new T.DirectionalLight(0xffc7b4, 1.3);
    rim.position.set(4, 2, -10);
    const fill = new T.DirectionalLight(0xe8ecff, 0.35);
    fill.position.set(3, -1, 0);
    key.target = rim.target = fill.target = target;
    this.camera.add(target, key, rim, fill, new T.HemisphereLight(0xfff2ea, 0x8a4030, 0.7));
  }

  private makeProps() {
    const wrist = this.bones.wrist;
    const std = (color: number, roughness = 0.6, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide });
    const mesh = (g: T.BufferGeometry, m: T.Material, parent: T.Object3D) => { const x = new T.Mesh(g, m); x.castShadow = x.receiveShadow = true; parent.add(x); return x; };
    const group = (k: PropKind) => { const g = new T.Group(); g.visible = false; wrist.add(g); this.props[k] = g; return g; };
    const lumpy = (r: number, amp: number, freq: number) => {
      const g = new T.IcosahedronGeometry(r, 24), p = g.attributes.position, v = new T.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * freq) * Math.sin(v.y * freq * 1.1 + 1) * Math.sin(v.z * freq * 0.9 + 2); v.multiplyScalar(1 + amp * n); p.setXYZ(i, v.x, v.y, v.z); }
      g.computeVertexNormals();
      return g;
    };
    const cup = group("cup"), glaze = std(0xc41e3a, 0.35);
    mesh(new T.CylinderGeometry(0.29, 0.25, 1.05, 64, 1, true), glaze, cup).rotation.z = -Math.PI / 2;
    const base = mesh(new T.CircleGeometry(0.25, 48), glaze, cup); base.rotation.y = Math.PI / 2; base.position.x = -0.525;
    mesh(new T.TorusGeometry(0.29, 0.016, 12, 64), glaze, cup).position.x = 0.525;
    (cup.children[2] as T.Mesh).rotation.y = Math.PI / 2;
    mesh(new T.IcosahedronGeometry(0.31, 12), std(0xc41e3a, 0.75), group("ball"));
    mesh(lumpy(0.3, 0.05, 6), std(0x4f9d8c, 0.5), group("putty"));
    const db = group("dumbbell"), steel = std(0x8d9196, 0.35, 0.7), iron = std(0x2b2527, 0.55);
    mesh(new T.CylinderGeometry(0.115, 0.115, 1.7, 32), steel, db).rotation.z = Math.PI / 2;
    for (const x of [-0.82, 0.82]) for (const [dx, rad] of [[0, 0.29], [0.15, 0.24]]) { const d = mesh(new T.CylinderGeometry(rad, rad, 0.14, 6), iron, db); d.rotation.z = Math.PI / 2; d.position.x = x + Math.sign(x) * dx; }
    mesh(lumpy(0.27, 0.12, 13), std(0xffffff, 1), group("cotton"));
    const t = mesh(lumpy(0.3, 0.07, 30), std(0xc41e3a, 1), group("towel")); t.scale.set(1.5, 0.85, 0.6);
    this.table = mesh(new T.BoxGeometry(2.2, 2.6, 0.1), std(0xcdb8a8, 0.85), this.scene);
    this.band = mesh(new T.BufferGeometry(), std(0xc41e3a, 0.6), this.scene);
  }

  private placeProps(shot: Shot) {
    const x = shot.x ?? 0;
    for (const [k, o] of Object.entries(this.props)) o.visible = k === shot.prop;
    const o = shot.prop ? this.props[shot.prop] : undefined;
    if (o && shot.prop) {
      o.scale.setScalar(1);
      if (shot.prop === "cup") o.position.set(0.1, 0.9, -0.42);
      if (shot.prop === "ball") { o.position.set(-0.02, 0.92, -0.42); o.scale.set(1.05, 1 - 0.12 * x, 1 - 0.12 * x); }
      if (shot.prop === "putty") { o.position.set(-0.02, 0.92, -0.4); o.scale.set(1.15 + 0.35 * x, 1.05 - 0.25 * x, 1 - 0.25 * x); }
      if (shot.prop === "dumbbell") o.position.set(0, 0.92, -0.27);
      if (shot.prop === "cotton" || shot.prop === "towel") { o.position.set(0.02 + 0.1 * Math.sin(x * Math.PI * 2), -0.55 + 1.25 * x, 0.33 + 0.02 * x); o.rotation.set(-x * 2, 0, x); if (shot.prop === "towel") o.rotation.set(0, 0, 0.25 * Math.sin(x * 6)); }
    }
    this.table.visible = !!shot.table;
    this.table.position.set(0, -1.62, shot.table === "back" ? 0.33 : -0.33);
    this.band.visible = shot.prop === "band";
    if (this.band.visible) {
      const at = FINGERS.map((f) => this.bones[`${f}-phalanx-intermediate`].localToWorld(new T.Vector3(0, 0, -0.06)));
      const first = at[0].clone().add(new T.Vector3(0.105, 0, 0)), last = at[3].clone().add(new T.Vector3(-0.09, 0, 0));
      // Stretched straight across, as elastic does, whatever the length of each finger.
      const line = at.map((p, i) => new T.Vector3(p.x, T.MathUtils.lerp(at[0].y, at[3].y, i / 3) + (i % 3 ? 0.03 : 0), p.z));
      const front = line.map((p) => p.clone().setZ(p.z + 0.1)), back = line.map((p) => p.clone().setZ(p.z - 0.11)).reverse();
      this.band.geometry.dispose();
      this.band.geometry = new T.TubeGeometry(new T.CatmullRomCurve3([first, ...front, last, ...back], true, "centripetal"), 120, 0.03, 10, true);
    }
  }

  /** Skin with fingernails, palm lines, knuckle folds and warmer fingertips, all computed from the resting shape. */
  private skin(joints: Joint[]) {
    const mat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.56, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new T.Color(0xff9a80) });
    const tips = joints.filter((j) => j.name.endsWith("-tip"));
    const m = tips.map((j) => new T.Matrix4().compose(new T.Vector3(...(j.pos as [number, number, number])), new T.Quaternion(...(j.quat as [number, number, number, number])), new T.Vector3(1, 1, 1)).invert());
    const folds = joints.filter((j) => /intermediate|phalanx-distal|thumb-phalanx-proximal/.test(j.name)).map((j) => new T.Matrix4().compose(new T.Vector3(...(j.pos as [number, number, number])), new T.Quaternion(...(j.quat as [number, number, number, number])), new T.Vector3(1, 1, 1)).invert());
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTip = { value: m };
      s.uniforms.uFold = { value: folds };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vRest;
uniform mat4 uTip[${tips.length}];
uniform mat4 uFold[${folds.length}];
float gNail = 0.0;
float hash3(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float seg(vec2 p, vec2 a, vec2 b, vec2 c){ float d = 9.0; vec2 q = a; for(int i=1;i<=10;i++){ float t = float(i)/10.0; vec2 r = mix(mix(a,b,t),mix(b,c,t),t); vec2 e = r-q, w = p-q; d = min(d, length(w - e*clamp(dot(w,e)/dot(e,e),0.0,1.0))); q = r; } return d; }`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
vec3 base = vec3(0.76, 0.47, 0.34);
float palmSide = smoothstep(0.02, -0.10, vRest.z) * smoothstep(-0.3, 0.1, vRest.y);
base = mix(base, vec3(0.82, 0.51, 0.40), palmSide);
base *= 0.95 + 0.10 * noise3(vRest * 9.0) ;
for (int i = 0; i < ${tips.length}; i++) {
  vec3 q = (uTip[i] * vec4(vRest, 1.0)).xyz;
  float k = i == 0 ? 1.22 : (i == 4 ? 0.84 : 1.0);
  base = mix(base, vec3(0.88, 0.47, 0.38), 0.45 * smoothstep(0.17, 0.02, length(q)));
  vec2 u = vec2(q.x / (0.056 * k), (q.z - 0.004) / (0.072 * k));
  float sd = pow(pow(abs(u.x), 3.0) + pow(abs(u.y), 3.0), 1.0 / 3.0);
  if (q.y > 0.0 && length(q) < 0.2) {
    float in1 = smoothstep(1.03, 0.97, sd);
    float ring = smoothstep(1.16, 1.02, sd) * (1.0 - in1);
    base *= 1.0 - 0.32 * ring;
    vec3 nail = mix(vec3(0.93, 0.66, 0.58), vec3(0.96, 0.88, 0.82), smoothstep(-0.66, -0.80, u.y));
    nail = mix(nail, vec3(0.95, 0.79, 0.73), smoothstep(0.62, 0.82, u.y));
    base = mix(base, nail, in1);
    gNail = max(gNail, in1);
  }
}
for (int i = 0; i < ${folds.length}; i++) {
  vec3 q = (uFold[i] * vec4(vRest, 1.0)).xyz;
  if (length(q) < 0.16) {
    float back = smoothstep(0.02, 0.07, q.y), front = smoothstep(-0.02, -0.06, q.y);
    float wob = 0.012 * sin(q.x * 40.0 + float(i));
    float l1 = smoothstep(0.007, 0.0, abs(q.z + wob)) + 0.7 * smoothstep(0.006, 0.0, abs(q.z - 0.028 + wob)) + 0.7 * smoothstep(0.006, 0.0, abs(q.z + 0.028 - wob));
    float l2 = smoothstep(0.008, 0.0, abs(q.z + 0.3 * wob));
    base = mix(base, vec3(0.80, 0.43, 0.34), back * 0.22 * smoothstep(0.1, 0.0, abs(q.z)));
    base *= 1.0 - 0.16 * back * l1 - 0.26 * front * l2;
  }
}
if (vRest.z < 0.0 && vRest.y > 0.0) {
  vec2 h = vRest.xy;
  float d1 = seg(h, vec2(0.33, 0.70), vec2(0.02, 0.60), vec2(-0.02, 0.08));
  float d2 = seg(h, vec2(0.33, 0.72), vec2(0.0, 0.66), vec2(-0.34, 0.40));
  float d3 = seg(h, vec2(-0.40, 0.68), vec2(-0.02, 0.68), vec2(0.12, 0.90));
  float l = smoothstep(0.012, 0.0, d1) + smoothstep(0.011, 0.0, d2) + smoothstep(0.011, 0.0, d3);
  base *= 1.0 - 0.24 * min(l, 1.0) * smoothstep(-0.02, -0.08, vRest.z);
}
diffuseColor.rgb = base;`,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + 0.08 * (noise3(vRest * 60.0) - 0.5), 0.24, gNail);");
    };
    return mat;
  }

  private bend(name: string, flex: number, side = 0, twist = 0) {
    const b = this.bones[name];
    b.quaternion.copy(this.rest[name]).multiply(new T.Quaternion().setFromEuler(new T.Euler(-(flex - this.restFlex[name]) * D, side * D, twist * D, "YXZ")));
  }

  setPose(p: HandPose, right = false) {
    FINGERS.forEach((f, i) => {
      const q = p.f[i];
      this.bend(`${f}-phalanx-proximal`, q.mcp, -(q.ab ?? 0));
      this.bend(`${f}-phalanx-intermediate`, q.pip);
      this.bend(`${f}-phalanx-distal`, q.dip);
      // The little-finger side of the palm folds a little when gripping, as in a real hand.
      const cup = i >= 2 ? (i - 1) * 4 * Math.min(1, Math.max(0, q.mcp) / 80) : 0;
      this.bend(`${f}-metacarpal`, this.restFlex[`${f}-metacarpal`] + cup);
    });
    const m = this.bones["thumb-metacarpal"];
    m.quaternion.setFromEuler(new T.Euler(-p.t.ab * D, 0, 0)).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), p.t.opp * D)).multiply(this.rest["thumb-metacarpal"]).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (p.t.twist ?? 0) * D));
    this.bend("thumb-phalanx-proximal", p.t.mcp);
    this.bend("thumb-phalanx-distal", p.t.ip);
    this.bones.wrist.quaternion.setFromEuler(new T.Euler(-(p.wrist ?? 0) * D, 0, -(p.dev ?? 0) * D));
    this.arm.rotation.set(0, (p.roll ?? 0) * D, 0);
    this.root.scale.x = right ? -1 : 1;
    this.root.updateMatrixWorld(true);
  }

  /** World position of a fingertip pad; 0 = thumb. */
  pad(i: number) {
    const b = this.bones[["thumb", ...FINGERS][i] + "-tip"];
    return b.localToWorld(new T.Vector3(0, i ? -0.055 : -0.07, 0.0));
  }

  draw(canvas: HTMLCanvasElement, shot: Shot) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    // One drawing buffer for every canvas on the page: it only ever grows.
    if (w > this.size.w || h > this.size.h) {
      this.size = { w: Math.max(w, this.size.w), h: Math.max(h, this.size.h) };
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(this.size.w, this.size.h, false);
    }
    this.renderer.setViewport(0, 0, w, h);
    this.setPose(shot.pose, shot.right);
    this.placeProps(shot);
    const v = shot.view, at = new T.Vector3(...(v.at ?? [0, 0.6, 0])), cam = this.camera;
    cam.aspect = w / h;
    cam.up.set(0, 1, 0);
    cam.position.set(Math.sin(v.az * D) * Math.cos(v.el * D), Math.sin(v.el * D), Math.cos(v.az * D) * Math.cos(v.el * D)).multiplyScalar(6.4).add(at);
    cam.lookAt(at);
    cam.rotateZ((v.tilt ?? 0) * D);
    if (v.yaw) {
      const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), v.yaw * D);
      cam.position.sub(at).applyQuaternion(turn).add(at);
      cam.quaternion.premultiply(turn);
    }
    cam.zoom = v.zoom ?? 1;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    this.renderer.render(this.scene, cam);
    const c = canvas.getContext("2d")!;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, w, h);
    c.drawImage(this.renderer.domElement, 0, this.size.h - h, w, h, 0, 0, w, h);
    // Let the forearm melt into the page instead of ending in a cut.
    const [f0, f1] = v.fade ?? [-0.2, -0.75];
    const px = (y: number) => { const p = new T.Vector3(0, y, 0).project(cam); return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]; };
    const a = px(f0), b = px(f1);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 4) {
      const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, "#000");
      g.addColorStop(1, "transparent");
      c.globalCompositeOperation = "destination-in";
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = "source-over";
    }
  }
}

let stage: Promise<HandStage> | null = null;
export function loadHand(): Promise<HandStage> {
  stage ??= fetch(withBase("/models/hand.bin")).then((r) => { if (!r.ok) throw new Error("hand model"); return r.arrayBuffer(); }).then((b) => new HandStage(b));
  stage.catch(() => (stage = null));
  return stage;
}
