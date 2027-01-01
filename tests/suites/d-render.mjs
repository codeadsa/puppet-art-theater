// What is drawn on the stage: geometry, floor bar, labels, mirror, edge, spotlight, transitions, Stopped vs Showing (§3, §4, §6, §9a).
import { test, suite } from "../lib/harness.mjs";
import { BASE } from "../lib/drv.mjs";
suite("d-render");

const TALL = "pat-test-art/tall.png", WIDE = "pat-test-art/wide.png", BOXED = "pat-test-art/boxed.png";
/** Add the puppets { img, label, spot } at fixed spots with eyes open, show the stage, and wait for them to arrive. */
async function stageUp(t, list, { show = true } = {}) {
  await t.set("activateOnFirst", false);
  await t.set("faceFeatures", false);          // geometry tests: the whole picture, whatever face results an earlier run remembered
  const ids = await t.g(`const out = [];
    for ( const it of ${JSON.stringify(list)} ) { const id = await S.addPuppet({ img: it.img, label: it.label });
      if ( it.spot !== undefined ) await S.movePuppet(id, it.spot, 0); await S.toggleEye(id); out.push(id); }
    ${show ? "await S.showStage();" : ""} return out`);
  if ( show ) await t.sleep(2400);
  return ids;
}
const byId = (snap, id) => snap.puppets.find(p => p.id === id);
const usable = t => t.g(`const sb = ui.sidebar; if ( !sb?.expanded || !sb.element ) return window.innerWidth; const l = sb.element.getBoundingClientRect().left; return l > 0 && l < window.innerWidth ? l : window.innerWidth`);

test(["PAT-30b", "PAT-23", "PAT-30"], "each spot has a fixed place; height 40%; feet on the floor bar; never wider than a sixth", async t => {
  const ids = await stageUp(t, [0, 1, 2, 3, 4, 5].map(i => ({ img: TALL, label: `T${i}`, spot: i })));
  const s = await t.snap();
  const W = await usable(t), share = W / 6;
  const innerH = await t.g(`return window.innerHeight`), raise = await t.g(`return game.settings.get(MOD, "stageRaise")`), bar = 64;   // PAT-30: a fixed 64 px floor bar
  t.check("stage is live and all six are drawn", s.mode === "live" && s.puppets.filter(p => p.visible).length === 6, `${s.puppets.length} views`);
  for ( let i = 0; i < 6; i++ ) {
    const p = byId(s, ids[i]);
    t.check(`spot ${i + 1}: centred in its sixth (x≈${Math.round(share * (i + 0.5))})`, Math.abs((p.rect.x + p.rect.w / 2) - (share * (i + 0.5))) < 3, `x=${p.rect.x + p.rect.w / 2}`);
  }
  const p0 = byId(s, ids[0]);
  t.check("PAT-23: height is 40% of the screen", Math.abs(p0.rect.h - innerH * 0.4) < 3, `${p0.rect.h} vs ${innerH * 0.4}`);
  t.check("keeps its aspect ratio (1:3)", Math.abs(p0.rect.w / p0.rect.h - 1 / 3) < 0.01, String(p0.rect.w / p0.rect.h));
  t.check("PAT-30: feet rest on the top edge of the floor bar", Math.abs((p0.rect.y + p0.rect.h) - (innerH - raise - bar)) < 3, `${p0.rect.y + p0.rect.h} vs ${innerH - raise - bar}`);
  t.check("PAT-30: floor bar is 64 px (default) and drawn while live", s.floor.alpha === 1 && Math.abs(s.floor.h - (bar + raise)) < 1, JSON.stringify(s.floor));
});

test(["PAT-30b", "PAT-23"], "a wide picture is drawn smaller to fit its sixth; narrow ones aren't", async t => {
  await t.set("faceFeatures", false);                     // no half-body zoom: the whole picture, so its shape is its own
  const [w] = await stageUp(t, [{ img: WIDE, label: "W", spot: 1 }]);
  const s = await t.snap();
  const p = byId(s, w), share = (await usable(t)) / 6;
  t.check("never wider than its share", p.rect.w <= share * 0.96 + 1, `${p.rect.w} vs ${share * 0.96}`);
  t.check("…and so shorter than 40% (aspect kept 3:1)", p.rect.h < 360 && Math.abs(p.rect.w / p.rect.h - 3) < 0.05, `${p.rect.w}×${p.rect.h}`);
});

test(["PAT-30b"], "nobody moves or rescales when another puppet enters or leaves; empty spots leave gaps", async t => {
  const [a, b] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }, { img: TALL, label: "B", spot: 5 }]);
  const before = byId(await t.snap(), a).rect;
  const [c] = await t.g(`const id = await S.addPuppet({ img: "${TALL}", label: "C" }); await S.movePuppet(id, 2, 0); await S.toggleEye(id); return [id]`);
  await t.sleep(2200);
  const mid = await t.snap();
  t.check("A didn't move or change size when C entered", JSON.stringify(byId(mid, a).rect) === JSON.stringify(before), JSON.stringify([before, byId(mid, a).rect]));
  t.check("C stands in spot 3 with gaps either side (spots 2, 4, 5 empty)", Math.abs(byId(mid, c).rect.x + byId(mid, c).rect.w / 2 - ((await usable(t)) / 6) * 2.5) < 3);
  await t.g(`await S.toggleEye(${JSON.stringify(c)}); return true`);
  await t.sleep(2200);
  t.check("B didn't move when C left", JSON.stringify(byId(await t.snap(), b).rect) === JSON.stringify(byId(mid, b).rect));
});

test(["PAT-30b"], "positions are worked out left of an open sidebar", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "A", spot: 5 }]);
  const wide = byId(await t.snap(), a);
  const ok = await t.g(`try { await ui.sidebar.expand(); return true } catch(e) { return String(e) }`);
  if ( ok !== true ) return t.unsure(`couldn't open the sidebar from a script: ${ok}`);
  await t.sleep(1800);
  const W = await usable(t);
  for ( let i = 0; i < 12; i++ ) { const p = byId(await t.snap(), a); if ( p && Math.abs(p.rect.x + p.rect.w / 2 - (W / 6) * 5.5) < 6 ) break; await t.sleep(500); }   // the glide takes a moment at 5 fps
  const open = byId(await t.snap(), a);
  t.check("the sidebar is open and narrows the area", W < 1600, String(W));
  t.check("spot 6's puppet moved to the middle of the sixth left of the sidebar", Math.abs(open.rect.x + open.rect.w / 2 - (W / 6) * 5.5) < 6, `${open.rect.x + open.rect.w / 2} vs ${(W / 6) * 5.5}`);
  t.check("…and it moved left from where it stood", open.rect.x < wide.rect.x);
  await t.g(`await ui.sidebar.collapse(); return true`);
});

test(["PAT-30", "PAT-30c"], "the floor bar is a fixed 64 px (no setting); each screen raises or lowers the stage", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }]);
  const innerH = await t.g(`return window.innerHeight`);
  t.check("there's no floor bar height setting any more", await t.g(`return !game.settings.settings.has("puppet-art-theater.floorHeight")`));
  await t.set("stageRaise", 0);
  await t.sleep(900);
  let s = await t.snap();
  t.check("raise 0 lowers the stage to the bottom edge: feet 64 px up, on the bar", Math.abs((byId(s, a).rect.y + byId(s, a).rect.h) - (innerH - 64)) < 3, `${byId(s, a).rect.y + byId(s, a).rect.h}`);
  t.check("…the bar is 64 px, reaching the bottom", Math.abs(s.floor.h - 64) < 2 && Math.abs((s.floor.y + s.floor.h) - innerH) < 2, JSON.stringify(s.floor));
  await t.set("stageRaise", 100);
  await t.sleep(900);
  s = await t.snap();
  const p = byId(s, a);
  t.check("raise 100 lifts the puppet's feet 50 px more than the default", Math.abs((p.rect.y + p.rect.h) - (innerH - 100 - 64)) < 3, `${p.rect.y + p.rect.h}`);
  t.check("the bar's dark fill reaches the bottom of the screen (no gap)", Math.abs((s.floor.y + s.floor.h) - innerH) < 2 && Math.abs(s.floor.h - 164) < 2, JSON.stringify(s.floor));
  const players = await t.psnap();
  t.check("the raise is per screen: the player's puppet isn't lifted by the GM's setting", Math.abs(byId(players, a).rect.y + byId(players, a).rect.h - (innerH - 50 - 64)) < 3, JSON.stringify(byId(players, a)?.rect));
  const range = await t.g(`const s = game.settings.settings.get("puppet-art-theater.stageRaise"); return { min: s.range.min, max: s.range.max, scope: s.scope }`);
  t.check("range is 0–300, a client setting", range.min === 0 && range.max === 300 && range.scope === "client");
});

test(["PAT-30", "PAT-21"], "the name label sits inside the floor bar, centred under the picture", async t => {
  await t.set("puppetCardPosition", "bar");   // CARD-58: the card in the floor bar (the default is on the stage)
  const [a] = await stageUp(t, [{ img: TALL, label: "Under Me", spot: 2 }]);
  const p = byId(await t.snap(), a);
  t.check("the label text is shown", p.label.visible && p.label.text === "Under Me");
  t.check("…centred in the bar (64/2 = 32 px below the feet)", Math.abs(p.label.y - 32) < 2, String(p.label.y));
});

test(["PAT-24"], "Mirror flips the picture on the stage", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "M", spot: 1 }]);
  t.check("not mirrored by default", byId(await t.snap(), a).mirrored === false);
  await t.g(`await S.setPuppet(${JSON.stringify(a)}, { mirror: true }); return true`);
  await t.sleep(700);
  t.check("mirrored on the GM's screen", byId(await t.snap(), a).mirrored === true);
  t.check("mirrored on the player's screen", byId(await t.psnap(), a).mirrored === true);
});

test(["PAT-24a"], "cut-out edge: Rim light is the default; only cut-out art gets an edge; Bokeh needs a backdrop", async t => {
  const [c, r] = await stageUp(t, [{ img: TALL, label: "Cut", spot: 0 }, { img: BOXED, label: "Box", spot: 1 }]);
  t.check("default is Rim light", await t.g(`return game.settings.get(MOD, "puppetEdge")`) === "rim");
  let s = await t.snap();
  t.check("PNG with transparency is cut-out; the rectangular picture isn't", byId(s, c).cutout === true && byId(s, r).cutout === false, JSON.stringify([byId(s, c).cutout, byId(s, r).cutout]));
  t.check("Rim light: on for the cut-out, none for rectangular art", byId(s, c).edge.rim && !byId(s, r).edge.rim);
  await t.set("puppetEdge", "glow"); await t.sleep(800); s = await t.snap();
  t.check("Dark outline: on for the cut-out, none for rectangular", byId(s, c).edge.glow && !byId(s, c).edge.rim && !byId(s, r).edge.glow);
  await t.set("puppetEdge", "none"); await t.sleep(800); s = await t.snap();
  t.check("None: no edge effect", !byId(s, c).edge.glow && !byId(s, c).edge.rim && !byId(s, c).edge.bokeh);
  await t.set("puppetEdge", "bokeh"); await t.sleep(800); s = await t.snap();
  t.check("Bokeh over the bare map: no effect (it only works over a backdrop)", !byId(s, c).edge.bokeh);
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); return true`);
  await t.sleep(2500); s = await t.snap();
  t.check("Bokeh over a backdrop: on for the cut-out only", byId(s, c).edge.bokeh && !byId(s, r).edge.bokeh);
});

test(["PAT-53", "PAT-53a", "PAT-53b"], "spotlight: the others dim and shrink 5 px; several can be lit; Clear returns to normal", async t => {
  const [a, b, c] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }, { img: TALL, label: "B", spot: 2 }, { img: TALL, label: "C", spot: 4 }]);
  let s = await t.snap();
  t.check("nothing is dimmed with no spotlight", s.puppets.every(p => p.dim === 0));
  const full = byId(s, a).rect.h;
  await t.g(`await S.toggleSpotlight(${JSON.stringify(a)}); return true`);
  await t.sleep(1500); s = await t.snap();
  t.check("the spotlit puppet stays bright and full size", byId(s, a).dim === 0 && Math.abs(byId(s, a).rect.h - full) < 1);
  t.check("the others dim (a colour filter is on)", byId(s, b).dim > 0.9 && byId(s, b).dimFilter && byId(s, c).dim > 0.9, `${byId(s, b).dim}`);
  t.check("PAT-53a: the others are 5 px shorter", Math.abs((full - byId(s, b).rect.h) - 5) < 1.2, `${full - byId(s, b).rect.h}`);
  await t.g(`await S.toggleSpotlight(${JSON.stringify(b)}); return true`);
  await t.sleep(1200); s = await t.snap();
  t.check("two spotlit at once: only C dims", byId(s, a).dim === 0 && byId(s, b).dim === 0 && byId(s, c).dim > 0.9);
  for ( let i = 0; i < 10 && byId(await t.psnap(), c).dim <= 0.9; i++ ) await t.sleep(500);
  t.check("…and on the player's screen too", byId(await t.psnap(), c).dim > 0.9);
  await t.g(`await S.clearSpotlights(); return true`);
  await t.sleep(1200); s = await t.snap();
  t.check("Clear spotlights: everyone returns to full brightness and size", s.puppets.every(p => p.dim === 0 && Math.abs(p.rect.h - full) < 1));
});

test(["PAT-53", "PAT-53a", "PAT-51", "PAT-52"], "automatic spotlight while someone talks; the setting turns only that off", async t => {
  const [a, b] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }, { img: TALL, label: "B", spot: 3 }]);
  await t.g(`SP.toggleHeld(${JSON.stringify(a)}); return true`);
  await t.sleep(1800);
  let s = await t.snap();
  t.check("the held speaker is lit and the other dims", byId(s, a).dim === 0 && byId(s, b).dim > 0.9);
  await t.set("spotlightSpeaking", false);
  await t.sleep(1500); s = await t.snap();
  t.check("with the setting off, talking dims nobody", s.puppets.every(p => p.dim === 0));
  await t.g(`await S.toggleSpotlight(${JSON.stringify(b)}); return true`);
  await t.sleep(1500); s = await t.snap();
  t.check("…but a spotlight the GM sets still works", byId(s, b).dim === 0 && byId(s, a).dim > 0.9);
});

/** Run a transition and report what the pose looked like early, and when it settled. */
async function sampleTransition(t, page, id, ms, trigger) {
  return page.ev(`const S = await import("/modules/puppet-art-theater/scripts/stage.js"); const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js");
    const out = []; const t0 = performance.now(); ${trigger ? `const go = (async () => { ${trigger} })();` : ""}
    while ( performance.now() - t0 < ${ms} ) { const p = R.stageSnapshot().puppets.find(x => x.id === ${JSON.stringify(id)}); out.push({ t: Math.round(performance.now() - t0), here: !!p, ...(p ? { b: p.body, v: p.visible } : {}) }); await new Promise(r => setTimeout(r, 40)); }
    return out`);
}
const REST = b => b.alpha === 1 && b.x === 0 && b.y === 0 && b.sx === 1 && b.sy === 1 && b.skew === 0 && b.rot === 0;
const signature = samples => {
  const early = samples.filter(s => s.here && s.b && !REST(s.b));
  if ( !early.length ) return "instant";
  const e = early[0].b;
  if ( e.sy < 0.99 && Math.abs(e.skew) > 0.001 ) return "flip";
  if ( Math.abs(e.rot) > 0 || (e.x < 0 && e.sx < 0.99 && e.sx > 0.2 && early.some(s => Math.abs(s.b.rot) > 0.001)) ) return "walkUp";
  if ( e.x !== 0 && e.sx === 1 ) return "slide";
  if ( e.y > 0 ) return "rise";
  if ( e.sx < 1 && e.alpha < 1 ) return "pop";
  if ( e.alpha < 1 ) return "fade";
  return "other";
};

test(["PAT-37", "PAT-38", "PAT-39", "PAT-39a"], "every puppet transition plays and ends at rest; each looks like itself", async t => {
  await t.set("activateOnFirst", false);
  const [a] = await stageUp(t, [{ img: TALL, label: "T", spot: 0 }], { show: true });
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); return true`);          // off (the stage is showing)
  await t.sleep(2200);
  const kinds = ["slide", "fade", "rise", "pop", "walkUp", "flip", "cut"];
  const seen = {};
  for ( const kind of kinds ) {
    await t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), transition: ${JSON.stringify(kind)} }); return true`);
    const samples = await sampleTransition(t, t.gm, a, 3000, `await S.toggleEye(${JSON.stringify(a)});`);
    const sig = signature(samples), last = samples.filter(s => s.here).at(-1);
    seen[kind] = sig;
    t.check(`${kind}: looks like ${kind === "cut" ? "an instant appearance" : kind}`, kind === "cut" ? sig === "instant" : sig === kind, `looked like '${sig}'`);
    t.check(`${kind}: ends at rest, fully visible`, !!last && REST(last.b), JSON.stringify(last?.b));
    await t.g(`await S.toggleEye(${JSON.stringify(a)}); return true`);
    await t.sleep(kind === "walkUp" ? 2500 : 1600);
    t.check(`${kind}: the exit removes it`, !(await t.snap()).puppets.some(p => p.id === a && p.visible), "");
  }
});

test(["PAT-38", "PAT-39a", "PAT-39b"], "Speed multiplies the transition's own duration (Fade 0.5 s: Very slow 50% → 1 s, Fast 125% → 0.4 s)", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "T", spot: 0 }]);
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), transition: "fade" }); return true`);
  await t.sleep(1800);
  const settle = async speed => {
    await t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), speed: ${JSON.stringify(speed)} }); return true`);
    const samples = await sampleTransition(t, t.gm, a, 3500, `await S.toggleEye(${JSON.stringify(a)});`);
    const arrived = samples.find(s => s.here && s.b && REST(s.b) && s.t > 60);
    await t.g(`await S.toggleEye(${JSON.stringify(a)}); return true`);
    await t.sleep(2200);
    return arrived?.t ?? null;
  };
  const vs = await settle("verySlow"), n = await settle("normal"), f = await settle("fast");
  t.info(`fade settled at: very slow ${vs} ms, normal ${n} ms, fast ${f} ms (the headless browser draws at only ~5 frames a second, so ±250 ms)`);
  t.check("Very slow (50%) ≈ 1000 ms", vs && Math.abs(vs - 1000) < 450, String(vs));
  t.check("Normal ≈ 500 ms", n && Math.abs(n - 500) < 350, String(n));
  t.check("Fast (125%) ≈ 400 ms", f && Math.abs(f - 400) < 350, String(f));
  t.check("slower speeds really are slower", vs > n && n >= f, `${vs} > ${n} ≥ ${f}`);
  await t.g(`await game.settings.set(MOD, "dur_fade", 1.5); return true`);
  await t.set("dur_fade", 1.5);
  const custom = await settle("normal");
  t.check("PAT-39a: changing 'Duration: Fade' in settings changes it (1.5 s)", custom && Math.abs(custom - 1500) < 450, String(custom));
});

test(["PAT-38a"], "Random: never Cut, varies from change to change, and both screens draw the same one", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "T", spot: 0 }]);
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), transition: "random" }); return true`);
  await t.sleep(1800);
  const sigs = [], agree = [];
  for ( let i = 0; i < 6; i++ ) {
    const [g, p] = await Promise.all([
      sampleTransition(t, t.gm, a, 2800, `await S.toggleEye(${JSON.stringify(a)});`),
      sampleTransition(t, t.pl, a, 2800, "")
    ]);
    sigs.push(signature(g)); agree.push(signature(g) === signature(p));
    await t.g(`await S.toggleEye(${JSON.stringify(a)}); return true`);
    await t.sleep(2600);
  }
  t.info(`six enters looked like: ${sigs.join(", ")}; the player agreed on ${agree.filter(Boolean).length}/6`);
  t.check("never Cut (never instant)", !sigs.includes("instant"), sigs.join(","));
  t.check("it varies: at least 3 different transitions in six", new Set(sigs).size >= 3, sigs.join(","));
  t.check("the player's screen drew the same transition each time", agree.every(Boolean), agree.join(","));
});

test(["PAT-34b", "PAT-35a", "PAT-35", "PAT-75"], "players see nothing while the stage is Stopped; Show/Hide stage reach them", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }], { show: false });
  await t.sleep(800);
  t.check("Stopped: the player draws nothing", (await t.psnap()).puppets.filter(p => p.visible).length === 0 && (await t.psnap()).mode === null);
  t.check("Stopped: the GM sees nothing either (without Preview)", (await t.snap()).mode === null);
  await t.g(`await S.showStage(); return true`);
  await t.sleep(2500);
  t.check("Showing: the player sees the puppet", (await t.psnap()).puppets.some(p => p.id === a && p.visible));
  await t.g(`await S.hideStage(); return true`);
  await t.sleep(2500);
  t.check("Hide stage: it's gone again for the player", (await t.psnap()).puppets.filter(p => p.visible).length === 0);
});

test(["PAT-75a", "PAT-75"], "Preview shows the stage on the GM's screen only, faded", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }], { show: false });
  await t.g(`R.setPreview(true); return true`);
  await t.sleep(2500);
  const g = await t.snap(), p = await t.psnap();
  t.check("GM: mode is preview and the puppet is drawn", g.mode === "preview" && g.puppets.some(x => x.id === a && x.visible), g.mode);
  t.check("the floor bar is faded to 55%", g.floor.alpha === 0.55, String(g.floor.alpha));
  t.check("players see nothing", p.mode === null && !p.puppets.some(x => x.visible));
  t.check("a 'Preview' tag is shown to the GM", await t.g(`return !document.querySelector(".pat-preview-tag")?.hidden`));
  await t.g(`R.setPreview(false); return true`);
  await t.sleep(1500);
  t.check("switching Preview off clears it", (await t.snap()).mode === null);
});

test(["PAT-66", "PAT-66a", "PAT-63"], "layering: the stage sits over the map and under all of Foundry's interface; clicks pass through except on puppets", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }]);
  const r = await t.g(`const z = el => el ? Number(getComputedStyle(el).zIndex) : null;
    const layer = document.getElementById("puppet-art-theater-stage"); const board = document.getElementById("board");
    const hit = sel => { const e = document.querySelector(sel); if ( !e ) return null; const b = e.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!top?.closest(sel) };
    return { layerZ: z(layer), boardZ: z(board), uiZ: z(document.getElementById("interface")), layerAfterBoard: board?.nextElementSibling === layer, pe: getComputedStyle(layer).pointerEvents,
      hotbar: hit("#hotbar"), controls: hit("#scene-controls button"), sidebar: hit("#sidebar-tabs button, #sidebar button") }`);
  t.info(JSON.stringify(r));
  t.check("the stage layer is placed straight after the map canvas", r.layerAfterBoard);
  t.check("it's above the map and below the interface", r.layerZ > (r.boardZ ?? 0) && (r.uiZ == null || r.layerZ < r.uiZ), `${r.boardZ} < ${r.layerZ} < ${r.uiZ}`);
  t.check("Foundry's docked UI stays on top and clickable (hotbar, scene controls)", r.hotbar !== false && r.controls !== false, `hotbar ${r.hotbar}, controls ${r.controls}`);
  t.check("with no backdrop, the layer lets clicks through to the map", r.pe === "none", r.pe);
  const p = byId(await t.snap(), a).rect;
  await t.gm.move(p.x + p.w / 2, p.y + p.h / 2);
  await t.sleep(400);
  t.check("…but not where a puppet is actually drawn", await t.g(`return getComputedStyle(document.getElementById("puppet-art-theater-stage")).pointerEvents`) === "auto");
  await t.gm.move(5, 400);
  await t.sleep(400);
  t.check("…and back to pass-through once the mouse leaves it", await t.g(`return getComputedStyle(document.getElementById("puppet-art-theater-stage")).pointerEvents`) === "none");
});

test(["PAT-23"], "'Puppet max height' setting: 40% by default; changing it changes the drawn height", async t => {
  const [a] = await stageUp(t, [{ img: TALL, label: "H", spot: 1 }]);
  const innerH = await t.g(`return window.innerHeight`);
  t.check("default is 40", await t.g(`return game.settings.get(MOD, "puppetHeight")`) === 40);
  await t.set("puppetHeight", 60);
  await t.sleep(1500);
  const p = byId(await t.snap(), a);
  t.check("at 60% it is 60% of the screen high", Math.abs(p.rect.h - innerH * 0.6) < 4, `${p.rect.h} vs ${innerH * 0.6}`);
});

test(["PAT-33b", "PAT-31"], "moving a shown puppet to another spot while the stage is live: it leaves the old spot, arrives in the new one, and the one there goes", async t => {
  const [a, b] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }, { img: TALL, label: "B", spot: 2 }]);
  const share = (await usable(t)) / 6;
  let s = await t.snap();
  t.check("before: A in spot 1, B in spot 3, both drawn", byId(s, a)?.visible && byId(s, b)?.visible && byId(s, a).spot === 0 && byId(s, b).spot === 2);
  await t.g(`await S.movePuppet(${JSON.stringify(a)}, 2, 0); return true`);
  await t.sleep(3500);
  s = await t.snap();
  t.check("A now stands in spot 3 (eye kept open)", byId(s, a)?.visible && byId(s, a).spot === 2 && Math.abs(byId(s, a).rect.x + byId(s, a).rect.w / 2 - share * 2.5) < 4, JSON.stringify(byId(s, a)?.rect));
  t.check("B (the one that was shown there) is gone from the stage", !byId(s, b)?.visible);
  t.check("PAT-31: only one puppet is shown in a spot", s.puppets.filter(p => p.visible && p.spot === 2).length === 1);
  t.check("the same on the player's screen", byId(await t.psnap(), a)?.spot === 2 && !byId(await t.psnap(), b)?.visible);
});

test(["PAT-37", "PAT-53", "PAT-34b"], "regression (A1): removing a puppet while its spotlight dimming runs doesn't stop the stage animating", async t => {
  const [a, b] = await stageUp(t, [{ img: TALL, label: "A", spot: 0 }, { img: TALL, label: "B", spot: 2 }]);
  await t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), transition: "cut" }); return true`);
  await t.sleep(900);
  const errs0 = [t.gm.errors.length, t.pl.errors.length];
  const warns0 = [t.gm.logs.length, t.pl.logs.length];
  await t.g(`await S.toggleSpotlight(${JSON.stringify(a)}); await S.toggleEye(${JSON.stringify(b)}); return true`);   // B starts to dim, then is taken off instantly
  await t.sleep(2500);
  t.check("no page error on either screen", t.gm.errors.length === errs0[0] && t.pl.errors.length === errs0[1], `${t.gm.errors.at(-1) ?? t.pl.errors.at(-1) ?? ""}`.split("\n")[0]);
  t.check("…and no 'animation failed' warning", ![...t.gm.logs.slice(warns0[0]), ...t.pl.logs.slice(warns0[1])].some(l => /animation failed|dropped/i.test(l)));
  // a new puppet must still animate in (Slide), on both screens
  const c = await t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), transition: "slide" }); const id = await S.addPuppet({ img: "${TALL}", label: "C" }); await S.movePuppet(id, 4, 0); await S.toggleEye(id); return id`);
  const sample = page => page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); const out = []; for ( let i = 0; i < 10; i++ ) { const p = R.stageSnapshot().puppets.find(x => x.id === ${JSON.stringify(c)}); out.push(p ? Math.round(p.body.x) : null); await new Promise(r => setTimeout(r, 300)); } return out`);
  const [g, p] = await Promise.all([sample(t.gm), sample(t.pl)]);
  t.check("GM's screen: the new puppet slides in and arrives (body x reaches 0)", g.includes(0) && g[0] !== 0, JSON.stringify(g));
  t.check("player's screen: the same", p.includes(0), JSON.stringify(p));
});
