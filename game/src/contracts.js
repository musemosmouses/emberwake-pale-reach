// EMBERWAKE — contracts.js
// One job: the three contracts Lantern Dock posts. A contract is a goal
// with a bonus: the pilot can chase it or ignore it, but finishing one
// pays credits and writes a line in the log. Progress is checked after
// every survey, salvage and trade, and a finished contract pays once.

// Each contract carries a `done(game)` test. The tests read only the
// game's own counters, so they stay true no matter how the run got there.
export const CONTRACTS = [
  {
    id: 'cold-trail',
    name: 'Cold Trail',
    ask: 'Survey Rime, Maren and Verdant',
    bonus: 60,
    done: (game) => ['Rime', 'Maren', 'Verdant'].every((name) =>
      game.worlds.some((w) => w.name === name && w.surveyed)),
  },
  {
    id: 'wreck-hunter',
    name: 'Wreck Hunter',
    ask: 'Salvage 2 derelicts',
    bonus: 80,
    done: (game) => game.derelicts.filter((d) => d.salvaged).length >= 2,
  },
  {
    id: 'relic-run',
    name: 'Relic Run',
    ask: 'Hold 8 relics at once',
    bonus: 100,
    done: (game) => game.res.relic >= 8,
  },
];

// Check every open contract; pay and log each one that just finished.
// Returns the list of contracts that paid out this call.
export function checkContracts(game) {
  const paid = [];
  for (const c of CONTRACTS) {
    if (game.contractsDone[c.id]) continue;
    if (c.done(game)) {
      game.contractsDone[c.id] = true;
      game.credits += c.bonus;
      paid.push(c);
    }
  }
  return paid;
}

export function contractsDoneCount(game) {
  return Object.values(game.contractsDone).filter(Boolean).length;
}
