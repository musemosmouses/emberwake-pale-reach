// EMBERWAKE — log.js
// One job: the ship's discovery log. Every survey, salvage, trade,
// warning and choice is written here with the sol it happened on, so the
// log on screen reads like a captain's record of the run.

export function createLog() {
  return { lines: [], solNow: 1 };
}

export function logAdd(log, kind, text) {
  log.lines.push({ sol: log.solNow, kind, text });
  if (log.lines.length > 60) log.lines.shift();
}

export function logLast(log, n) {
  return log.lines.slice(-n);
}
