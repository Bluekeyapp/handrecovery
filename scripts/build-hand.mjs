// Turns assets/hand-left.glb (MIT, @webxr-input-profiles/assets) into public/models/hand.bin:
// adds a forearm, smooths the mesh (Loop subdivision) and stores the joints in a simple layout.
// Axes afterwards: fingers +Y, thumb +X, back of the hand +Z, origin at the wrist, unit = 10 cm.
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import fs from "node:fs";
globalThis.self = globalThis;
const buf = fs.readFileSync("assets/hand-left.glb");
const gltf = await new Promise((ok, no) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), "", ok, no));
let mesh;
gltf.scene.updateMatrixWorld(true);
gltf.scene.traverse((o) => o.isSkinnedMesh && (mesh = o));
const bones = mesh.skeleton.bones;
const W = bones.find((b) => b.name === "wrist").getWorldPosition(new T.Vector3());
const C = new T.Matrix4().set(0, 0, -10, 10 * W.z, 0, -10, 0, 10 * W.y, -10, 0, 0, 10 * W.x, 0, 0, 0, 1);
const Rq = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1));

// --- joints: forearm, wrist, then 5 chains
const CH = { thumb: ["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"], F: ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"] };
const joints = [
  { name: "forearm", parent: -1, pos: [0, 0, 0], quat: [0, 0, 0, 1] },
  { name: "wrist", parent: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] },
];
const at = {};
for (const f of ["thumb", "index-finger", "middle-finger", "ring-finger", "pinky-finger"]) {
  let parent = 1;
  for (const seg of CH[f] ?? CH.F) {
    const b = bones.find((x) => x.name === `${f}-${seg}`);
    const p = b.getWorldPosition(new T.Vector3()).applyMatrix4(C);
    const q = Rq.clone().multiply(b.getWorldQuaternion(new T.Quaternion()));
    at[b.name] = joints.length;
    joints.push({ name: b.name, parent, pos: p.toArray(), quat: q.toArray() });
    parent = joints.length - 1;
  }
}
at.wrist = 1;
const NJ = joints.length;

// --- weld vertices
const g = mesh.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
let V = [], WT = [], map = [], seen = new Map();
const v = new T.Vector3();
for (let i = 0; i < P.count; i++) {
  v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(C);
  const k = v.toArray().map((x) => x.toFixed(4)).join();
  if (!seen.has(k)) {
    seen.set(k, V.length);
    V.push(v.toArray());
    const w = new Float32Array(NJ);
    for (let j = 0; j < 4; j++) w[at[bones[SI.getComponent(i, j)].name] ?? 1] += SW.getComponent(i, j);
    WT.push(w);
  }
  map[i] = seen.get(k);
}
let F = [];
for (let i = 0; i < g.index.count; i += 3) {
  const t = [0, 1, 2].map((k) => map[g.index.getX(i + k)]);
  if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) F.push(t);
}
// --- open the closed stub behind the wrist and grow a forearm from its rim
const CUT = -0.09;
F = F.filter((t) => !t.every((i) => V[i][1] < CUT));
const edges = new Set(F.flatMap((t) => [0, 1, 2].map((k) => t[k] + "_" + t[(k + 1) % 3])));
const next = new Map();
for (const e of edges) { const [a, b] = e.split("_").map(Number); if (!edges.has(b + "_" + a)) next.set(b, a); }
const loops = []; const left = new Set(next.keys());
while (left.size) { const l = []; let a = left.values().next().value; while (left.has(a)) { left.delete(a); l.push(a); a = next.get(a); } loops.push(l); }
loops.sort((a, b) => b.length - a.length);
console.log("rims", loops.map((l) => l.length));
const rim = loops[0];
const cx = rim.reduce((s, i) => s + V[i][0], 0) / rim.length, cz = rim.reduce((s, i) => s + V[i][2], 0) / rim.length;
const RINGS = 9, END = -2.6;
let prev = rim;
for (let r = 1; r <= RINGS; r++) {
  const u = r / RINGS, e = 1 - Math.pow(1 - Math.min(1, u * 2.2), 2);
  const ring = rim.map((i) => {
    const [x, y, z] = V[i];
    const a = Math.atan2((z - cz) / 0.75, x - cx);
    const grow = 1 + 0.42 * u * u;
    const tx = cx + Math.cos(a) * 0.265 * grow, tz = cz + Math.sin(a) * 0.2 * grow;
    V.push([x + (tx - x) * e, y + (END - y) * u, z + (tz - z) * e]);
    const w = new Float32Array(NJ); w[0] = 1; WT.push(w);
    return V.length - 1;
  });
  for (let k = 0; k < rim.length; k++) { const a = prev[k], b = prev[(k + 1) % rim.length], c = ring[(k + 1) % rim.length], d = ring[k]; F.push([a, b, c], [a, c, d]); }
  prev = ring;
}
// The skin around the wrist is shared between hand and forearm so it folds softly.
V.forEach((p, i) => {
  const s = T.MathUtils.smoothstep(-p[1], -0.12, 0.2);
  const w = WT[i]; for (let j = 1; j < NJ; j++) w[j] *= 1 - s; w[0] = w[0] * (1 - s) + s;
});
// --- Loop subdivision, twice
for (let pass = 0; pass < 2; pass++) {
  const E = new Map(), nb = V.map(() => new Set());
  F.forEach((t) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], o = t[(k + 2) % 3], key = a < b ? a + "_" + b : b + "_" + a; if (!E.has(key)) E.set(key, { a, b, o: [] }); E.get(key).o.push(o); nb[a].add(b); nb[b].add(a); } });
  const border = new Map();
  for (const { a, b, o } of E.values()) if (o.length === 1) { (border.get(a) ?? border.set(a, []).get(a)).push(b); (border.get(b) ?? border.set(b, []).get(b)).push(a); }
  const mix = (items) => { const p = [0, 0, 0], w = new Float32Array(NJ); for (const [i, c] of items) { for (let k = 0; k < 3; k++) p[k] += V[i][k] * c; for (let j = 0; j < NJ; j++) w[j] += WT[i][j] * c; } return [p, w]; };
  const NV = [], NW = [];
  V.forEach((_, i) => { let r; const bo = border.get(i); if (bo) r = mix([[i, 0.75], [bo[0], 0.125], [bo[1], 0.125]]); else { const n = nb[i].size; if (!n) r = mix([[i, 1]]); else { const be = n === 3 ? 3 / 16 : 3 / (8 * n); r = mix([[i, 1 - n * be], ...[...nb[i]].map((x) => [x, be])]); } } NV.push(r[0]); NW.push(r[1]); });
  const id = new Map();
  for (const [key, { a, b, o }] of E) { const r = o.length === 2 ? mix([[a, 0.375], [b, 0.375], [o[0], 0.125], [o[1], 0.125]]) : mix([[a, 0.5], [b, 0.5]]); id.set(key, NV.length); NV.push(r[0]); NW.push(r[1]); }
  const m = (a, b) => id.get(a < b ? a + "_" + b : b + "_" + a);
  F = F.flatMap(([a, b, c]) => { const x = m(a, b), y = m(b, c), z = m(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
  V = NV; WT = NW;
}
// drop unused vertices
const used = new Map(); F = F.map((t) => t.map((i) => { if (!used.has(i)) used.set(i, used.size); return used.get(i); }));
const order = [...used.keys()], n = order.length;
const pos = new Int16Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), idx = new Uint16Array(F.flat());
order.forEach((o, i) => {
  V[o].forEach((x, k) => (pos[i * 3 + k] = Math.round(x * 10000)));
  const top = [...WT[o]].map((w, j) => [w, j]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = top.reduce((a, t) => a + t[0], 0);
  let rest = 255; top.forEach(([w, j], k) => { const q = k ? Math.round((w / s) * 255) : 0; si[i * 4 + k] = j; sw[i * 4 + k] = q; if (k) rest -= q; }); sw[i * 4] = rest;
});
const head = Buffer.from(JSON.stringify({ n, tris: F.length, joints: joints.map((j) => ({ ...j, pos: j.pos.map((x) => +x.toFixed(4)), quat: j.quat.map((x) => +x.toFixed(5)) })) }));
const pad = Buffer.alloc((4 - ((4 + head.length) % 4)) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
fs.writeFileSync("public/models/hand.bin", Buffer.concat([len, head, pad, Buffer.from(si.buffer), Buffer.from(sw.buffer), Buffer.from(pos.buffer), Buffer.from(idx.buffer)]));
console.log({ vertices: n, triangles: F.length, bytes: fs.statSync("public/models/hand.bin").size });
