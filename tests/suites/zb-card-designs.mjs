// Puppet cards, phases 2 and 3 (docs/puppet-card.md): the design library, the designer window, Export / Import,
// backgrounds, the slice guess and the bundled frames. The slice tests use the two test plates in pat-test-art/.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("zb-card-designs");

const C = `const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js"); const D = await import("/modules/puppet-art-theater/scripts/designer.js"); const G = await import("/modules/puppet-art-theater/scripts/slice-guess.js");`;
const clear = t => t.g(`await game.settings.set(MOD, "puppetCardDesigns", []); await game.settings.set(MOD, "puppetCardActive", "builtin:name-only"); return true`);

test(["CARD-35", "CARD-36"], "the library: built-ins are read-only, names stay unique, the active design can't be deleted", async t => {
  await clear(t);
  try {
    const r = await t.g(`${C} const base = C.builtinDesigns().find(d => d.id === "builtin:classic-pf2e");
      let builtinRefused = false; try { await C.saveDesign(base); } catch(e) { builtinRefused = true; }
      const a = await C.saveDesign({ id: C.newDesignId(), name: "Mine", pc: base.pc });
      const b = await C.saveDesign({ id: C.newDesignId(), name: "mine", pc: base.pc });
      const c = await C.saveDesign({ id: C.newDesignId(), name: "Classic (PF2e)", pc: base.pc });
      await game.settings.set(MOD, "puppetCardActive", a.id);
      let activeRefused = false; try { await C.deleteDesign(a.id); } catch(e) { activeRefused = true; }
      await C.deleteDesign(b.id);
      return { builtins: C.builtinDesigns().length, builtinRefused, a: a.name, b: b.name, c: c.name, activeRefused, left: C.customDesigns().map(d => d.name) }`);
    t.check("19 built-in designs (9, plus Classic × 3 systems and Compact × 2 systems, each on 2 frames)", r.builtins === 19, String(r.builtins));
    t.check("a built-in can't be saved over", r.builtinRefused);
    t.check("a taken name gets (2), whatever its case", r.b === "mine (2)", r.b);
    t.check("a built-in's name is taken too", r.c === "Classic (PF2e) (2)", r.c);
    t.check("the active design can't be deleted", r.activeRefused);
    t.check("another one can", JSON.stringify(r.left) === JSON.stringify(["Mine", "Classic (PF2e) (2)"]), JSON.stringify(r.left));
  } finally { await clear(t); }
});

test(["CARD-37", "CARD-08"], "Game Settings: the Active design dropdown lists every design, with the designer button under it", async t => {
  await clear(t);
  try {
    const r = await t.g(`${C} await C.saveDesign({ id: "dzbtest", name: "Zb test design", pc: C.builtinDesigns()[2].pc });
      const app = new foundry.applications.settings.SettingsConfig(); await app.render(true); await new Promise(res => setTimeout(res, 1500));
      const sel = document.querySelector('[name="puppet-art-theater.puppetCardActive"]'); const row = sel?.closest(".form-group");
      const out = { tag: sel?.tagName, names: sel ? [...sel.options].map(o => o.textContent) : [], btn: !!row?.nextElementSibling?.querySelector('[data-key="puppet-art-theater.puppetCardDesigner"]'),
        heading: [...document.querySelectorAll(".pat-settings-heading")].some(h => h.textContent === game.i18n.localize("PAT.SettingsGroup.Cards")) };
      await app.close(); await game.settings.set(MOD, "puppetCardActive", "builtin:gone"); out.fallback = C.activeDesign().id; return out`);
    t.check("it's a dropdown", r.tag === "SELECT", r.tag);
    t.check("it lists the built-ins and the Stage Manager's own design (made after the module started)", r.names.includes("Name only") && r.names.includes("Zb test design"), JSON.stringify(r.names));
    t.check("the designer button sits right under it", r.btn);
    t.check("the card settings have their own heading", r.heading);
    t.check("an active design that can't be found falls back to Name only", r.fallback === "builtin:name-only", r.fallback);
  } finally { await clear(t); }
});

test(["CARD-38"], "Export / Import: a round trip, and files that aren't designs (or are too new, or too big) are refused", async t => {
  const r = await t.g(`${C} const d = C.builtinDesigns().find(x => x.id === "builtin:classic-pf2e-slate");
    const file = JSON.stringify(C.exportData(d)); const back = C.parseImport(file);
    const tryIt = s => { try { C.parseImport(s); return "accepted"; } catch(e) { return e.message; } };
    return { hasFormat: JSON.parse(file).format, version: JSON.parse(file).version, name: back.name, tpl: back.pc.template === d.pc.template, bg: back.pc.bg.src === d.pc.bg.src,
      notDesign: tryIt('{"a":1}'), notJson: tryIt("hello"), newer: tryIt(JSON.stringify({ ...JSON.parse(file), version: 99 })), big: tryIt("x".repeat(70000)),
      junk: C.parseImport(JSON.stringify({ format: C.DESIGN_FORMAT, version: 1, design: { name: "J", pc: { template: "{{name}}", fontSize: 999, align: "sideways", evil: "<script>" } } })).pc }`);
  t.check("the file has the format name and version 1", r.hasFormat === "puppet-art-theater.card-design" && r.version === 1);
  t.check("a round trip keeps the template and background", r.tpl && r.bg);
  t.check("its name is made unique", r.name.startsWith("Classic (PF2e) – Slate & brass"), r.name);
  t.check("not a design: refused", r.notDesign !== "accepted" && r.notJson !== "accepted");
  t.check("a newer version: refused", r.newer !== "accepted", r.newer);
  t.check("over 64 KB: refused", r.big !== "accepted", r.big);
  t.check("unknown fields dropped, values brought into range", r.junk.fontSize === 72 && r.junk.align === "center" && !("evil" in r.junk), JSON.stringify(r.junk).slice(0, 160));
});

test(["CARD-09", "CARD-16"], "the designer opens; a broken template shows its error and isn't saved", async t => {
  await clear(t);
  try {
    const r = await t.g(`${C} const d = await C.saveDesign({ id: "dzbform", name: "Form test", pc: C.builtinDesigns()[2].pc }); await game.settings.set(MOD, "puppetCardActive", d.id);
      const app = new D.PuppetCardDesigner(); await app.render(true); await new Promise(res => setTimeout(res, 1500));
      const el = app.element; const ta = el.querySelector("textarea[name=template]");
      const parts = { design: !!el.querySelector("select[name=design]"), preview: !!el.querySelector(".pat-dz-canvas canvas"), bg: !!el.querySelector("input[name=bgSrc]"),
        lib: [...el.querySelectorAll(".pat-dz-lib button")].map(b => b.dataset.act) };
      ta.value = "{{#if class}}oops"; ta.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(res => setTimeout(res, 600));
      const err = el.querySelector(".pat-dz-error"); parts.errorShown = !err.hidden && err.textContent.length > 0;
      el.querySelector("[data-act=save]").click(); await new Promise(res => setTimeout(res, 800));
      parts.stillOld = C.customDesigns().find(x => x.id === "dzbform")?.pc.template === C.builtinDesigns()[2].pc.template;
      await app.close(); return parts`);
    t.check("it has the design dropdown, the preview and the background controls", r.design && r.preview && r.bg);
    t.check("New, Duplicate, Rename, Delete, Export, Import", JSON.stringify(r.lib) === JSON.stringify(["new", "duplicate", "rename", "delete", "export", "import"]), JSON.stringify(r.lib));
    t.check("a broken template shows its error", r.errorShown);
    t.check("…and Save doesn't store it", r.stillOld);
  } finally { await clear(t); }
});

test(["CARD-31"], "slice guess: the slate plate is auto-cropped and gets symmetric insets; the parchment plate isn't cropped", async t => {
  const r = await t.g(`${C} const px = async src => { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
      const cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const x = cv.getContext("2d"); x.drawImage(img, 0, 0);
      return { d: x.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height }; };
    const sub = (p, c) => { const out = new Uint8ClampedArray(c.w * c.h * 4); for ( let y = 0; y < c.h; y++ ) out.set(p.d.subarray(((c.y + y) * p.w + c.x) * 4, ((c.y + y) * p.w + c.x + c.w) * 4), y * c.w * 4); return out; };
    const s = await px("pat-test-art/Card_SlateBrass.png"), crop = G.autoCrop(s.d, s.w, s.h), si = G.guessInsets(sub(s, crop), crop.w, crop.h);
    const p = await px("pat-test-art/Card_ParchmentIron.jpg"), pcrop = G.autoCrop(p.d, p.w, p.h), pi = G.guessInsets(p.d, p.w, p.h);
    const noSym = G.guessInsets(sub(s, crop), crop.w, crop.h, { symmetric: false });
    return { crop, si, pcrop, pi, noSym }`);
  t.check("slate: cropped to about 1205 × 413 at (70, 172)", r.crop && Math.abs(r.crop.w - 1205) < 6 && Math.abs(r.crop.h - 413) < 6 && Math.abs(r.crop.x - 70) < 4, JSON.stringify(r.crop));
  t.check("slate: left and right insets equal, about 150", r.si.l === r.si.r && Math.abs(r.si.l - 150) < 8, JSON.stringify(r.si));
  t.check("slate without symmetry: the side-strip check still finds both sides (about 150 each, within 8 of each other)", Math.abs(r.noSym.l - r.noSym.r) <= 8 && Math.abs(r.noSym.l - 150) < 8, JSON.stringify(r.noSym));
  t.check("parchment: no crop (it fills its image)", r.pcrop === null, JSON.stringify(r.pcrop));
  t.check("parchment: insets about 127 / 112", Math.abs(r.pi.l - 127) < 8 && Math.abs(r.pi.t - 112) < 10, JSON.stringify(r.pi));
  t.info("the slate plate's corners reach further down than the guess finds (its rivets hide the end): the guess is a start, the slice editor corrects it");
});

test(["CARD-30", "CARD-33"], "the bundled frames draw on stage; a framed card is never shorter than its corners", async t => {
  await t.set("activateOnFirst", false);
  await t.set("faceFeatures", false);
  const ids = await t.g(`const p1 = game.users.getName("Player 1"); const old = game.actors.getName("Borin (card test)"); if ( old ) await old.delete();
    const a = await Actor.create({ name: "Borin (card test)", type: "npc", img: "pat-test-art/Puppet_Dwarf.png", ownership: { default: 0, [p1.id]: 3 }, system: { attributes: { hp: { value: 24, max: 31 }, ac: { value: 19 } }, details: { level: { value: 3 } } } });
    const pc = await S.addPuppet({ img: a.img, actorUuid: a.uuid, label: "Borin" }); await S.toggleEye(pc); await S.showStage(); return { pc }`);
  try {
    for ( const d of ["builtin:classic-pf2e-parchment", "builtin:classic-pf2e-slate"] ) {
      await t.set("puppetCardActive", d); await t.sleep(2500);
      const k = await t.g(`return (window.innerHeight / 1080) * game.settings.get(MOD, "puppetCardScale")`);
      const lab = (await t.snap()).puppets.find(p => p.id === ids.pc).label;
      t.check(`${d}: the full card shows`, lab.text.startsWith("Borin\n"), lab.text);
      t.check(`${d}: at least its two corners (20 px each at design size) tall`, lab.h >= (40 * k), `${lab.h}`);
      const loaded = await t.g(`const v = await fetch(${JSON.stringify(`modules/puppet-art-theater/art/card-frames/${d.includes("slate") ? "slate-brass" : "parchment-iron"}.webp`)}); return v.ok`);
      t.check(`${d}: its frame image ships with the module`, loaded);
    }
  } finally { await t.g(`const a = game.actors.getName("Borin (card test)"); if ( a ) await a.delete(); return true`); }
});

test(["CARD-34"], "the Node tool guesses the bundled frames' insets (the same code as the designer)", async t => {
  const run = f => JSON.parse(execFileSync(process.execPath, [join(MODULE_DIR, "tools", "card-frame-insets.mjs"), join(MODULE_DIR, "docs", "media", "source", f)], { encoding: "utf8" }));
  const slate = run("Card_SlateBrass.png"), parch = run("Card_ParchmentIron.png");
  t.check("slate: auto-cropped to about 1205 × 413", slate.crop && Math.abs(slate.crop.w - 1205) < 6, JSON.stringify(slate.crop));
  t.check("slate: symmetric insets, about 150 across", slate.insets.l === slate.insets.r && Math.abs(slate.insets.l - 150) < 8, JSON.stringify(slate.insets));
  t.check("parchment: about 127 / 112, no crop", !parch.crop && Math.abs(parch.insets.l - 127) < 8, JSON.stringify(parch));
}, { static: true });

test(["CARD-30"], "Upload puts an image from the computer into the world's puppet-cards folder", async t => {
  const r = await t.g(`${C} const blob = await (await fetch("pat-test-art/Card_ParchmentIron.jpg")).blob();
    const path = await D.uploadCardImage(new File([blob], "zb-upload-test.jpg", { type: "image/jpeg" }));
    let notImage = null; try { await D.uploadCardImage(new File(["hello"], "x.txt", { type: "text/plain" })); } catch(e) { notImage = e.message; }
    const ok = (await fetch(path)).ok;
    return { path, dir: D.uploadDir(), ok, notImage }`);
  t.check("it lands in worlds/<world>/puppet-cards/", r.path.startsWith(r.dir + "/") && r.dir === "worlds/pat-test/puppet-cards", r.path);
  t.check("…and can be loaded", r.ok);
  t.check("a file that isn't an image is refused", !!r.notImage, r.notImage);
  t.info("the uploaded test file (zb-upload-test.jpg) stays in the test world's puppet-cards folder; it's overwritten each run");
});

test(["CARD-09", "CARD-35"], "the designer: one click is one action after redraws; Save and make active closes it; the Save bar stays in view", async t => {
  await clear(t);
  try {
    const r = await t.g(`${C} for ( const n of ["Del A", "Del B", "Del C"] ) await C.saveDesign({ id: "d" + n.slice(-1), name: n, pc: C.builtinDesigns().find(d => d.id === "builtin:classic-pf2e-parchment").pc });
      const app = new D.PuppetCardDesigner(); await app.render(true); await new Promise(res => setTimeout(res, 1200));
      for ( const id of ["dA", "dB", "dC", "dA", "dB"] ) { const sel = app.element.querySelector("select[name=design]"); sel.value = id; sel.dispatchEvent(new Event("change", { bubbles: true })); await new Promise(res => setTimeout(res, 700)); }
      const win = app.element, foot = win.querySelector(".pat-dz-foot").getBoundingClientRect(), box = win.getBoundingClientRect();
      const footInView = foot.bottom <= Math.min(box.bottom, innerHeight) + 1 && foot.top >= box.top;
      window.__confirms = []; window.__confirmAnswer = true;
      win.querySelector("[data-act=delete]").click(); await new Promise(res => setTimeout(res, 1500));
      const popups = window.__confirms.length, left = C.customDesigns().map(d => d.name);
      // after Delete the window shows the active design (a built-in, whose Save asks for a new name): pick one of ours first
      { const sel = app.element.querySelector("select[name=design]"); sel.value = "dA"; sel.dispatchEvent(new Event("change", { bubbles: true })); await new Promise(res => setTimeout(res, 700)); }
      app.element.querySelector("[data-act=saveActive]").click(); await new Promise(res => setTimeout(res, 1500));
      return { popups, left, footInView, open: !!document.querySelector("#puppet-art-theater-card-designer"), active: game.settings.get(MOD, "puppetCardActive") }`);
    t.check("after five redraws, one Delete click asks once", r.popups === 1, String(r.popups));
    t.check("…and deletes just that design", JSON.stringify(r.left) === JSON.stringify(["Del A", "Del C"]), JSON.stringify(r.left));
    t.check("the Save bar is in view (pinned to the bottom) with a framed design's slice editor showing", r.footInView);
    t.check("Save and make active closes the designer", r.open === false);
    t.check("…and that design is now the active one", r.active === "dA", r.active);
  } finally { await clear(t); }
});
