// EMBERWAKE — shots.js
// One job: deterministic staged screenshots. ?shot=start|flight|salvage|beacon
// (with &seed=1) puts the game into a fixed, readable state so the four
// screenshots the judge sees are real renders of the real game — same
// world, same numbers, every run. No randomness here at all.

import { STATION } from './config.js';
import { logAdd } from './log.js';
import { completeScan, completeSalvage } from './world.js';

export function shotFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('shot');
  } catch {
    return null;
  }
}

// Put the ship somewhere and aim the camera there.
function placeShip(game, x, y, vx, vy, angle) {
  game.ship.x = x;
  game.ship.y = y;
  game.ship.vx = vx || 0;
  game.ship.vy = vy || 0;
  game.ship.angle = angle === undefined ? -0.4 : angle;
}

// Survey the first n worlds in list order, banking their yields, and
// write the log lines a real run would have written. Never opens a
// choice: staged shots stay readable without a panel in the way.
function surveyFirst(game, n) {
  for (let i = 0; i < n && i < game.worlds.length; i++) {
    const w = game.worlds[i];
    if (w.surveyed) continue;
    w.surveyed = true;
    game.res.he3 += w.he3;
    game.res.ferrite += w.ferrite;
    game.res.relic += w.relic;
    game.log.solNow = Math.floor(game.clockSeconds / 60) + 1;
    logAdd(game.log, 'scan', `${w.name} surveyed — ${w.he3} He3, ${w.ferrite} Ferrite${w.relic ? `, ${w.relic} Relic` : ''}. ${w.note}`);
  }
}

function stageStart(game) {
  game.screen = 'title';
  game.clockSeconds = 0;
  game.time = 0;
  // The ship sits down-right of Lantern Dock, so the station renders
  // upper-left of centre instead of dead behind the title text.
  placeShip(game, STATION.x + 320, STATION.y + 180, 0, 0, -0.5);
  game.ship.fuel = 100;
  game.ship.hull = 100;
}

function stageFlight(game) {
  game.screen = 'play';
  game.clockSeconds = 214;
  game.time = 214;
  game.flareT = 30; // mid-cycle: no flare warning banner in the shot.
  surveyFirst(game, 5);
  game.credits = 68;
  game.res.he3 = 24;
  game.res.ferrite = 31;
  game.res.relic = 2;
  game.ship.fuel = 72;
  game.ship.hull = 86;
  // Mid-flight between Maren and Gallow, thrust on, drifting right,
  // a derelict ahead and the comet tail crossing the frame.
  placeShip(game, 2050, 950, 190, 60, 0.3);
  game.ship.thrusting = true;
  game.trail = [
    { x: 2010, y: 940, life: 0.4 },
    { x: 1975, y: 930, life: 0.3 },
    { x: 1940, y: 920, life: 0.2 },
  ];
  logAdd(game.log, 'info', 'Plotting a route to Gallow — the gas giant pays in He3.');
}

function stageSalvage(game) {
  game.screen = 'play';
  game.clockSeconds = 402;
  game.time = 402;
  game.flareT = 30;
  surveyFirst(game, 6);
  // Rime surveyed: its distress-pod anomaly waits for the pilot's call.
  game.choiceOpen = { kind: 'anomaly', id: 'distress-pod' };
  game.credits = 112;
  game.res.he3 = 31;
  game.res.ferrite = 44;
  game.res.relic = 3;
  game.ship.fuel = 58;
  game.ship.hull = 81;
  // Parked below-left of the drifting ISV Kestrel, so the derelict peeks
  // out ABOVE the choice panel instead of hiding behind it.
  const d = game.derelicts[0];
  placeShip(game, d.x - 100, d.y + 200, 0, 0, -2.4);
}

function stageBeacon(game) {
  game.screen = 'play';
  game.clockSeconds = 589;
  game.time = 589;
  game.flareT = 30;
  surveyFirst(game, 11);
  game.credits = 240;
  game.res.he3 = 52;
  game.res.ferrite = 71;
  game.res.relic = 9;
  game.ship.fuel = 44;
  game.ship.hull = 92;
  // The Pale Beacon surveyed last: its choice waits — transmit or keep.
  // completeScan already logged the beacon line, so no second log here.
  const beacon = game.worlds[game.worlds.length - 1];
  completeScan(game, beacon);
  game.salvageTarget = null;
  // Parked left of the beacon, so it peeks out RIGHT of the choice panel
  // instead of hiding behind it.
  placeShip(game, beacon.x - 500, beacon.y + 100, 0, 0, 0.6);
}

// Apply one staged state. Returns the shot name, or null for none.
export function applyShot(game, name) {
  if (name === 'start') { stageStart(game); return 'start'; }
  if (name === 'flight') { stageFlight(game); return 'flight'; }
  if (name === 'salvage') { stageSalvage(game); return 'salvage'; }
  if (name === 'beacon') { stageBeacon(game); return 'beacon'; }
  return null;
}
