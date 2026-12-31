// A backdrop's ambience (PAT-90, 91): the Ambience menu, the speaker on the thumbnail (and the Filters icon replacing the
// sparkle), playback on every screen while Live (the GM alone in Sneak Peek), crossfades, Freeze, the map's own ambient
// sounds fading down, the players' opt-out, and saving with the stage.
import { test, suite } from "../lib/harness.mjs";
suite("z-ambience");

const AM = `const AM = await import("/modules/puppet-art-theater/scripts/ambience.js");`;
const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const amb = page => page.ev(`${AM} return AM.ambienceState()`);
const rect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
async function until(t, read, ok, ms = 8000, step = 300) { const end = Date.now() + ms; let v = await read(); while ( !ok(v) && (Date.now() < end) ) { await t.sleep(step); v = await read(); } return v; }

/** A playlist of two of Foundry's own sounds, the forest backdrop shown, Backstage open; both screens clicked once (browsers start audio on a gesture). */
async function setup(t, { ambient = true } = {}) {
  await t.set("activateOnFirst", false);
  const ids = await t.g(`const pl = await Playlist.create({ name: "PAT test ambience", sounds: [{ name: "Notify loop", path: "sounds/notify.wav" }, { name: "Dice loop", path: "sounds/dice.wav" }] });
    const bd = await S.addBackdrop("pat-test-art/bd-169.png", { show: true });
    ${ambient ? `await S.setBackdropAmbient({ src: "sounds/notify.wav", name: "Notify loop", volume: 0.6 });` : ""}
    await api.openBackstage(); foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return { pl: pl.id, bd }`);
  await t.sleep(2000);
  await t.gm.click(5, 300); await t.pl.click(5, 300);
  return ids;
}
const cleanup = (t, pl) => t.g(`R.setPreview(false); await game.playlists.get(${JSON.stringify(pl)})?.delete(); return true`);

test(["PAT-90", "PAT-67"], "thumbnail icons: the Filters icon (not a wand) toggles a backdrop's filters; a speaker at the bottom left shows its ambience and silences it", async t => {
  const { pl, bd } = await setup(t);
  await t.g(`await S.toggleBackdropFx("rain"); return true`); await t.sleep(1000);
  const thumb = `.pat-bdthumb[data-bd="${bd}"]`;
  const ic = await t.g(`const t = document.querySelector('${thumb}'), f = t.querySelector(".pat-bd-sparkle"), a = t.querySelector(".pat-bd-ambient"), tb = t.getBoundingClientRect();
    const r = e => e?.getBoundingClientRect();
    return { filtersSvg: !!f?.querySelector("svg.pat-fx-filters-icon"), wand: !!f?.querySelector(".fa-wand-magic-sparkles"), speaker: !!a?.querySelector(".fa-volume-high"), tip: a?.dataset.tooltip,
      speakerBottomLeft: !!a && (r(a).left < tb.left + 10) && (r(a).bottom > tb.bottom - 2), filtersTopLeft: !!f && (r(f).left < tb.left + 10) && (r(f).top < tb.top + 2) }`);
  t.check("the filters toggle shows the Filters icon (the two circles), not the wand", ic.filtersSvg && !ic.wand, JSON.stringify(ic));
  t.check("…top left; the ambience speaker at the bottom left, with a tooltip naming the sound", ic.filtersTopLeft && ic.speaker && ic.speakerBottomLeft && /Notify loop/.test(ic.tip), JSON.stringify(ic));
  const sp = await rect(t.gm, `${thumb} .pat-bd-ambient`);
  await t.gm.click(sp.cx, sp.cy); await t.sleep(1200);
  const off = await t.g(`const a = document.querySelector('${thumb} .pat-bd-ambient'); return { off: S.backdropAmbientOff(), cls: a.classList.contains("off"), icon: !!a.querySelector(".fa-volume-xmark"), kept: S.backdropAmbient()?.src }`);
  t.check("clicking the speaker silences it: crossed out and greyed, the sound kept", off.off && off.cls && off.icon && off.kept === "sounds/notify.wav", JSON.stringify(off));
  const sp2 = await rect(t.gm, `${thumb} .pat-bd-ambient`);
  await t.gm.click(sp2.cx, sp2.cy); await t.sleep(1200);
  t.check("…and again plays it", (await t.g(`return S.backdropAmbientOff()`)) === false);
  await cleanup(t, pl);
});

test(["PAT-90"], "the Ambience menu: first, before Filters and Effects, greyed out with no backdrop; volume, Browse, None, then the playlists' sounds (searchable); picking applies", async t => {
  const { pl } = await setup(t, { ambient: false });
  const order = await t.g(`return [...document.querySelectorAll(".pat-backstage .pat-fx-menu")].map(m => m.dataset.fxKind).join(",")`);
  t.check("the buttons read Ambience · Filters · Effects", order === "ambience,filters,effects", order);
  const b = await rect(t.gm, `.pat-fx-menu[data-fx-kind="ambience"] .pat-fx-toggle`);
  await t.gm.click(b.cx, b.cy); await t.sleep(700);
  const rows = await t.g(`const l = document.querySelector('.pat-fx-menu[data-fx-kind="ambience"] .pat-fx-list');
    return { top: !!l.querySelector(".pat-amb-volume") && !!l.querySelector(".pat-amb-browse") && !!l.querySelector(".pat-amb-none"), volDisabled: l.querySelector(".pat-amb-volume").disabled,
      heads: [...l.querySelectorAll(".pat-fx-sep")].map(e => e.textContent.trim()), sounds: [...l.querySelectorAll(".pat-amb-pick")].map(e => e.dataset.name) }`);
  t.check("volume (greyed out until a sound is chosen), Browse audio file…, None; then the playlist's sounds under its name", rows.top && rows.volDisabled && rows.heads.some(h => /PAT test ambience/i.test(h)) && rows.sounds.includes("Notify loop") && rows.sounds.includes("Dice loop"), JSON.stringify(rows));
  await t.g(`document.querySelector('.pat-amb-pick[data-src="sounds/dice.wav"]').click(); return true`); await t.sleep(1200);
  t.check("picking 'Dice loop' gives the active backdrop that ambience (volume 0.5 the first time)", JSON.stringify(await t.g(`return S.backdropAmbient()`)) === JSON.stringify({ src: "sounds/dice.wav", name: "Dice loop", volume: 0.5 }), JSON.stringify(await t.g(`return S.backdropAmbient()`)));
  await t.g(`const v = document.querySelector(".pat-amb-volume"); v.value = 80; v.dispatchEvent(new Event("change", { bubbles: true })); return true`); await t.sleep(1200);
  t.check("the volume slider sets its volume (applied when let go)", (await t.g(`return S.backdropAmbient()?.volume`)) === 0.8);
  await t.g(`const i = document.querySelector('.pat-fx-menu[data-fx-kind="ambience"] .pat-menu-search'); i.focus(); return true`);
  await t.gm.type("noti"); await t.sleep(700);
  const hits = await t.g(`return [...document.querySelectorAll('.pat-fx-menu[data-fx-kind="ambience"] .pat-search-results .pat-amb-pick')].map(e => e.dataset.name)`);
  t.check("searching 'noti' finds Notify loop only", JSON.stringify(hits) === JSON.stringify(["Notify loop"]), JSON.stringify(hits));
  await t.gm.key("Escape"); await t.sleep(300);
  await t.g(`document.querySelector(".pat-amb-none")?.click(); return true`); await t.sleep(1200);
  t.check("None removes it (and the thumbnail's speaker)", !(await t.g(`return S.backdropAmbient()`)) && !(await t.g(`return !!document.querySelector(".pat-bd-ambient")`)));
  await t.g(`await S.setActiveBackdrop(null); return true`); await t.sleep(1000);
  t.check("with no active backdrop the Ambience button is greyed out", await t.g(`return document.querySelector('.pat-fx-menu[data-fx-kind="ambience"] .pat-fx-toggle').disabled`));
  await cleanup(t, pl);
});

test(["PAT-90", "PAT-91"], "playback: silent while Stopped; Live plays it on every screen and fades the map's ambient sounds down; a new sound crossfades; silenced or Hide stops it and brings the map back", async t => {
  const { pl } = await setup(t);
  t.check("Stopped: nobody hears it", !(await amb(t.gm)).src && !(await amb(t.pl)).src);
  await t.g(`await S.showStage(); return true`);
  const g = await until(t, () => amb(t.gm), a => a.playing), p = await until(t, () => amb(t.pl), a => a.playing);
  t.check("Live: the GM and the player hear 'Notify loop' at its volume", g.src === "sounds/notify.wav" && g.playing && p.src === "sounds/notify.wav" && p.playing && p.volume === 0.6, JSON.stringify({ g, p }));
  t.check("…and the map's own ambient sounds fade down (Foundry's Ambient channel to 0) on both", g.ducked && p.ducked && (await until(t, () => amb(t.pl), a => a.mapChannel === 0)).mapChannel === 0, JSON.stringify(await amb(t.pl)));
  t.check("…while its own channel stays at Foundry's Ambient volume", Math.abs(p.channel - await t.p(`return game.settings.get("core", "globalAmbientVolume")`)) < 0.01, JSON.stringify(p));
  await t.g(`await S.setBackdropAmbient({ src: "sounds/dice.wav", name: "Dice loop", volume: 0.6 }); return true`);
  t.check("a new sound: the player's screen changes over to it", (await until(t, () => amb(t.pl), a => a.src === "sounds/dice.wav" && a.playing)).src === "sounds/dice.wav");
  await t.g(`await S.toggleBackdropAmbientOff(St.getState().activeBackdrop); return true`);
  const off = await until(t, () => amb(t.pl), a => !a.src && !a.ducked);
  t.check("silenced: nobody hears it, and the map's sounds come back", !off.src && !off.ducked && (await until(t, () => amb(t.pl), a => a.mapChannel > 0)).mapChannel > 0, JSON.stringify(off));
  await t.g(`await S.toggleBackdropAmbientOff(St.getState().activeBackdrop); return true`);
  await until(t, () => amb(t.pl), a => a.playing);
  await t.g(`await S.hideStage(); return true`);
  t.check("Hide stage: it fades out on every screen", !(await until(t, () => amb(t.pl), a => !a.src)).src && !(await until(t, () => amb(t.gm), a => !a.src)).src);
  await cleanup(t, pl);
});

test(["PAT-90", "PAT-35e", "PAT-75a"], "Freeze keeps the live ambience for players until Go live; Sneak Peek: the GM alone hears it; a player can switch it off for themselves", async t => {
  const { pl, bd } = await setup(t);
  await t.g(`await S.showStage(); return true`);
  await until(t, () => amb(t.pl), a => a.playing);
  await t.g(`await S.pauseStage(); const b2 = await S.addBackdrop("pat-test-art/bd-wide.png", { show: true }); await S.setBackdropAmbient({ src: "sounds/dice.wav", name: "Dice loop", volume: 0.6 }); return true`);
  await t.sleep(2500);
  t.check("Frozen, a new backdrop with another sound queued: players keep hearing the live one", (await amb(t.pl)).src === "sounds/notify.wav", JSON.stringify(await amb(t.pl)));
  await t.g(`await S.showStage(); return true`);
  t.check("Go live: the new backdrop's sound comes in", (await until(t, () => amb(t.pl), a => a.src === "sounds/dice.wav")).src === "sounds/dice.wav");
  await t.g(`await S.hideStage(); return true`);
  await until(t, () => amb(t.gm), a => !a.src);
  await t.g(`R.setPreview(true); return true`);
  t.check("Sneak Peek while Stopped: the GM hears it…", (await until(t, () => amb(t.gm), a => a.playing)).playing);
  t.check("…the player doesn't", !(await amb(t.pl)).src);
  await t.g(`R.setPreview(false); await S.showStage(); return true`);
  await until(t, () => amb(t.pl), a => a.playing);
  await t.p(`await game.settings.set("puppet-art-theater", "backdropAmbience", false); return true`);
  t.check("a player switches 'Backdrop sound on this screen' off: silence for them…", !(await until(t, () => amb(t.pl), a => !a.src)).src);
  t.check("…the GM still hears it", (await amb(t.gm)).playing);
  await t.p(`await game.settings.set("puppet-art-theater", "backdropAmbience", true); return true`);
  t.check("…switched back on, it plays again", (await until(t, () => amb(t.pl), a => a.playing)).playing);
  await cleanup(t, pl);
});

test(["PAT-90", "STG-02", "STG-08"], "ambience is saved with its backdrop in a stage; a stage saved without it still reads as unchanged", async t => {
  const { pl } = await setup(t, { ambient: false });
  await t.g(`${ST} await ST.saveCurrent(); await ST.settled(); return true`); await t.sleep(800);
  t.check("(saved with no ambience: no unsaved changes)", !(await t.g(`${ST} return ST.hasRehearsal(St.getState())`)));
  await t.g(`await S.setBackdropAmbient({ src: "sounds/notify.wav", name: "Notify loop", volume: 0.6 }); return true`); await t.sleep(800);
  t.check("adding ambience is an unsaved change", await t.g(`${ST} return ST.hasRehearsal(St.getState())`));
  await t.g(`await S.setBackdropAmbient(null); return true`); await t.sleep(800);
  t.check("removing it again: back to unchanged (nothing left behind)", !(await t.g(`${ST} return ST.hasRehearsal(St.getState())`)));
  await t.g(`await S.setBackdropAmbient({ src: "sounds/notify.wav", name: "Notify loop", volume: 0.6 }); ${ST} await ST.saveCurrent(); await ST.settled(); const name = ST.currentStage().name;
    await ST.newStage(); await ST.settled(); await ST.switchTo(ST.stageByName(name).id, { live: false }); await ST.settled(); return true`); await t.sleep(1200);
  t.check("saved, another stage loaded, then this one again: the backdrop still has its ambience", (await t.g(`return S.backdropAmbient()?.src`)) === "sounds/notify.wav");
  await cleanup(t, pl);
});

test(["PAT-93", "PAT-91", "PAT-67d"], "Thunderstorm's thunder: Sound on by default (submenu and row speaker); each strike plays a thunder that fits its distance, the same file, pitch and start on every screen, varied; Sound off stops it and is saved; the player's opt-out; Fireflies in Creatures", async t => {
  const { pl } = await setup(t, { ambient: false });
  await t.g(`await S.showStage(); await S.toggleBackdropFx("thunder", 3); return true`); await t.sleep(1500);
  // the submenu and the row
  const f = await rect(t.gm, `.pat-fx-menu[data-fx-kind="filters"] .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(600);
  const ui = await t.g(`const r = document.querySelector('.pat-fx-menu[data-fx-kind="filters"] .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="thunder"]').closest(".pat-fx-row");
    const list = document.querySelector('.pat-fx-menu[data-fx-kind="filters"] .pat-fx-list'); let grp = "", creatures = [];
    for ( const c of list.children ) { if ( c.classList.contains("pat-fx-sep") ) grp = c.textContent.trim(); else if ( (grp === "Creatures") && c.querySelector(".pat-fx-item") ) creatures.push(c.querySelector(".pat-fx-item").dataset.fx); }
    return { sub: [...r.querySelectorAll(".pat-fx-sub button")].map(b => b.textContent.trim()), speaker: !!r.querySelector(".pat-fx-snd.fa-volume-high"), creatures }`);
  t.check("its submenu ends with 'Sound on' (on by default), and the row shows a speaker", ui.sub.at(-1) === "Sound on" && ui.speaker, JSON.stringify(ui));
  t.check("Fireflies is in the Creatures group (after Birds, Butterflies, Fairies)", JSON.stringify(ui.creatures) === JSON.stringify(["birds", "butterflies", "fairies", "fireflies"]), JSON.stringify(ui.creatures));
  await t.gm.key("Escape"); await t.sleep(300);
  // strikes: thunder on both screens, the same, fitting their distance, varied
  const FILES = { close: ["close-clap", "close-big-clap", "close-strike"], middle: ["middle-loud", "middle-loud-2"], distant: ["distant-peals"] };
  const seen = { gm: new Map(), pl: new Map() };
  const end = Date.now() + 30000;
  while ( Date.now() < end && Math.min(seen.gm.size, seen.pl.size) < 3 ) {
    await t.sleep(700);
    for ( const [who, page] of [["gm", t.gm], ["pl", t.pl]] ) {
      const th = await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.find(l => l.key.startsWith("thunder@") && !l.leaving)?.info?.lastThunder ?? null`);
      const shot = (await amb(page)).lastShot;
      if ( th && shot ) seen[who].set(`${shot.src}|${shot.rate}|${shot.offset}`, th);
    }
  }
  const gmKeys = [...seen.gm.keys()], plKeys = [...seen.pl.keys()];
  t.check("several strikes played thunder on both screens", gmKeys.length >= 2 && plKeys.length >= 2, JSON.stringify({ gmKeys, plKeys }));
  t.check("…the player heard the same thunders as the GM (file, pitch and start)", gmKeys.length && gmKeys.filter(k => plKeys.includes(k)).length >= Math.min(gmKeys.length, plKeys.length) - 1, JSON.stringify({ gmKeys, plKeys }));
  const fits = [...seen.gm.values()].every(th => FILES[th.dist]?.some(n => th.src.endsWith(`/${n}.mp3`)) && ((th.dist === "distant") ? (th.rate >= 0.85 && th.rate <= 1.0) : (th.rate >= 0.94 && th.rate <= 1.08)));
  t.check("…each from its distance's files, at a pitch in its range (distant a touch lower)", fits, JSON.stringify([...seen.gm.values()]));
  t.check("…varied: not every thunder at the same pitch", new Set([...seen.gm.values()].map(th => th.rate.toFixed(3))).size >= 2);
  t.check("while its sound is on, the map's own ambient sounds are faded down", (await amb(t.pl)).filterSound && (await amb(t.pl)).ducked);
  // Sound off: saved, silent, the map back
  await t.g(`await S.toggleBackdropFxSound("thunder"); return true`); await t.sleep(1500);
  t.check("Sound off is saved with the backdrop", JSON.stringify(await t.g(`return S.backdropFxSoundOff()`)) === JSON.stringify({ thunder: true }));
  const before = (await amb(t.pl)).lastShot?.at;
  await t.sleep(12000);
  const after = await amb(t.pl);
  t.check("…no more thunder (the storm still flashes), and the map's sounds come back", after.lastShot?.at === before && !after.filterSound && !after.ducked, JSON.stringify(after));
  // the player's opt-out
  await t.g(`await S.toggleBackdropFxSound("thunder"); return true`);
  await t.p(`await game.settings.set("puppet-art-theater", "backdropAmbience", false); return true`); await t.sleep(1000);
  const b2 = (await amb(t.pl)).lastShot?.at;
  await t.sleep(12000);
  t.check("a player with 'Backdrop sound on this screen' off hears no thunder", (await amb(t.pl)).lastShot?.at === b2);
  await t.p(`await game.settings.set("puppet-art-theater", "backdropAmbience", true); return true`);
  await cleanup(t, pl);
});
