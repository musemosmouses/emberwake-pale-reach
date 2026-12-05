// EMBERWAKE — anomalies.js
// One job: the four anomalies. A world that hides one opens a choice the
// moment it is surveyed: two options, each with a clear price and a clear
// payoff, and the choice changes what the pilot does next. An anomaly is
// spent once it is answered, so every run answers each one at most once.
//
// Effect fields (all optional, applied by resolveAnomalyChoice):
//   he3, ferrite, relic, credits — added to the hold (may be negative,
//   clamped at zero by the caller); fuel — added to the tanks (clamped to
//   the max); hull — added to the hull (clamped to the max); flare — when
//   true, the next solar flare is forced to start within 3 seconds.

import { SHIP, FLARE } from './config.js';
export const ANOMALIES = {
  'distress-pod': {
    world: 'Rime',
    title: 'DISTRESS POD — Rime',
    text: 'A cryo-pod drifts in the ice, its beacon still warm. A survivor sleeps inside — or something wearing their shape.',
    options: [
      { key: '1', label: 'Rescue the survivor', detail: '-10 fuel, +1 Relic, +40 cr', effect: { fuel: -10, relic: 1, credits: 40 } },
      { key: '2', label: 'Leave the pod adrift', detail: 'Nothing gained, nothing risked', effect: {} },
    ],
  },
  'spore-cloud': {
    world: 'Verdant',
    title: 'SPORE CLOUD — Verdant',
    text: 'The canopy breathes. A spore cloud the size of a city drifts toward the ship, glowing faintly green.',
    options: [
      { key: '1', label: 'Sample the spores', detail: '+8 He3, hull -5 from the spores', effect: { he3: 8, hull: -5 } },
      { key: '2', label: 'Chart it from orbit', detail: '+15 cr for the chart data', effect: { credits: 15 } },
    ],
  },
  shrine: {
    world: 'Chime',
    title: 'THE SINGING SHRINE — Chime',
    text: 'Crystal spires form a shrine older than the Reach. A relic sits at its heart, humming the same note as the star.',
    options: [
      { key: '1', label: 'Take the relic', detail: '+3 Relics — and the star answers', effect: { relic: 3, flare: true } },
      { key: '2', label: 'Record the shrine', detail: '+20 cr for the survey record', effect: { credits: 20 } },
    ],
  },
  'wreck-signal': {
    world: 'Aurel',
    title: 'WRECK SIGNAL — Aurel',
    text: 'A wrecked hauler broadcasts a loop: "cargo intact, crew gone." Its hold is open to the void — and to you.',
    options: [
      { key: '1', label: 'Board the wreck', detail: 'hull -15, +2 Relics, +30 cr', effect: { hull: -15, relic: 2, credits: 30 } },
      { key: '2', label: 'Strip it from outside', detail: '+30 cr, no risk', effect: { credits: 30 } },
    ],
  },
};

// Apply one chosen option to the game. Returns the log line to write.
export function resolveAnomalyChoice(game, anomalyId, key) {
  const anomaly = ANOMALIES[anomalyId];
  if (!anomaly) return null;
  const option = anomaly.options.find((o) => o.key === key);
  if (!option) return null;
  const e = option.effect;
  if (e.he3) game.res.he3 = Math.max(0, game.res.he3 + e.he3);
  if (e.ferrite) game.res.ferrite = Math.max(0, game.res.ferrite + e.ferrite);
  if (e.relic) game.res.relic = Math.max(0, game.res.relic + e.relic);
  if (e.credits) game.credits += e.credits;
  if (e.fuel) game.ship.fuel = Math.max(0, Math.min(fuelMaxOf(game), game.ship.fuel + e.fuel));
  if (e.hull) game.ship.hull = Math.max(0, Math.min(hullMaxOf(game), game.ship.hull + e.hull));
  if (e.flare) {
    // Force the flare cycle to 3 seconds before its next warning.
    const cycleLen = FLARE.cycleSeconds;
    game.flareT = (Math.floor(game.flareT / cycleLen) + 1) * cycleLen - 3;
  }
  game.anomaliesAnswered[anomalyId] = true;
  const gains = [];
  if (e.he3) gains.push(`${e.he3 > 0 ? '+' : ''}${e.he3} He3`);
  if (e.ferrite) gains.push(`${e.ferrite > 0 ? '+' : ''}${e.ferrite} Ferrite`);
  if (e.relic) gains.push(`${e.relic > 0 ? '+' : ''}${e.relic} Relic`);
  if (e.credits) gains.push(`${e.credits > 0 ? '+' : ''}${e.credits} cr`);
  if (e.fuel) gains.push(`${e.fuel > 0 ? '+' : ''}${e.fuel} fuel`);
  if (e.hull) gains.push(`hull ${e.hull > 0 ? '+' : ''}${e.hull}`);
  if (e.flare) gains.push('the star stirs');
  return `${anomaly.title}: ${option.label} — ${gains.join(', ') || 'nothing changes'}.`;
}

// Small local copies of the upgrade math (world.js owns the real ones;
// these keep anomalies.js free of a circular import).
function fuelMaxOf(game) {
  return SHIP.fuelMax * (1 + 0.4 * game.upgrades.tank);
}
function hullMaxOf(game) {
  return SHIP.hullMax + 30 * game.upgrades.hull;
}
