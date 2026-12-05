// EMBERWAKE — main.js
// One job: boot the game and run the loop. Wires input, world, render
// and audio together, owns the screen-state transitions (title / play /
// dock / victory / gameover) and the choice answers, and applies ?shot=
// staging for screenshots. Fixed-step simulation (1/60 s) so the game
// plays the same everywhere.

import { VIEW_W, VIEW_H, SEED_DEFAULT } from './config.js';
import { createGame, updateGame, nearestWorld, nearStation, buyUpgrade, sellAll, refuel, distressCall, answerAnomaly, answerBeacon, endRun } from './world.js';
import { createInput, wasPressed, endFrame, readControls } from './input.js';
import { drawGame, makeCamera } from './render.js';
import { createAudio, unlockAudio, playScanPing, playDiscovery, playCoin, playAlarm, playThud, playVictory, setThrustHum, toggleMute } from './audio.js';
import { applyShot, shotFromUrl } from './shots.js';
import { logAdd } from './log.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const statusEl = document.getElementById('status');
function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

const seed = SEED_DEFAULT;
let game = createGame(seed);
const input = createInput(canvas);
const audio = createAudio();

// Automation handle for play-testing (local scorer + autopilot): the
// live game object, read-only for tests. The game itself never reads it.
window.__emberGame = game;

const shotName = shotFromUrl();
let staged = null;
if (shotName) {
  staged = applyShot(game, shotName);
  announce(`Emberwake staged screenshot: ${staged}`);
}

// Freeze staged shots: render the same frame forever so a screenshot
// catches exactly the staged state, never a drifting ship.
const frozen = staged !== null;

function startRun() {
  const fresh = createGame(seed);
  game.screen = fresh.screen;
  Object.assign(game, fresh);
  window.__emberGame = game;
  if (staged) applyShot(game, staged);
  announce('SS Emberwake launched. Salvage the Pale Reach.');
}

function handlePresses() {
  const cam = makeCamera(game);
  if (wasPressed(input, 'Enter')) {
    unlockAudio(audio);
    if (game.screen === 'title' || game.screen === 'victory' || game.screen === 'gameover') {
      startRun();
      game.screen = 'play';
      playCoin(audio);
    }
  }
  if (wasPressed(input, 'm') || wasPressed(input, 'M')) {
    const muted = toggleMute(audio);
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  // A waiting choice eats keys 1 and 2 before anything else does.
  if (game.choiceOpen) {
    if (wasPressed(input, '1')) {
      const line = game.choiceOpen.kind === 'anomaly' ? answerAnomaly(game, '1') : answerBeacon(game, '1');
      if (line) { playDiscovery(audio); announce(line); }
    }
    if (wasPressed(input, '2')) {
      const line = game.choiceOpen.kind === 'anomaly' ? answerAnomaly(game, '2') : answerBeacon(game, '2');
      if (line) { playDiscovery(audio); announce(line); }
    }
    return;
  }
  if (game.screen !== 'play' && game.screen !== 'dock') return;
  if (wasPressed(input, 'e') || wasPressed(input, 'E')) {
    if (nearStation(game) && !game.docked && game.screen === 'play') {
      game.docked = true;
      game.screen = 'dock';
      playCoin(audio);
      announce('Docked at Lantern Dock. Buy upgrades, refuel, sell cargo.');
    } else if (game.screen === 'dock') {
      game.docked = false;
      game.screen = 'play';
      playCoin(audio);
      announce('Undocked. Fly safe.');
    }
  }
  if (game.screen === 'dock') {
    for (const key of ['1', '2', '3', '4', '5']) {
      if (wasPressed(input, key)) {
        const msg = buyUpgrade(game, key);
        if (msg) { playCoin(audio); announce(msg); }
      }
    }
    if (wasPressed(input, 'f') || wasPressed(input, 'F')) {
      const msg = refuel(game, false);
      if (msg) { playCoin(audio); announce(msg); }
    }
    if (wasPressed(input, 'g') || wasPressed(input, 'G')) {
      const msg = refuel(game, true);
      if (msg) { playCoin(audio); announce(msg); }
    }
    if (wasPressed(input, 'q') || wasPressed(input, 'Q')) {
      const earned = sellAll(game);
      if (earned > 0) { playCoin(audio); announce(`Sold cargo for ${earned} cr.`); }
      else announce('Nothing to sell.');
    }
  }
  if (game.screen === 'play' && (wasPressed(input, 'r') || wasPressed(input, 'R'))) {
    const msg = distressCall(game);
    if (msg) { playCoin(audio); announce(msg); }
  }
}

// One fixed step of the sim, with mouse coordinates in world space.
function stepGame(keys, dt) {
  const cam = makeCamera(game);
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / Math.max(1, rect.width);
  const scaleY = canvas.height / Math.max(1, rect.height);
  const worldKeys = { ...keys };
  if (keys.mouseX !== null && keys.mouseX !== undefined) {
    worldKeys.mouseX = cam.x + keys.mouseX / scaleX;
    worldKeys.mouseY = cam.y + keys.mouseY / scaleY;
  }
  const before = game.screen;
  const wasScanning = game.scanTarget !== null;
  const flashBefore = game.scanDoneFlash;
  updateGame(game, worldKeys, dt);
  if (!wasScanning && game.scanTarget) playScanPing(audio);
  // Discovery chime fires once, on the frame the scan actually completes:
  // completeScan sets the flash to 1.6, so a rise past the old value is
  // the completion edge, never the decay.
  if (game.scanDoneFlash > flashBefore && game.scanDoneFlash > 1.5) playDiscovery(audio);
  if (game.flareActive) playAlarm(audio);
  if (game.screen === 'victory' && before !== 'victory') playVictory(audio);
  if (game.screen === 'gameover' && before !== 'gameover') playThud(audio);
  setThrustHum(audio, game.ship.thrusting);
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handlePresses();
  if (!frozen && (game.screen === 'play' || game.screen === 'dock')) {
    acc += dt;
    const keys = readControls(input);
    while (acc >= 1 / 60) {
      stepGame(keys, 1 / 60);
      acc -= 1 / 60;
    }
  }
  drawGame(ctx, game);
  endFrame(input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
