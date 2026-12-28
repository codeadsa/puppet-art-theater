// The emotion definitions (PAT-44): data/emotions.json, loaded once.
import { MOD } from "./constants.js";

let data = null;

export async function loadEmotions() {
  if ( data ) return data;
  try {
    const res = await fetch(`modules/${MOD}/data/emotions.json`);
    data = await res.json();
  } catch(err) {
    console.error(`${MOD} | Could not load data/emotions.json`, err);
    data = { plays: 3, emotions: [] };
  }
  return data;
}

export const emotionsData = () => data ?? { plays: 3, emotions: [] };
export const getEmotion = id => (id && data?.emotions.find(e => e.id === id)) || null;
export const emotionName = id => game.i18n.localize(`PAT.Emotion.${id}`);
