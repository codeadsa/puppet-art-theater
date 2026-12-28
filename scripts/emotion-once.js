// "1×" from the GM's controls (PAT-41b), with its three situations:
//  • the stage is paused: the 1× waits in the puppet's one emotion slot and plays when the stage resumes (PAT-35e);
//  • the puppet's emotion icon is off: the 1× waits too, and plays when the icon is turned on (PAT-41c);
//  • otherwise it plays now on every screen, and nothing is saved.
import { commit, getState } from "./state.js";
import { getEmotion } from "./emotions.js";
import { playPreviewOnce, sendEmotionOnce } from "./stage-renderer.js";

/**
 * @returns {Promise<"played"|"queued"|"staged"|"notOnScreen"|"missing">}
 *   queued: paused, will play on Resume · staged: icon off, will play when it's turned on ·
 *   notOnScreen: nothing to play it on (the caller may keep the emotion instead) · missing: no such puppet or emotion
 */
export async function playEmotionOnce(id, emotion) {
  const s = getState(), p = s.puppets[id];
  if ( !p || !getEmotion(emotion) ) return "missing";
  if ( s.paused ) {
    await commit(n => {
      const q = n.puppets[id];
      if ( !q ) return;
      // One slot per puppet: a 1× replaces a queued pin or stopwatch, and the puppet goes back to what it showed when paused.
      const live = n.live?.puppets?.[id];
      q.emotion = live?.emotion ?? ""; q.hold = live?.hold ?? 0; q.until = live?.until ?? null; q.played = live?.played ?? false;
      q.once = emotion;
    });
    playPreviewOnce(id, emotion);                          // the GM's Preview (if on) shows it at once; players see nothing
    return "queued";
  }
  if ( p.emotionOff ) {
    await commit(n => { if ( n.puppets[id] ) n.puppets[id].once = emotion; });
    return "staged";
  }
  return sendEmotionOnce(id, emotion) ? "played" : "notOnScreen";
}
