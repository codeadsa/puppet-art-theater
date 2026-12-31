import { readFileSync } from "node:fs";
const b = readFileSync(process.argv[2]);
const jl = b.readUInt32LE(12); const g = JSON.parse(b.slice(20, 20 + jl).toString());
const binStart = 20 + jl + 8;
const prim = g.meshes[0].primitives[0];
const acc = i => { const a = g.accessors[i], bv = g.bufferViews[a.bufferView]; const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const T = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array }[a.componentType];
  const stride = bv.byteStride || comps * T.BYTES_PER_ELEMENT; const out = [];
  for ( let k = 0; k < a.count; k++ ) { const off = binStart + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0) + (k * stride); out.push(Array.from({ length: comps }, (_, c) => { const o = off + (c * T.BYTES_PER_ELEMENT); return T === Float32Array ? b.readFloatLE(o) : T === Uint16Array ? b.readUInt16LE(o) : T === Uint32Array ? b.readUInt32LE(o) : b[o]; })); }
  return out; };
console.log("attributes:", Object.keys(prim.attributes).join(","));
const uv = acc(prim.attributes.TEXCOORD_0), J = acc(prim.attributes.JOINTS_0), W = acc(prim.attributes.WEIGHTS_0);
const joints = g.skins[0].joints.map(n => g.nodes[n].name);
const groups = { hind: /bk_wings/, fore: /fnt_wings|frnt_wings/, body: /spine|chest|abdomen|pelvis/ };
for ( const [name, re] of Object.entries(groups) ) {
  const us = [], vs = [];
  uv.forEach((t, k) => { const best = J[k][W[k].indexOf(Math.max(...W[k]))]; if ( re.test(joints[best]) ) { us.push(t[0]); vs.push(t[1]); } });
  const r = a => [Math.min(...a).toFixed(3), Math.max(...a).toFixed(3)];
  console.log(name.padEnd(5), "verts:", us.length, "u:", r(us).join("–"), "v:", r(vs).join("–"));
}
