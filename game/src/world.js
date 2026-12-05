// EMBERWAKE — world.js
// One job: the simulation. Ship physics, the twelve worlds, scanning,
// salvage of the drifting derelicts, anomaly choices, contracts, the
// comet, the Lantern Dock economy, asteroids, solar flares, the mission
// clock, and the win / lose conditions. No drawing and no sound in here.

import {
  WORLD_W, WORLD_H, STAR, STATION, SHIP, SCAN, SALVAGE, CLOCK, FLARE,
  COMET, WORLDS, DERELICTS, UPGRADES, PRICES, REFUEL, DISTRESS,
  ASTEROID_COUNT, SCORE_WEIGHTS,
} from './config.js';
import { mulberry32, range } from './random.js';
import { createLog, logAdd } from './log.js';
import { resolveAnomalyChoice } from './anomalies.js';
import { checkContracts, contractsDoneCount } from './contracts.js';

export function surveyedCount(game) {
  let n = 0;
  for (const w of game.worlds) if (w.surveyed) n++;
  return n;
}

export function salvagedCount(game) {
  let n = 0;
  for (const d of game.derelicts) if (d.salvaged) n++;
  return n;
}

export function beaconFound(game) {
  return game.worlds[game.worlds.length - 1].surveyed;
}

export function scanRange(game) {
  return SCAN.baseRange * (1 + 0.45 * game.upgrades.scanner);
}

export function fuelMax(game) {
  return SHIP.fuelMax * (1 + 0.4 * game.upgrades.tank);
}

export function hullMax(game) {
  return SHIP.hullMax + 30 * game.upgrades.hull;
}

export function thrustPower(game) {
  return SHIP.accel * (1 + 0.25 * game.upgrades.engine);
}

export function scoreNow(game) {
  const s = surveyedCount(game);
  const res = game.res.he3 + game.res.ferrite + game.res.relic * SCORE_WEIGHTS.relicBonus;
  const timeBonus = Math.max(0, SCORE_WEIGHTS.timeParSeconds - Math.floor(game.clockSeconds));
  return s * SCORE_WEIGHTS.perWorld + res * SCORE_WEIGHTS.perResource + game.credits
    + salvagedCount(game) * SCORE_WEIGHTS.perDerelict
    + contractsDoneCount(game) * SCORE_WEIGHTS.perContract + timeBonus;
}

// Comet position at a given time: a fixed diagonal sweep that loops.
export function cometPosition(game) {
  const p = (game.time % COMET.periodSeconds) / COMET.periodSeconds;
  return { x: -200 + p * (WORLD_W + 400), y: 300 + p * (WORLD_H - 600) };
}

// Distance from a point to the comet's tail segment (head back 420 px).
export function cometTailDistance(game, x, y) {
  const head = cometPosition(game);
  const dir = { x: (WORLD_W + 400) / COMET.periodSeconds, y: (WORLD_H - 600) / COMET.periodSeconds };
  const len = Math.hypot(dir.x, dir.y);
  const ux = dir.x / len;
  const uy = dir.y / len;
  const tailX = head.x - ux * 420;
  const tailY = head.y - uy * 420;
  const dx = tailX - head.x;
  const dy = tailY - head.y;
  const segLenSq = dx * dx + dy * dy;
  let t = ((x - head.x) * dx + (y - head.y) * dy) / segLenSq;
  t = Math.max(0, Math.min(1, t));
  const px = head.x + t * dx;
  const py = head.y + t * dy;
  return Math.hypot(x - px, y - py);
}

// Build a fresh run. The seed fixes the asteroid field and the starfield.
export function createGame(seed) {
  const rng = mulberry32(seed);
  const worlds = WORLDS.map((def, i) => ({
    id: i, name: def.name, kind: def.kind,
    x: def.fx * WORLD_W, y: def.fy * WORLD_H, r: def.r,
    he3: def.he3, ferrite: def.ferrite, relic: def.relic,
    anomaly: def.anomaly, note: def.note, surveyed: false,
  }));
  const derelicts = DERELICTS.map((def) => ({
    name: def.name, x: def.fx * WORLD_W, y: def.fy * WORLD_H,
    vx: def.vx, vy: def.vy, credits: def.credits, relic: def.relic,
    note: def.note, salvaged: false,
  }));
  const asteroids = [];
  for (let i = 0; i < ASTEROID_COUNT; i++) {
    let x = range(rng, 120, WORLD_W - 120);
    let y = range(rng, 120, WORLD_H - 120);
    // Keep the launch lane and the station clear of rocks.
    if (Math.hypot(x - STATION.x, y - STATION.y) < 260) { x += 420; y += 160; }
    asteroids.push({
      x, y, r: range(rng, 10, 26),
      vx: range(rng, -14, 14), vy: range(rng, -10, 10),
      rot: rng() * 6.283, spin: range(rng, -0.4, 0.4), seed: rng(),
    });
  }
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 0.5 + rng() * 1.8, tw: rng() * 6.283 });
  }
  const nebulae = [];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: rng() * WORLD_W, y: rng() * WORLD_H, r: 260 + rng() * 420,
      hue: i % 3 === 0 ? 'violet' : i % 3 === 1 ? 'indigo' : 'ember',
    });
  }
  const game = {
    seed, rng,
    screen: 'title', // title | play | dock | victory | gameover
    time: 0, clockSeconds: 0, flareT: 30, flareWarned: false, flareActive: false,
    ship: {
      x: SHIP.startX, y: SHIP.startY, vx: 0, vy: 0, angle: -0.4,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax, thrusting: false, braking: false,
    },
    worlds, derelicts, asteroids, stars, nebulae,
    res: { he3: 0, ferrite: 0, relic: 0 },
    credits: 25, upgrades: { tank: 0, scanner: 0, engine: 0, hull: 0, scoop: 0 },
    scanTarget: null, scanProgress: 0, scanDoneFlash: 0,
    salvageTarget: null, salvageProgress: 0, scoopFlash: 0,
    docked: false, distressUsed: false, strandedT: 0, hitCooldown: 0,
    choiceOpen: null, // { kind: 'anomaly' | 'beacon', id } while a choice waits
    anomaliesAnswered: {}, contractsDone: {},
    trail: [], // engine exhaust particles, newest first
    endReason: '', endStats: null,
    log: createLog(),
  };
  game.log.solNow = 0;
  logAdd(game.log, 'info', 'SS Emberwake launched from Lantern Dock. Salvage the Pale Reach.');
  logAdd(game.log, 'info', '12 worlds to chart, 3 derelicts adrift. The Pale Beacon waits at the far edge.');
  return game;
}

// Nearest world to the ship, with distance.
export function nearestWorld(game) {
  let best = null;
  let bestD = Infinity;
  for (const w of game.worlds) {
    const d = Math.hypot(w.x - game.ship.x, w.y - game.ship.y) - w.r;
    if (d < bestD) { bestD = d; best = w; }
  }
  return { world: best, dist: bestD };
}

export function nearestDerelict(game) {
  let best = null;
  let bestD = Infinity;
  for (const d of game.derelicts) {
    if (d.salvaged) continue;
    const dist = Math.hypot(d.x - game.ship.x, d.y - game.ship.y);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return { derelict: best, dist: bestD };
}

export function nearStation(game) {
  return Math.hypot(game.ship.x - STATION.x, game.ship.y - STATION.y) < STATION.r + 110;
}

// Pay out any contracts that just finished, and log them.
function payContracts(game) {
  const paid = checkContracts(game);
  for (const c of paid) {
    game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
    logAdd(game.log, 'coin', `Contract done: ${c.name} — +${c.bonus} cr.`);
  }
}

// Finish a scan: bank the yield, write the log, maybe open a choice.
export function completeScan(game, world) {
  world.surveyed = true;
  const scoop = game.upgrades.scoop;
  const he3 = world.he3 + (scoop > 0 ? 2 * scoop : 0);
  game.res.he3 += he3;
  game.res.ferrite += world.ferrite;
  game.res.relic += world.relic;
  game.scanProgress = 0;
  game.scanDoneFlash = 1.6;
  game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
  const parts = [];
  if (he3) parts.push(`${he3} He3`);
  if (world.ferrite) parts.push(`${world.ferrite} Ferrite`);
  if (world.relic) parts.push(`${world.relic} Relic`);
  logAdd(game.log, 'scan', `${world.name} surveyed — ${parts.join(', ') || 'no yield'}. ${world.note}`);
  payContracts(game);
  if (world.kind === 'beacon') {
    game.choiceOpen = { kind: 'beacon', id: 'beacon' };
    logAdd(game.log, 'scan', 'THE PALE BEACON answers. Its pulse carries a star chart home — or a secret worth keeping.');
    return;
  }
  if (world.anomaly && !game.anomaliesAnswered[world.anomaly]) {
    game.choiceOpen = { kind: 'anomaly', id: world.anomaly };
  }
  if (surveyedCount(game) >= game.worlds.length && !game.choiceOpen) {
    endRun(game, true, 'All 12 worlds surveyed. The Reach is charted.');
  }
}

// Finish a salvage: bank the yield, write the log.
export function completeSalvage(game, derelict) {
  derelict.salvaged = true;
  game.credits += derelict.credits;
  game.res.relic += derelict.relic;
  game.salvageProgress = 0;
  game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
  logAdd(game.log, 'scan', `${derelict.name} salvaged — +${derelict.credits} cr, +${derelict.relic} Relic. ${derelict.note}`);
  payContracts(game);
}

// Answer the open anomaly choice (key '1' or '2').
export function answerAnomaly(game, key) {
  if (!game.choiceOpen || game.choiceOpen.kind !== 'anomaly') return null;
  const line = resolveAnomalyChoice(game, game.choiceOpen.id, key);
  if (!line) return null;
  game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
  logAdd(game.log, 'scan', line);
  game.choiceOpen = null;
  payContracts(game);
  if (surveyedCount(game) >= game.worlds.length) {
    endRun(game, true, 'All 12 worlds surveyed. The Reach is charted.');
  }
  return line;
}

// Answer the beacon choice: '1' transmits the chart home (victory),
// '2' keeps the secret (+5 relics) and the run goes on.
export function answerBeacon(game, key) {
  if (!game.choiceOpen || game.choiceOpen.kind !== 'beacon') return null;
  if (key === '1') {
    game.choiceOpen = null;
    endRun(game, true, 'The Pale Beacon chart is home. The Reach is charted.');
    return 'Chart transmitted home.';
  }
  if (key === '2') {
    game.res.relic += 5;
    game.choiceOpen = null;
    game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
    logAdd(game.log, 'scan', 'The beacon secret kept — +5 Relics. Its pulse stays ours alone.');
    payContracts(game);
    if (surveyedCount(game) >= game.worlds.length) {
      endRun(game, true, 'All 12 worlds surveyed. The Reach is charted.');
    }
    return 'Secret kept.';
  }
  return null;
}

export function endRun(game, won, reason) {
  game.screen = won ? 'victory' : 'gameover';
  game.endReason = reason;
  game.endStats = {
    surveyed: surveyedCount(game),
    total: game.worlds.length,
    salvaged: salvagedCount(game),
    contracts: contractsDoneCount(game),
    sols: Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1,
    seconds: Math.floor(game.clockSeconds),
    he3: game.res.he3, ferrite: game.res.ferrite, relic: game.res.relic,
    credits: game.credits, score: scoreNow(game),
  };
}

// Sell everything at Lantern Dock prices. Returns credits earned.
export function sellAll(game) {
  const earned = game.res.he3 * PRICES.he3 + game.res.ferrite * PRICES.ferrite + game.res.relic * PRICES.relic;
  if (earned <= 0) return 0;
  game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
  logAdd(game.log, 'coin', `Sold cargo at Lantern Dock: +${earned} cr (He3 ${game.res.he3}, Ferrite ${game.res.ferrite}, Relic ${game.res.relic}).`);
  game.res.he3 = 0; game.res.ferrite = 0; game.res.relic = 0;
  game.credits += earned;
  payContracts(game);
  return earned;
}

// Buy one upgrade by its key ('1'..'5'). Returns a message for the log.
export function buyUpgrade(game, key) {
  const def = UPGRADES.find((u) => u.key === key);
  if (!def) return null;
  const owned = game.upgrades[def.id];
  if (owned >= def.max) return `${def.name} already maxed (${def.max}/3).`;
  const cost = def.cost * (owned + 1);
  if (game.credits < cost) return `Need ${cost} cr for ${def.name} — you hold ${game.credits} cr.`;
  game.credits -= cost;
  game.upgrades[def.id] = owned + 1;
  if (def.id === 'hull') game.ship.hull = Math.min(hullMax(game), game.ship.hull + 10);
  if (def.id === 'tank') game.ship.fuel = Math.min(fuelMax(game), game.ship.fuel + 20);
  game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
  logAdd(game.log, 'coin', `Bought ${def.name} (lvl ${owned + 1}/3) for ${cost} cr. ${def.desc}.`);
  return `Bought ${def.name}.`;
}

// Refuel at the dock: credits or raw He3, whichever the pilot picks.
export function refuel(game, withHe3) {
  const need = fuelMax(game) - game.ship.fuel;
  if (need < 1) return 'Tanks already full.';
  const chunk = Math.min(25, need);
  if (withHe3) {
    if (game.res.he3 < REFUEL.he3Per25) return `Need ${REFUEL.he3Per25} He3 to refine fuel.`;
    game.res.he3 -= REFUEL.he3Per25;
    game.ship.fuel = Math.min(fuelMax(game), game.ship.fuel + chunk);
    logAdd(game.log, 'coin', `Refined ${chunk} fuel from ${REFUEL.he3Per25} He3.`);
    return `+${chunk} fuel from He3.`;
  }
  if (game.credits < REFUEL.creditsPer25) return `Need ${REFUEL.creditsPer25} cr for fuel.`;
  game.credits -= REFUEL.creditsPer25;
  game.ship.fuel = Math.min(fuelMax(game), game.ship.fuel + chunk);
  logAdd(game.log, 'coin', `Bought ${chunk} fuel for ${REFUEL.creditsPer25} cr.`);
  return `+${chunk} fuel.`;
}

// The one rescue: burn He3 for emergency fuel when stranded.
export function distressCall(game) {
  if (game.distressUsed) return 'Distress beacon already used this run.';
  if (game.res.he3 < DISTRESS.he3Cost) return `Distress needs ${DISTRESS.he3Cost} He3 — you hold ${game.res.he3}.`;
  game.res.he3 -= DISTRESS.he3Cost;
  game.ship.fuel = DISTRESS.fuelGiven;
  game.distressUsed = true;
  game.strandedT = 0;
  logAdd(game.log, 'warn', `DISTRESS CALL answered: burned ${DISTRESS.he3Cost} He3 for ${DISTRESS.fuelGiven} emergency fuel. Once per run.`);
  return 'Rescue fuel received.';
}

// One simulation step. keys: {up,down,left,right,brake,scan,mouseX,mouseY,mouseDown}
// in world coordinates for the mouse. dt is seconds, clamped by the caller.
export function updateGame(game, keys, dt) {
  if (game.screen !== 'play' && game.screen !== 'dock') return;
  if (game.choiceOpen) return; // a choice waits: the run pauses for the decision
  game.time += dt;
  game.clockSeconds += dt;
  game.log.solNow = Math.floor(game.clockSeconds / CLOCK.secondsPerSol) + 1;
  const ship = game.ship;

  // Solar flare cycle: warn, then burn anything close to the star.
  game.flareT += dt;
  const cycle = game.flareT % FLARE.cycleSeconds;
  const wasActive = game.flareActive;
  game.flareActive = cycle >= FLARE.warnSeconds && cycle < FLARE.warnSeconds + FLARE.burnSeconds;
  if (!game.flareWarned && cycle >= 0 && cycle < FLARE.warnSeconds && game.flareT > 1) {
    game.flareWarned = true;
    logAdd(game.log, 'warn', 'SOLAR FLARE WARNING — Ember is about to spit fire. Keep your distance.');
  }
  if (cycle >= FLARE.warnSeconds + FLARE.burnSeconds) game.flareWarned = false;
  if (game.flareActive && !wasActive) logAdd(game.log, 'warn', 'SOLAR FLARE — hull taking heat near the star!');
  if (game.flareActive && !game.docked) {
    const dStar = Math.hypot(ship.x - STAR.x, ship.y - STAR.y);
    if (dStar < FLARE.reach) ship.hull -= FLARE.hurtPerSecond * dt;
  }

  // Thrust: keyboard (WASD / arrows) or hold the mouse toward a point.
  let tx = 0;
  let ty = 0;
  if (keys.up) ty -= 1;
  if (keys.down) ty += 1;
  if (keys.left) tx -= 1;
  if (keys.right) tx += 1;
  if (keys.mouseDown && keys.mouseX !== null) {
    const dx = keys.mouseX - ship.x;
    const dy = keys.mouseY - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 24) { tx = dx / d; ty = dy / d; }
  }
  const mag = Math.hypot(tx, ty);
  ship.thrusting = false;
  if (mag > 0.01 && ship.fuel > 0 && !game.docked) {
    const power = thrustPower(game);
    ship.vx += (tx / mag) * power * dt;
    ship.vy += (ty / mag) * power * dt;
    ship.angle = Math.atan2(ty, tx);
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    ship.thrusting = true;
    // Exhaust: a short-lived particle behind the nozzle.
    game.trail.unshift({ x: ship.x - Math.cos(ship.angle) * 18, y: ship.y - Math.sin(ship.angle) * 18, life: 0.5 });
    if (game.trail.length > 40) game.trail.pop();
  }
  ship.braking = false;
  if (keys.brake && !game.docked) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 4) {
      ship.vx -= (ship.vx / sp) * Math.min(sp, SHIP.brake * dt);
      ship.vy -= (ship.vy / sp) * Math.min(sp, SHIP.brake * dt);
      ship.braking = true;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * 0.4 * dt);
    }
  }
  for (const p of game.trail) p.life -= dt;
  game.trail = game.trail.filter((p) => p.life > 0);

  // Drift: gentle drag, then integrate. Star gravity tugs nearby ships.
  const dragK = Math.exp(-SHIP.drag * dt);
  ship.vx *= dragK;
  ship.vy *= dragK;
  const dStar = Math.hypot(ship.x - STAR.x, ship.y - STAR.y);
  if (dStar < 760 && dStar > STAR.r + 30) {
    const pull = 62 * (1 - dStar / 760) * dt;
    ship.vx += ((STAR.x - ship.x) / dStar) * pull;
    ship.vy += ((STAR.y - ship.y) / dStar) * pull;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(30, Math.min(WORLD_W - 30, ship.x));
  ship.y = Math.max(30, Math.min(WORLD_H - 30, ship.y));
  if (ship.x <= 30 || ship.x >= WORLD_W - 30) ship.vx *= -0.4;
  if (ship.y <= 30 || ship.y >= WORLD_H - 30) ship.vy *= -0.4;

  // Comet scoop: flying through the tail refines He3, debris stings.
  const tailD = cometTailDistance(game, ship.x, ship.y);
  if (tailD < COMET.tailRadius && !game.docked) {
    const rate = COMET.scoopHe3PerSecond * (1 + 0.5 * game.upgrades.scoop);
    game.res.he3 += rate * dt;
    ship.hull -= COMET.debrisHurtPerSecond * dt;
    game.scoopFlash = 0.4;
  }
  game.scoopFlash = Math.max(0, game.scoopFlash - dt);

  // Star contact burns the hull.
  if (dStar < STAR.r + 16) {
    ship.hull -= 14 * dt;
    ship.vx += ((ship.x - STAR.x) / Math.max(1, dStar)) * 260 * dt;
    ship.vy += ((ship.y - STAR.y) / Math.max(1, dStar)) * 260 * dt;
  }

  // Derelicts drift on their headings and wrap around the belt.
  for (const d of game.derelicts) {
    if (d.salvaged) continue;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.x < 0) d.x += WORLD_W;
    if (d.x > WORLD_W) d.x -= WORLD_W;
    if (d.y < 0) d.y += WORLD_H;
    if (d.y > WORLD_H) d.y -= WORLD_H;
  }

  // Asteroids drift, wrap, and hurt on impact (with a short immunity).
  game.hitCooldown = Math.max(0, game.hitCooldown - dt);
  for (const a of game.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < 0) a.x += WORLD_W;
    if (a.x > WORLD_W) a.x -= WORLD_W;
    if (a.y < 0) a.y += WORLD_H;
    if (a.y > WORLD_H) a.y -= WORLD_H;
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.r + SHIP.radius - 2 && game.hitCooldown <= 0 && !game.docked) {
      ship.hull -= 5;
      game.hitCooldown = 1.2;
      ship.vx += ((ship.x - a.x) / Math.max(1, d)) * 120;
      ship.vy += ((ship.y - a.y) / Math.max(1, d)) * 120;
      logAdd(game.log, 'warn', `Asteroid strike! Hull ${Math.max(0, Math.round(ship.hull))}.`);
    }
  }

  // Docked at Lantern Dock, the crew patches the hull: +4/s up to max.
  if (game.docked && ship.hull < hullMax(game)) {
    ship.hull = Math.min(hullMax(game), ship.hull + 4 * dt);
  }

  // Scanning: hold E near an unsurveyed world inside scanner range.
  const near = nearestWorld(game);
  game.scanTarget = near.dist < scanRange(game) && !near.world.surveyed ? near.world : null;
  if (keys.scan && game.scanTarget && !game.docked) {
    game.scanProgress += (dt / SCAN.baseSeconds) * SCAN.barMax;
    if (game.scanProgress >= SCAN.barMax) completeScan(game, game.scanTarget);
  } else if (!keys.scan) {
    game.scanProgress = Math.max(0, game.scanProgress - 40 * dt);
  }
  game.scanDoneFlash = Math.max(0, game.scanDoneFlash - dt);

  // Salvage: hold E near a derelict inside salvage range.
  const nearD = nearestDerelict(game);
  game.salvageTarget = nearD.derelict && nearD.dist < SALVAGE.baseRange ? nearD.derelict : null;
  if (keys.scan && game.salvageTarget && !game.scanTarget && !game.docked) {
    game.salvageProgress += (dt / SALVAGE.baseSeconds) * SALVAGE.barMax;
    if (game.salvageProgress >= SALVAGE.barMax) completeSalvage(game, game.salvageTarget);
  } else if (!keys.scan || game.scanTarget) {
    game.salvageProgress = Math.max(0, game.salvageProgress - 40 * dt);
  }

  // Stranded: no fuel, drifting. The distress call is the only way out.
  if (ship.fuel <= 0 && !game.docked) {
    game.strandedT += dt;
    if (game.strandedT > 12) {
      endRun(game, false, 'Fuel exhausted and no rescue came. The Emberwake drifts dark.');
    }
  } else {
    game.strandedT = 0;
  }

  // Hull zero ends the run.
  if (ship.hull <= 0) {
    ship.hull = 0;
    endRun(game, false, 'Hull breach — the SS Emberwake broke apart in the Reach.');
  }
}

// Range helper kept for the scorer: distance to the nearest unsurveyed place.
export function distanceToNearestUnsurveyed(game) {
  let best = Infinity;
  for (const w of game.worlds) {
    if (w.surveyed) continue;
    best = Math.min(best, Math.hypot(w.x - game.ship.x, w.y - game.ship.y));
  }
  return best;
}
