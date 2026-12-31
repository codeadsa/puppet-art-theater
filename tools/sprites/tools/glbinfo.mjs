import { readFileSync } from "node:fs";
const b = readFileSync(process.argv[2]);
const len = b.readUInt32LE(12); const json = JSON.parse(b.slice(20, 20 + len).toString("utf8"));
const g = json;
console.log("asset:", JSON.stringify(g.asset));
console.log("scenes/nodes/meshes/materials/textures/images/animations/skins:", [g.scenes, g.nodes, g.meshes, g.materials, g.textures, g.images, g.animations, g.skins].map(x => x?.length ?? 0).join(" / "));
console.log("nodes:", (g.nodes ?? []).map((n, i) => `${i}:${n.name ?? "?"}${n.mesh !== undefined ? "[mesh " + n.mesh + "]" : ""}${n.skin !== undefined ? "[skin]" : ""}${n.children ? "(" + n.children.join(",") + ")" : ""}`).join("  "));
for ( const [i, m] of (g.meshes ?? []).entries() ) console.log("mesh", i, m.name, "prims:", m.primitives.length, "verts:", m.primitives.map(p => g.accessors[p.attributes.POSITION].count).join("+"), "material:", m.primitives.map(p => p.material).join(","), "morph targets:", m.primitives[0].targets?.length ?? 0);
for ( const [i, m] of (g.materials ?? []).entries() ) console.log("material", i, m.name, JSON.stringify({ base: m.pbrMetallicRoughness?.baseColorTexture?.index, alpha: m.alphaMode, doubleSided: m.doubleSided }));
for ( const [i, im] of (g.images ?? []).entries() ) console.log("image", i, im.name ?? "", im.mimeType, "bufferView" in im ? "embedded" : im.uri);
for ( const [i, a] of (g.animations ?? []).entries() ) { const times = a.samplers.map(s => g.accessors[s.input]); console.log("animation", i, a.name, "channels:", a.channels.length, "paths:", [...new Set(a.channels.map(c => c.target.path))].join(","), "targets:", [...new Set(a.channels.map(c => g.nodes[c.target.node]?.name))].slice(0, 12).join(","), "duration:", Math.max(...times.map(t => t.max?.[0] ?? 0)).toFixed(2), "s"); }
console.log("skins:", (g.skins ?? []).map(s => s.joints.length + " joints").join(", "));
