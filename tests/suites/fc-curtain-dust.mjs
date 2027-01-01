// PAT-71i: the module's curtain (the pinned default backdrop) starts with Dust motes until its Filters are chosen.
import { test, suite } from "../lib/harness.mjs";
suite("fc-curtain-dust");

const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stage.js");`;

test(["PAT-71i", "PAT-67"], "a new world's curtain shows Dust motes; the first change is kept; the Stage Manager's own default picture starts clean; a new saved stage starts like a new world", async t => {
  try {
    await t.g(`await St.commit(n => { n.defaultBackdropFx = null; n.defaultBackdropFxOff = false; }); return true`);   // as a new world starts
    const starter = await t.g(`${ST} return ST.backdropFx(St.getState(), ST.DEFAULT_BACKDROP_ID)`);
    t.check("the curtain, Filters not chosen yet: Dust motes at the middle degree", JSON.stringify(starter) === JSON.stringify({ dust: 2 }), JSON.stringify(starter));
    await t.g(`await S.setActiveBackdrop(S.DEFAULT_BACKDROP_ID); await S.showStage(); return true`);
    await t.sleep(2500);
    t.check("…and it plays on stage (GM and player)", await t.waitFor(t.gm, `return JSON.stringify(R.stageSnapshot().fx ?? "").includes("dust@2")`, 3000)
      && await t.waitFor(t.pl, `return JSON.stringify(R.stageSnapshot().fx ?? "").includes("dust@2")`, 3000));
    await t.g(`${ST} await ST.toggleBackdropFx("dust"); return true`);
    const after = await t.g(`return St.getState().defaultBackdropFx`);
    t.check("unticking Dust motes saves the choice: none", JSON.stringify(after) === "{}", JSON.stringify(after));
    t.check("…and it stays none (not the starter)", JSON.stringify(await t.g(`${ST} return ST.backdropFx(St.getState(), ST.DEFAULT_BACKDROP_ID)`)) === "{}");
    await t.g(`await St.commit(n => { n.defaultBackdropFx = null; }); return true`);
    await t.set("defaultBackdrop", "pat-test-art/bd-169.png");
    t.check("a default picture of the Stage Manager's own starts with no Filters", JSON.stringify(await t.g(`${ST} return ST.backdropFx(St.getState(), ST.DEFAULT_BACKDROP_ID)`)) === "{}");
    const snap = await t.g(`const { snapshotOf } = await import("/modules/puppet-art-theater/scripts/stages.js"); return snapshotOf(St.getState()).defaultBackdropFx`);
    t.check("a saved stage keeps 'not chosen yet' (so it loads like a new world)", snap === null, JSON.stringify(snap));
  } finally { await t.g(`await St.commit(n => { n.defaultBackdropFx = {}; }); return true`); }
});
