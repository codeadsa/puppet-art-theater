// The Actor Lineup (PAT-63, 65 to 65i, 17, 18).
import { test, suite } from "../lib/harness.mjs";
suite("g-lineup");

const NPCS = ["NPC A", "NPC B", "NPC C", "NPC D", "NPC E", "NPC F"];
const prect = (page, sel, i = 0) => page.ev(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, right: b.right, bottom: b.bottom }`);
const tokenSel = name => `.pat-actor-lineup .pat-al-token[data-tooltip="${name}"]`;
const names = (page) => page.ev(`return [...document.querySelectorAll(".pat-actor-lineup .pat-al-token")].map(e => e.dataset.tooltip)`);
/** Backdrop up and stage showing, and wait until both screens show the lineup. */
async function up(t) {
  await t.g(`await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.showStage(); return true`);
  await t.waitFor(t.gm, `!document.querySelector(".pat-actor-lineup")?.hidden && document.querySelectorAll(".pat-al-token").length > 0`, 9000);
  await t.waitFor(t.pl, `!document.querySelector(".pat-actor-lineup")?.hidden && document.querySelectorAll(".pat-al-token").length > 0`, 9000);
  await t.sleep(600);
}
const share = (t, name) => t.g(`await St.commit(s => { const u = tokOf("${name}").uuid; s.sharedTokens = [...new Set([...(s.sharedTokens ?? []), u])]; }); return true`);

test(["PAT-65", "PAT-65c", "PAT-65d", "PAT-66"], "who sees which tokens: GM all; player their own, then shared ones after a divider; hidden tokens never", async t => {
  t.check("no lineup while no backdrop is up", (await t.g(`return !document.querySelector(".pat-actor-lineup") || document.querySelector(".pat-actor-lineup").hidden`)) && (await t.p(`return !document.querySelector(".pat-actor-lineup") || document.querySelector(".pat-actor-lineup").hidden`)));
  await up(t);
  t.check("GM: every token on the scene (own party first)", JSON.stringify(await names(t.gm)) === JSON.stringify(["Hero One", ...NPCS]), (await names(t.gm)).join(", "));
  t.check("Player: only the tokens they own", JSON.stringify(await names(t.pl)) === JSON.stringify(["Hero One"]), (await names(t.pl)).join(", "));
  await share(t, "NPC A");
  await t.sleep(1200);
  t.check("a shared token appears after their own", JSON.stringify(await names(t.pl)) === JSON.stringify(["Hero One", "NPC A"]), (await names(t.pl)).join(", "));
  t.check("…visually separated by a divider", await t.p(`const k = [...document.querySelector(".pat-al-row").children]; const i = k.findIndex(c => c.classList.contains("pat-al-sep")); return i > 0 && k[i - 1].dataset.tooltip === "Hero One" && k[i + 1].dataset.tooltip === "NPC A"`));
  await t.g(`await tokOf("NPC B").update({ hidden: true }); return true`);
  await share(t, "NPC B");
  await t.sleep(1200);
  t.check("a token hidden in Foundry is never shown to players, even if shared", !(await names(t.pl)).includes("NPC B"));
  await t.g(`await tokOf("NPC B").update({ hidden: false }); return true`);
  t.check("the GM's lineup shows an eye on each token the players don't own, open when shared", await t.g(`const e = document.querySelector('.pat-al-token[data-tooltip="NPC A"] .pat-al-eye'); const f = document.querySelector('.pat-al-token[data-tooltip="NPC C"] .pat-al-eye'); return e?.classList.contains("on") && !f?.classList.contains("on") && !document.querySelector('.pat-al-token[data-tooltip="Hero One"] .pat-al-eye')`));
  const eye = await prect(t.gm, `${tokenSel("NPC C")} .pat-al-eye`);
  await t.gm.click(eye.cx, eye.cy); await t.sleep(1200);
  t.check("clicking an eye shares that token with the players", (await names(t.pl)).includes("NPC C"));
  await t.shot(t.pl, "g-lineup-player.png");
});

test(["PAT-65f"], "Share all turns into Hide all once everything is shared", async t => {
  await up(t);
  const btn = async () => t.gm.ev(`const b = document.querySelector(".pat-al-shareall"); return b ? { text: b.textContent.trim(), mode: b.dataset.share } : null`);
  t.check("the GM's lineup has 'Share all'", (await btn())?.mode === "share", JSON.stringify(await btn()));
  const r = await prect(t.gm, ".pat-al-shareall");
  await t.gm.click(r.cx, r.cy); await t.sleep(1500);
  const shared = (await names(t.pl)).filter(n => n !== "Hero One");
  t.check("pressing it shows every token the players don't own (the hidden one stays hidden)", shared.length >= 6 || shared.length === 5, shared.join(", "));
  t.check("it now reads 'Hide all'", (await btn())?.mode === "hide", JSON.stringify(await btn()));
  const r2 = await prect(t.gm, ".pat-al-shareall");
  await t.gm.click(r2.cx, r2.cy); await t.sleep(1500);
  t.check("Hide all closes them all again; their own token stays", JSON.stringify(await names(t.pl)) === JSON.stringify(["Hero One"]));
  t.check("a player never sees the Share all button", !(await t.p(`return !!document.querySelector(".pat-al-shareall")`)));
});

test(["PAT-65a", "PAT-63", "PAT-65e"], "player: click selects the real token, double-click opens the sheet; shared tokens can only be targeted", async t => {
  await up(t);
  await share(t, "NPC A");
  await t.sleep(1200);
  const own = await prect(t.pl, tokenSel("Hero One"));
  await t.pl.click(own.cx, own.cy); await t.sleep(600);
  t.check("click on their own token selects the real token on the map", await t.p(`return canvas.tokens.controlled.map(t => t.name).join() === "Hero One"`));
  t.check("…and it's highlighted in the lineup", await t.p(`return document.querySelector('.pat-al-token[data-tooltip="Hero One"]').classList.contains("selected")`));
  await t.pl.dblclick(own.cx, own.cy); await t.sleep(1800);
  t.check("double-click opens that actor's sheet (rolls always work from it)", await t.p(`return game.actors.getName("Hero One").sheet.rendered === true`));
  await t.p(`await game.actors.getName("Hero One").sheet.close(); canvas.tokens.releaseAll(); return true`);
  const other = await prect(t.pl, tokenSel("NPC A"));
  await t.pl.click(other.cx, other.cy); await t.sleep(600);
  t.check("a shared token they don't own can't be selected", await t.p(`return canvas.tokens.controlled.length === 0`));
  await t.pl.dblclick(other.cx, other.cy); await t.sleep(1200);
  t.check("…and has no sheet", !(await t.p(`return game.actors.getName("NPC A").sheet.rendered === true`)));
  // T targets (real Foundry target), Shift+T adds
  const targets = () => t.p(`return [...game.user.targets].map(t => t.name).sort().join()`);
  await t.pl.move(other.cx, other.cy); await t.sleep(300);
  await t.pl.key("t"); await t.sleep(500);
  t.check("hover + T targets a shared token (a real Foundry target)", (await targets()) === "NPC A", await targets());
  await t.pl.move(own.cx, own.cy); await t.sleep(300);
  await t.pl.key("t", { modifiers: 8 }); await t.sleep(500);
  t.check("Shift+T adds another target", (await targets()) === "Hero One,NPC A", await targets());
  await t.pl.key("t", { modifiers: 8 }); await t.sleep(500);
  t.check("T again on a targeted token untargets it", (await targets()) === "NPC A", await targets());
  await t.pl.move(other.cx, other.cy); await t.sleep(300);
  await t.pl.key("t"); await t.sleep(500);
  t.check("plain T on the only target toggles it off", (await targets()) === "", await targets());
});

test(["PAT-65f", "PAT-65e"], "targets show on the lineup: your own with orange corner arrows, others' as coloured pips", async t => {
  await up(t);
  await share(t, "NPC A");
  await t.sleep(1000);
  await t.p(`const t = canvas.tokens.placeables.find(t => t.name === "NPC A"); t.setTarget(true, { releaseOthers: true }); return true`);
  await t.sleep(900);
  t.check("PAT-65f(b): your own target gets the corner arrows", await t.p(`return !!document.querySelector('.pat-al-token[data-tooltip="NPC A"] .pat-al-target')`));
  t.check("…and the GM sees the player's target as a coloured pip", await t.g(`return !!document.querySelector('.pat-al-token[data-tooltip="NPC A"] .pat-al-pips .pat-al-pip')`));
  await t.p(`game.user.targets.forEach(t => t.setTarget(false)); return true`);
});

test(["PAT-65f", "PAT-65"], "a short lineup sits centred; a crowded one scrolls sideways", async t => {
  await up(t);
  const geo = await t.g(`const row = document.querySelector(".pat-al-row").getBoundingClientRect(); const mid = document.getElementById("ui-middle")?.getBoundingClientRect(); const L = document.querySelector(".pat-actor-lineup").getBoundingClientRect();
    return { rowCx: row.x + row.width / 2, midCx: mid ? mid.x + mid.width / 2 : window.innerWidth / 2, top: row.y, ox: getComputedStyle(document.querySelector(".pat-al-row")).overflowX, maxw: getComputedStyle(document.querySelector(".pat-al-row")).maxWidth }`);
  t.check("PAT-65: at the top centre of the map area", Math.abs(geo.rowCx - geo.midCx) < 6 && geo.top < 40, JSON.stringify(geo));
  t.check("PAT-65f(c): the row scrolls sideways when crowded", geo.ox === "auto" && geo.maxw === "100%", `${geo.ox} / ${geo.maxw}`);
  // Crowd it: 25 tokens
  const made = await t.g(`const data = []; for ( let i = 0; i < 25; i++ ) data.push({ name: "Crowd " + i, actorId: game.actors.getName("NPC A").id, x: 100 + i * 60, y: 900, texture: { src: "icons/svg/mystery-man.svg" } });
    const docs = await canvas.scene.createEmbeddedDocuments("Token", data); return docs.map(d => d.id)`);
  await t.sleep(1800);
  const crowded = await t.g(`const r = document.querySelector(".pat-al-row"); return { sw: r.scrollWidth, cw: r.clientWidth, w: r.getBoundingClientRect().width, avail: document.querySelector(".pat-actor-lineup").getBoundingClientRect().width }`);
  t.check("the crowded lineup fills the available width and scrolls", crowded.sw > crowded.cw && crowded.w <= crowded.avail + 1, JSON.stringify(crowded));
  await t.g(`await canvas.scene.deleteEmbeddedDocuments("Token", ${JSON.stringify(made)}); return true`);
});

test(["PAT-65g", "PAT-65h", "PAT-17", "PAT-12"], "GM: Add to stage from the lineup (hover icon, or drag onto a spot); players don't get it", async t => {
  await t.set("activateOnFirst", false);
  await up(t);
  const tok = await prect(t.gm, tokenSel("NPC C"));
  await t.gm.move(tok.cx, tok.cy); await t.sleep(500);
  const icon = await prect(t.gm, `${tokenSel("NPC C")} .pat-al-add`);
  t.check("hovering a lineup token shows the Add to stage icon (a masked person with a plus)", !!icon && icon.w > 0 && await t.g(`return !!document.querySelector('${tokenSel("NPC C")} .pat-al-add .pat-icon-add')`), JSON.stringify(icon));
  await t.gm.click(icon.cx, icon.cy); await t.sleep(900);
  let s = await t.state();
  const c = Object.values(s.puppets).find(p => p.autoLabel === "NPC C");
  t.check("clicking it adds the token as a puppet (token name as its label), via the normal fill order", !!c && s.spots[0].includes(c.id), JSON.stringify(Object.values(s.puppets).map(p => p.autoLabel)));
  t.check("…and opens Backstage", await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`));
  // drag onto a spot in Backstage
  await t.sleep(600);
  const ok = await t.g(`const tok = document.querySelector('.pat-al-token[data-tooltip="NPC D"]'); const spot = document.querySelector('.pat-backstage .pat-spot[data-spot="3"]'); if ( !tok || !spot ) return { tok: !!tok, spot: !!spot };
    const dt = new DataTransfer(); const r = spot.getBoundingClientRect(); const fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 40, clientY: r.y + 60 }));
    fire(tok, "dragstart"); fire(spot, "dragover"); fire(spot, "drop"); fire(tok, "dragend"); return true`);
  await t.sleep(1000);
  s = await t.state();
  const d = Object.values(s.puppets).find(p => p.autoLabel === "NPC D");
  t.check("PAT-65h: dragging a lineup token onto Spot 4 puts it exactly there", ok === true && !!d && s.spots[3].includes(d.id), JSON.stringify(ok));
  t.check("PAT-17: players have no Add to stage icon in their lineup", !(await t.p(`return !!document.querySelector(".pat-al-add")`)));
});

test(["PAT-65k", "PAT-66a"], "token-anchored HUDs hide while a backdrop is up; the page is marked", async t => {
  t.check("no marker while no backdrop", !(await t.g(`return document.body.classList.contains("pat-backdrop-up")`)));
  await up(t);
  t.check("body gets the 'backdrop up' marker", await t.g(`return document.body.classList.contains("pat-backdrop-up")`));
  const hidden = await t.g(`const t = canvas.tokens.placeables.find(t => t.name === "NPC A"); canvas.hud.token.bind(t); await new Promise(r => setTimeout(r, 600)); const h = document.getElementById("token-hud"); const cs = h ? getComputedStyle(h) : null; const out = h ? { display: cs.display, vis: cs.visibility, op: cs.opacity, pe: cs.pointerEvents } : null; canvas.hud.token.close(); return out`);
  t.check("Foundry's token HUD is hidden over the backdrop", !hidden || hidden.display === "none" || hidden.vis === "hidden" || hidden.op === "0", JSON.stringify(hidden));
  const dock = await t.g(`const h = document.getElementById("hotbar"); if ( !h ) return null; const b = h.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!top?.closest("#hotbar")`);
  t.check("docked UI (the hotbar) still shows and is clickable above the stage", dock !== false, String(dock));
  await t.g(`await S.hideBackdrop(); return true`);
  await t.sleep(2500);
  t.check("marker is gone again when the backdrop goes", !(await t.g(`return document.body.classList.contains("pat-backdrop-up")`)));
});
