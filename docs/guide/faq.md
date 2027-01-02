---
title: Questions and troubleshooting
nav_order: 14
---

# Questions and troubleshooting

---

## The stage

### I opened a puppet's eye, but players see nothing
The stage is probably **Stopped**. Opening an eye never puts the stage live; click **Go live ▶** in Backstage's bottom panel. Also check that puppets aren't hidden: the Hide menu then offers **Show puppets**, and Backstage writes *Puppets hidden* across the spots.

### A puppet appeared for players the moment I added it
That's the setting **Show newly added puppets when nobody is showing** (on by default): when no puppet on the stage is visible (an empty stage, or one whose puppets are all switched off), the puppets you add show and the stage goes live at once. To prepare in silence, **pause** the show while you work (players keep what they see), or switch the setting off.

### "Already on stage" when adding a second goblin
A puppet is identified by its actor plus its label. Give the second token a different name (Goblin 2), or type a different label for one of them in Backstage's right panel.

### The puppets are hidden behind my toolbar
Each player can lift the stage on their own screen with **Raise the stage on this screen** (in the module's settings). The stage moves as you drag the slider.

### Players' tokens are gone while a backdrop is up
That's on purpose: a backdrop covers the whole map. Players reach their tokens through the **Actor Lineup** at the top of the screen (click to select, double-click for the sheet, **T** to target). See [Actor Lineup](backdrops.md#the-actor-lineup).

## Faces and emotions

### No face was found in my picture
Stylised art, animals, masks and very small faces are often missed. Click **Mark face…** in Backstage's right panel and drag the three markers onto the eyes and mouth. See [Mark the face](faces-emotions.md#mark-the-face).

### The emotion didn't show
- Is the puppet's **emotion badge** greyed out? Then its emotions are switched off: click the badge.
- Did you click the emotion's **name** while the puppet was hidden? A name click is a 1×, which needs the puppet on screen; on a hidden puppet it keeps the emotion instead, and it plays when the puppet appears.

### The face model couldn't start
A notice says face features are off until you reload. Reload the page (F5). If it keeps happening, switch **Face features** off: everything else works without it.

## Backdrops, filters and sound

### A backdrop shows for me but not for a player
- Very large pictures (more than 4,096 px on a side) can't be drawn by some graphics cards. Use a smaller copy.
- Make sure the file is somewhere players can load it: in Foundry's Data folder, not on your own computer only.

### The Filters button is greyed out
Filters belong to a backdrop: show one first. With no backdrop, only one-time **Effects** play (over the map).

### Filters make my game slow
Filters run on each computer's graphics card. Use fewer at once; any player can switch them off for themselves with **Backdrop effects on this screen**.

### I hear no ambience or thunder
- Is the Ambience button's speaker crossed out? Then nothing is chosen, or the backdrop is silenced: click the small speaker on its thumbnail.
- Check Foundry's **Ambient** volume slider and the setting **Backdrop sound on this screen**.
- Browsers only play sound after a click on the page: click once anywhere in Foundry after loading.
- The stage has to be live (or in your Sneak Peek).

### My map's ambient sounds went quiet
While the stage has sound (ambience or a thunderstorm), the map's own ambient sounds fade down, and come back when it stops. Playlists aren't touched.

## Saved stages

### Where are my stages kept?
In a hidden, GM-only journal called *Puppet Art Theater: stages*, one page per stage. Export it (right-click → Export Data) to back them up.

### What does the \* after the stage name mean?
Unsaved changes (a *rehearsal*). Click **Save** to keep them or **Revert to saved** to drop them. Going live saves them too.

### I removed every puppet while live, and the stage's name changed
While live, removing puppets or backdrops never changes the saved stage: it branches into a sub-stage (*– removed (1)*), so the original is safe. See [Removing while live](stages.md#removing-while-live).

## Other modules

### Theatre Inserts
Puppet Art Theater replaces it; the two aren't designed to run together. Turn Theatre Inserts off.

### Token HUD modules
**Axeom HUD PF2e** and **pf2e-hud** get the module's buttons (Add to stage, Show emotion, Request spotlight) in their token menus. Their token-anchored parts are hidden while a backdrop is up.

## Reporting a problem

Open an issue on [GitHub](https://github.com/codeadsa/puppet-art-theater/issues) with your Foundry version, what you did, what you expected, and any red errors from the browser console (F12).
