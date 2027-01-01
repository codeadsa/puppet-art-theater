// PAT-66b: while a backdrop fully covers a live stage, the map underneath isn't drawn (it keeps running).
import { test, suite } from "../lib/harness.mjs";
suite("fb-map-pause");

const BD = "pat-test-art/bd-169.png";
const drawn = async (t, page = t.gm) => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().mapDrawn`));

test(["PAT-66b"], "a backdrop fully over a live stage: the map stops being drawn on every screen but keeps running; drawn again as the backdrop leaves; Sneak Peek and Stopped keep it drawn", async t => {
  await t.set("activateOnFirst", false);
  try {
    t.check("(Stopped, no backdrop: the map is drawn)", await drawn(t));
    const id = await t.g(`const id = await S.addBackdrop(${JSON.stringify(BD)}); await S.setActiveBackdrop(id); return id`);
    await t.g(`R.setPreview(true); return true`); await t.sleep(2500);
    t.check("Sneak Peek with a backdrop: the map is still drawn (it shows through the faded stage)", await drawn(t));
    await t.g(`R.setPreview(false); await S.showStage(); return true`);
    const paused = await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === false`, 6000);
    t.check("live, once the backdrop has arrived: the GM's map isn't drawn", paused);
    t.check("…nor the player's", await t.waitFor(t.pl, `return R.stageSnapshot().mapDrawn === false`, 6000));
    t.check("…but the map keeps running (its ticker is going)", await t.g(`return !!canvas.app.ticker.started`));
    const moved = await t.g(`const tok = canvas.scene.tokens.contents[0]; if ( !tok ) return null; const x = tok.x; await tok.update({ x: x + canvas.grid.size }, { animate: false }); const ok = canvas.scene.tokens.get(tok.id).x === x + canvas.grid.size; await tok.update({ x }, { animate: false }); return ok`);
    if ( moved === null ) t.info("no token on the scene to move"); else t.check("…a token can still be moved underneath", moved);
    await t.g(`await S.setActiveBackdrop(null); return true`);
    t.check("the backdrop leaves: the map is drawn again at once (as it starts fading)", await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === true`, 700));
    t.check("…on the player's screen too", await t.waitFor(t.pl, `return R.stageSnapshot().mapDrawn === true`, 2000));
    await t.g(`await S.setActiveBackdrop(${JSON.stringify(id)}); return true`);
    await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === false`, 6000);
    await t.g(`await S.hideStage(); return true`);
    t.check("stopping the stage: the map is drawn again", await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === true`, 3000));
  } finally {
    await t.g(`R.setPreview(false); if ( canvas.stage ) canvas.stage.renderable = true; return true`);
    await t.p(`if ( canvas.stage ) canvas.stage.renderable = true; return true`).catch(() => {});
  }
});

test(["PAT-66b"], "a new scene while the map is paused: it's drawn again; a map another module switched off is left alone", async t => {
  await t.set("activateOnFirst", false);
  try {
    const other = await t.g(`return game.scenes.find(s => !s.active)?.id ?? null`);
    const id = await t.g(`const id = await S.addBackdrop(${JSON.stringify(BD)}); await S.setActiveBackdrop(id); await S.showStage(); return id`);
    t.check("(paused under the backdrop)", await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === false`, 6000));
    if ( other ) {
      await t.g(`await game.scenes.get(${JSON.stringify(other)}).view(); return true`);
      await t.waitFor(t.gm, `return canvas.scene?.id === ${JSON.stringify(other)} && canvas.ready`, 15000);
      t.check("on the new scene the backdrop still covers it: paused again", await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === false`, 6000));
      await t.g(`await S.setActiveBackdrop(null); return true`);
      t.check("…and clearing the backdrop draws the new scene (nothing left over from the old one)", await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === true && canvas.stage.renderable === true`, 3000));
    } else {
      t.info("only one scene in the world: the scene change isn't checked");
      await t.g(`await S.setActiveBackdrop(null); return true`); await t.waitFor(t.gm, `return R.stageSnapshot().mapDrawn === true`, 3000);
    }
    // Another module has switched the map's drawing off itself: PAT leaves it alone, before and after a backdrop.
    await t.g(`canvas.stage.renderable = false; return true`);
    await t.g(`await S.setActiveBackdrop(${JSON.stringify(id)}); return true`); await t.sleep(2500);
    await t.g(`await S.setActiveBackdrop(null); return true`); await t.sleep(1500);
    t.check("switched off by someone else: still off after a backdrop came and went (PAT doesn't switch it back on)", (await t.g(`return canvas.stage.renderable`)) === false);
  } finally {
    await t.g(`canvas.stage.renderable = true; const def = game.scenes.get("NUEDEFAULTSCENE0") ?? game.scenes.find(s => s.active); if ( def && canvas.scene?.id !== def.id ) await def.view(); return true`);
  }
});
