// Who has the talk animation (PAT-50, 51, 51a): one puppet at a time. The GM holds a speaker
// with the talk toggle and can pass the talk temporarily by hovering another thumbnail. Not
// saved (§10): the GM sends the current speaker to everyone over the module socket.
import { MOD } from "./constants.js";
import { STAGE_HOOK, getState } from "./state.js";

export const SPEAKER_HOOK = `${MOD}.speakerChanged`;
const CHANNEL = `module.${MOD}`;

let held = null;     // GM: the held speaker (talk toggle)
let hover = null;    // GM: a temporary speaker while hovering a thumbnail
let remote = null;   // players: the speaker the GM sent
let last;            // the last speaker announced
// PAT-51c: players' own talk signals. Each player can rest the mouse on a puppet they own (through its actor or
// token) to show they're talking; these talk alongside the GM's one speaker (several at once).
const playerTalk = new Map();   // GM: user id -> puppet id
let remotePlayers = [];         // players: the players' speakers the GM sent
let lastPlayers = "";
let sentPlayerTalk = null;      // players: what this player last asked for
// PAT-35e, 51a: who was talking when the stage froze. They keep talking for everyone until Go live; talk changes made
// while frozen only show in the GM's Preview. The GM remembers it and sends it with every speaker message, so a
// player who reloads or joins while frozen sees the same speaker as everyone else.
let frozen = null;              // GM: the speakers at the freeze (null while not frozen)
let remoteFrozen = null;        // players: the frozen speakers the GM sent
let lastFrozen = "";
// PAT-65i: the GM can mute players' talk signals and/or their emotion changes for this session (until the GM's
// next reload; not saved). The GM's screen sends it to everyone, so players' screens stop offering them too.
const mutes = { talk: false, emotions: false, requests: false, cameos: false };   // cameos: PAT-95
export const MUTES_HOOK = `${MOD}.mutesChanged`;
export const playerMutes = () => ({ ...mutes });

/** GM: mute (or unmute) players' talk signals ("talk") or emotion changes ("emotions") for this session. */
export function setPlayerMute(kind, on) {
  if ( !game.user.isGM || !(kind in mutes) ) return;
  mutes[kind] = !!on;
  if ( (kind === "talk") && on ) playerTalk.clear();      // anyone signalling now stops
  game.socket.emit(CHANNEL, { type: "playerMutes", mutes });
  Hooks.callAll(MUTES_HOOK, playerMutes());
  announce();
}

const enabled = id => !!getState().puppets[id]?.eye;

export const heldSpeaker = () => held;
export const hoverSpeaker = () => hover;

/** The puppet with the talk animation right now (or null). Only enabled puppets can talk (PAT-51a). */
export function currentSpeaker() {
  if ( !game.user.isGM ) return remote;
  const id = hover ?? held;
  return (id && enabled(id)) ? id : null;
}

/** The puppets players are talking on right now (each player's own hover signal, PAT-51c). */
export function playerSpeakers() {
  if ( !game.user.isGM ) return remotePlayers;
  return [...new Set(playerTalk.values())].filter(id => enabled(id));
}

/** While frozen: the puppets that were talking when the stage froze (they keep talking on the live stage). Null while not frozen. */
export const frozenSpeakers = () => (game.user.isGM ? frozen : remoteFrozen);

/** What the GM tells everyone: the speaker, the players' speakers and the frozen speakers. */
const speakerMsg = () => ({ type: "speaker", id: currentSpeaker(), players: playerSpeakers(), frozen });

/** Whether this puppet has the talk animation: the GM's speaker or a player's. */
export const isSpeaking = id => !!id && ((currentSpeaker() === id) || playerSpeakers().includes(id));

/** Whether this user owns the puppet's actor or token (puppets from a plain picture belong to the GM only). */
export function ownsPuppet(id, user = game.user) {
  const p = getState().puppets[id];
  const uuid = p?.tokenUuid || p?.actorUuid;
  if ( !uuid || !user ) return false;
  const doc = fromUuidSync(uuid);
  const actor = doc?.actor ?? doc;
  return !!actor?.testUserPermission?.(user, "OWNER");
}

/** Tell everyone who's talking. `force` refreshes the GM's own view (e.g. the talk icon) even when the speaker is the same. */
function announce({ force = false } = {}) {
  const sp = currentSpeaker();
  const players = playerSpeakers();
  const key = players.join(",");
  const fKey = frozen ? frozen.join(",") : "";
  const changed = (sp !== last) || (key !== lastPlayers) || (fKey !== lastFrozen);
  if ( !changed && !force ) return;
  last = sp;
  lastPlayers = key;
  lastFrozen = fKey;
  if ( changed && game.user.isGM ) game.socket.emit(CHANNEL, speakerMsg());
  Hooks.callAll(SPEAKER_HOOK, sp);
}

/**
 * PAT-51c (players): this player rests the mouse on a puppet they own (id), or moves off it (null). The GM checks
 * the ownership and plays the talk animation on it for everyone.
 */
export function setPlayerTalk(id) {
  if ( game.user.isGM || (id === sentPlayerTalk) ) return;
  sentPlayerTalk = id;
  game.socket.emit(CHANNEL, { type: "playerTalk", id });
}

/** The talk toggle: hold this puppet as the speaker, or release it. */
export function toggleHeld(id) {
  if ( !game.user.isGM ) return;
  if ( !enabled(id) ) return ui.notifications.info(game.i18n.localize("PAT.Notice.TalkNeedsEnabled"));
  // A click on the talk icon takes over from any hover talk: on = held, off = stops at once (PAT-51a).
  hover = null;
  held = held === id ? null : id;
  announce({ force: true });
}

/** Hold this puppet as the speaker (no toggling); used by the quick show-and-talk (PAT-51b). */
export function holdSpeaker(id) {
  if ( !game.user.isGM || !enabled(id) ) return;
  hover = null;
  held = id;
  announce({ force: true });
}

/** Hover hand-off: a temporary speaker while the mouse rests on a thumbnail (null when it leaves). */
export function setHover(id) {
  if ( !game.user.isGM ) return;
  hover = id && enabled(id) ? id : null;
  announce();
}

export function registerSpeaking() {
  game.socket.on(CHANNEL, (msg, userId) => {
    // A player who just loaded asks who is talking (the speaker isn't saved); the active GM answers.
    if ( msg?.type === "askSpeaker" ) {
      if ( game.user.isGM && (game.users.activeGM === game.user) ) {
        game.socket.emit(CHANNEL, speakerMsg());
        game.socket.emit(CHANNEL, { type: "playerMutes", mutes });
      }
      return;
    }
    if ( msg?.type === "playerMutes" ) {
      if ( game.user.isGM ) return;
      Object.assign(mutes, { talk: !!msg.mutes?.talk, emotions: !!msg.mutes?.emotions, requests: !!msg.mutes?.requests, cameos: !!msg.mutes?.cameos });
      Hooks.callAll(MUTES_HOOK, playerMutes());
      return;
    }
    // PAT-51c: a player's talk signal. Only for a puppet that player owns, and only while the setting allows it.
    if ( msg?.type === "playerTalk" ) {
      if ( !game.user.isGM || !userId ) return;
      const user = game.users.get(userId);
      const id = msg.id ?? null;
      const ok = !!id && game.settings.get(MOD, "playersHoverTalk") && !mutes.talk && enabled(id) && ownsPuppet(id, user);
      if ( ok ) playerTalk.set(userId, id); else playerTalk.delete(userId);
      announce();
      return;
    }
    if ( (msg?.type !== "speaker") || game.user.isGM ) return;
    remote = msg.id ?? null;
    remotePlayers = Array.isArray(msg.players) ? msg.players : [];
    remoteFrozen = Array.isArray(msg.frozen) ? msg.frozen : null;
    Hooks.callAll(SPEAKER_HOOK, remote);
  });
  // A player who leaves stops talking.
  Hooks.on("userConnected", (user, connected) => {
    if ( !game.user.isGM || connected ) return;
    if ( playerTalk.delete(user.id) ) announce();
  });
  // The hold ends when the puppet is disabled or removed (Hide stage doesn't end it, PAT-51).
  Hooks.on(STAGE_HOOK, s => {
    if ( !game.user.isGM ) return;
    // The freeze takes a note of who is talking now (before any change made while frozen); Go live clears it.
    if ( s.paused && !frozen ) frozen = [...new Set([currentSpeaker(), ...playerSpeakers()].filter(Boolean))];
    else if ( !s.paused ) frozen = null;
    if ( held && !s.puppets[held]?.eye ) held = null;
    if ( hover && !s.puppets[hover]?.eye ) hover = null;
    for ( const [user, id] of playerTalk ) if ( !s.puppets[id]?.eye ) playerTalk.delete(user);
    announce();
  });
  if ( !game.user.isGM ) game.socket.emit(CHANNEL, { type: "askSpeaker" });
}
