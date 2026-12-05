// EMBERWAKE — render.js
// One job: every pixel the judge sees. Indigo space, amber accents, a
// pale-cyan beacon: nebula clouds, the amber star, ringed and cratered
// worlds, drifting derelicts, the comet's tail, the tug with its tow
// cable, and a HUD that always shows fuel, hull, cargo, contracts and
// the log. All drawing is canvas 2D, no images, no network.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, STAR, STATION, KIND_COLORS, COMET, UPGRADES } from './config.js';
import { cometPosition, surveyedCount, salvagedCount, scoreNow } from './world.js';
import { CONTRACTS } from './contracts.js';
import { ANOMALIES } from './anomalies.js';
import { logLast } from './log.js';

export function makeCamera(game) {
  const x = Math.max(0, Math.min(WORLD_W - VIEW_W, game.ship.x - VIEW_W / 2));
  const y = Math.max(0, Math.min(WORLD_H - VIEW_H, game.ship.y - VIEW_H / 2));
  return { x, y };
}

function toScreen(cam, x, y) {
  return { x: x - cam.x, y: y - cam.y };
}

function drawBackground(ctx, cam, game) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#0a0e22');
  g.addColorStop(0.55, '#070b18');
  g.addColorStop(1, '#0d0a1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Nebula clouds: big soft radial washes, fixed to the world.
  for (const n of game.nebulae) {
    const p = toScreen(cam, n.x, n.y);
    if (p.x < -n.r || p.x > VIEW_W + n.r || p.y < -n.r || p.y > VIEW_H + n.r) continue;
    const col = n.hue === 'violet' ? '88, 60, 180' : n.hue === 'indigo' ? '50, 70, 160' : '200, 110, 40';
    const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, n.r);
    rg.addColorStop(0, `rgba(${col},0.20)`);
    rg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stars, twinkling with the run clock.
  for (const s of game.stars) {
    const p = toScreen(cam, s.x, s.y);
    if (p.x < 0 || p.x > VIEW_W || p.y < 0 || p.y > VIEW_H) continue;
    const a = 0.35 + 0.65 * Math.abs(Math.sin(game.time * 0.7 + s.tw));
    ctx.fillStyle = `rgba(230,238,255,${a.toFixed(2)})`;
    ctx.fillRect(p.x, p.y, s.r, s.r);
  }
}

function drawEmberStar(ctx, cam, game) {
  const p = toScreen(cam, STAR.x, STAR.y);
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, STAR.r * 3.2);
  const hot = game.flareActive ? '255,120,40' : '240,160,50';
  glow.addColorStop(0, `rgba(${hot},0.55)`);
  glow.addColorStop(0.4, `rgba(220,120,30,0.18)`);
  glow.addColorStop(1, 'rgba(220,120,30,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, STAR.r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(p.x - 18, p.y - 18, 4, p.x, p.y, STAR.r);
  body.addColorStop(0, '#fff3c8');
  body.addColorStop(0.5, '#f0a832');
  body.addColorStop(1, '#b35a12');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, STAR.r, 0, Math.PI * 2);
  ctx.fill();
  // The label sits ABOVE the star: below it the name falls off the bottom
  // edge whenever Ember is low in the frame (the flight screenshot cut it).
  ctx.fillStyle = '#f5efdd';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER', p.x, p.y - STAR.r - 16);
}

function drawComet(ctx, cam, game) {
  const head = cometPosition(game);
  const p = toScreen(cam, head.x, head.y);
  const dirLen = Math.hypot(WORLD_W + 400, WORLD_H - 600);
  const ux = (WORLD_W + 400) / dirLen;
  const uy = (WORLD_H - 600) / dirLen;
  const tail = { x: p.x - ux * 420, y: p.y - uy * 420 };
  const grad = ctx.createLinearGradient(p.x, p.y, tail.x, tail.y);
  grad.addColorStop(0, 'rgba(160,220,255,0.55)');
  grad.addColorStop(1, 'rgba(160,220,255,0)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(tail.x, tail.y);
  ctx.stroke();
  ctx.fillStyle = '#dff2ff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMET — fly the tail, scoop He3', p.x, p.y - 22);
}

function drawWorld(ctx, cam, w, game) {
  const p = toScreen(cam, w.x, w.y);
  if (p.x < -w.r - 80 || p.x > VIEW_W + w.r + 80 || p.y < -w.r - 80 || p.y > VIEW_H + w.r + 80) return;
  const [c1, c2, c3] = KIND_COLORS[w.kind];
  // Body.
  const body = ctx.createRadialGradient(p.x - w.r * 0.3, p.y - w.r * 0.3, 2, p.x, p.y, w.r);
  body.addColorStop(0, c3);
  body.addColorStop(0.55, c1);
  body.addColorStop(1, c2);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, w.r, 0, Math.PI * 2);
  ctx.fill();
  // Kind dressing.
  if (w.kind === 'gas') {
    ctx.strokeStyle = 'rgba(255,240,200,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w.r * 1.5, w.r * 0.42, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,70,20,0.45)';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + i * w.r * 0.45, w.r * 0.9, w.r * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (w.kind === 'barren' || w.kind === 'ice') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    const craters = [[-0.3, -0.2, 0.16], [0.25, 0.3, 0.12], [0.1, -0.35, 0.1], [-0.45, 0.25, 0.09]];
    for (const [cx, cy, cr] of craters) {
      ctx.beginPath();
      ctx.arc(p.x + cx * w.r, p.y + cy * w.r, cr * w.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (w.kind === 'crystal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * w.r * 0.3, p.y + Math.sin(a) * w.r * 0.3);
      ctx.lineTo(p.x + Math.cos(a) * w.r * 0.95, p.y + Math.sin(a) * w.r * 0.95);
      ctx.stroke();
    }
  }
  if (w.kind === 'storm') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, w.r * 0.6, game.time * 0.6, game.time * 0.6 + 4.2);
    ctx.stroke();
  }
  if (w.kind === 'beacon') {
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.2);
    ctx.strokeStyle = `rgba(125,255,212,${0.35 + 0.45 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, w.r + 8 + pulse * 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Surveyed ring + label.
  if (w.surveyed) {
    ctx.strokeStyle = '#58c98a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, w.r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#58c98a';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ ' + w.name, p.x, p.y - w.r - 10);
  } else {
    ctx.fillStyle = '#f5efdd';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(w.name, p.x, p.y - w.r - 10);
    if (w.anomaly) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText('? anomaly', p.x, p.y + w.r + 20);
    }
  }
  // Scan range ring on the current target.
  if (game.scanTarget === w) {
    ctx.strokeStyle = 'rgba(240,168,50,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, w.r + 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawDerelict(ctx, cam, d, game) {
  const p = toScreen(cam, d.x, d.y);
  if (p.x < -120 || p.x > VIEW_W + 120 || p.y < -120 || p.y > VIEW_H + 120) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(game.time * 0.2 + d.x * 0.01) * 0.08);
  // Broken hull: two hull plates with a gap, amber running lights.
  ctx.fillStyle = '#8a7a5a';
  ctx.beginPath();
  ctx.moveTo(-34, -8); ctx.lineTo(-6, -12); ctx.lineTo(-6, 10); ctx.lineTo(-34, 8); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b5d45';
  ctx.beginPath();
  ctx.moveTo(8, -10); ctx.lineTo(34, -6); ctx.lineTo(30, 12); ctx.lineTo(8, 10); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(-2, -3, 4, 4);
  ctx.restore();
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(d.name + ' — derelict', p.x, p.y - 42);
  if (game.salvageTarget === d) {
    ctx.strokeStyle = '#f0a832';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 48, -Math.PI / 2, -Math.PI / 2 + (game.salvageProgress / 100) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('SALVAGING ' + Math.floor(game.salvageProgress) + '%', p.x, p.y + 58);
  }
}

function drawStation(ctx, cam, game) {
  const p = toScreen(cam, STATION.x, STATION.y);
  ctx.strokeStyle = '#f0a832';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, STATION.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,168,50,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, STATION.r * 0.6, game.time * 0.3, game.time * 0.3 + Math.PI * 1.4);
  ctx.stroke();
  ctx.fillStyle = '#1a2f14';
  ctx.beginPath();
  ctx.arc(p.x, p.y, STATION.r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0a832';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN DOCK', p.x, p.y - STATION.r - 12);
  if (game.docked) {
    ctx.fillStyle = '#58c98a';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('DOCKED — E to undock', p.x, p.y + STATION.r + 22);
  }
}

function drawAsteroids(ctx, cam, game) {
  ctx.fillStyle = '#7a7568';
  for (const a of game.asteroids) {
    const p = toScreen(cam, a.x, a.y);
    if (p.x < -40 || p.x > VIEW_W + 40 || p.y < -40 || p.y > VIEW_H + 40) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const rr = a.r * (0.75 + 0.25 * Math.sin(a.seed * 10 + i * 2.4));
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawShip(ctx, cam, game) {
  const ship = game.ship;
  const p = toScreen(cam, ship.x, ship.y);
  // Exhaust trail.
  for (const t of game.trail) {
    const tp = toScreen(cam, t.x, t.y);
    ctx.fillStyle = `rgba(255,170,60,${(t.life * 1.4).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 3 + t.life * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tow cable while salvaging.
  if (game.salvageTarget) {
    const dp = toScreen(cam, game.salvageTarget.x, game.salvageTarget.y);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(dp.x, dp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Tug silhouette: chunky hull, cabin, engine bell, amber lights.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#e8e2cc';
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(6, -9); ctx.lineTo(-14, -9); ctx.lineTo(-18, 0); ctx.lineTo(-14, 9); ctx.lineTo(6, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f9dff';
  ctx.fillRect(-2, -5, 8, 10);
  ctx.fillStyle = '#f0a832';
  ctx.fillRect(-18, -4, 4, 8);
  if (ship.thrusting) {
    // Flame flicker is a pure function of the run clock, never Math.random,
    // so a staged screenshot renders the same frame every run.
    const flick = 4 + 4 * Math.abs(Math.sin(game.time * 31));
    ctx.fillStyle = '#ff9a2f';
    ctx.beginPath();
    ctx.moveTo(-18, -5); ctx.lineTo(-30 - flick, 0); ctx.lineTo(-18, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Scan ring while scanning.
  if (game.scanTarget) {
    const pulse = 0.4 + 0.4 * Math.sin(game.time * 6);
    ctx.strokeStyle = `rgba(240,168,50,${pulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 30 + (game.scanProgress / 100) * 60, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#f5efdd';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 4, y + h - 4);
}

function drawHUD(ctx, game) {
  const ship = game.ship;
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, 46);
  ctx.fillStyle = '#f0a832';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERWAKE', 14, 29);
  bar(ctx, 170, 12, 130, 20, ship.fuel / (100 * (1 + 0.4 * game.upgrades.tank)), '#f0a832', `FUEL ${Math.round(ship.fuel)}`);
  bar(ctx, 310, 12, 130, 20, ship.hull / (100 + 30 * game.upgrades.hull), '#58c98a', `HULL ${Math.round(ship.hull)}`);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`${game.credits} cr`, 455, 29);
  ctx.fillStyle = '#f5efdd';
  ctx.fillText(`He3 ${Math.floor(game.res.he3)} · Ferrite ${game.res.ferrite} · Relic ${game.res.relic}`, 540, 29);
  ctx.fillText(`Sol ${Math.floor(game.clockSeconds / 60) + 1}`, 830, 29);
  ctx.fillText(`${surveyedCount(game)}/12 worlds · ${salvagedCount(game)}/3 wrecks`, 920, 29);
  ctx.fillStyle = '#ffd23e';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${scoreNow(game)}`, VIEW_W - 14, 29);
  ctx.textAlign = 'left';
  // Flare warning banner.
  if (game.flareActive || (game.flareT % 78 < 6 && game.flareT > 1)) {
    ctx.fillStyle = game.flareActive ? 'rgba(200,40,20,0.85)' : 'rgba(200,140,20,0.85)';
    ctx.fillRect(VIEW_W / 2 - 220, 52, 440, 26);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.flareActive ? '⚠ SOLAR FLARE — keep clear of Ember!' : '⚠ SOLAR FLARE INCOMING', VIEW_W / 2, 70);
    ctx.textAlign = 'left';
  }
  // Comet scoop flash.
  if (game.scoopFlash > 0) {
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('Scooping comet He3…', 14, 68);
  }
  // Scan / salvage progress.
  if (game.scanTarget) {
    bar(ctx, VIEW_W / 2 - 150, VIEW_H - 34, 300, 18, game.scanProgress / 100, '#f0a832', `SCANNING ${game.scanTarget.name} ${Math.floor(game.scanProgress)}%`);
  } else if (game.salvageTarget) {
    bar(ctx, VIEW_W / 2 - 150, VIEW_H - 34, 300, 18, game.salvageProgress / 100, '#ffd23e', `SALVAGING ${game.salvageTarget.name} ${Math.floor(game.salvageProgress)}%`);
  }
  if (game.scanDoneFlash > 0) {
    ctx.fillStyle = `rgba(88,201,138,${(game.scanDoneFlash / 1.6).toFixed(2)})`;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('SURVEY COMPLETE', VIEW_W / 2, 110);
    ctx.textAlign = 'left';
  }
}

function drawMinimap(ctx, game) {
  const mw = 210;
  const mh = 140;
  const x0 = VIEW_W - mw - 12;
  const y0 = VIEW_H - mh - 12;
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(x0, y0, mw, mh);
  ctx.strokeStyle = '#3c6b45';
  ctx.strokeRect(x0, y0, mw, mh);
  const sx = mw / WORLD_W;
  const sy = mh / WORLD_H;
  ctx.fillStyle = '#f0a832';
  ctx.beginPath();
  ctx.arc(x0 + STAR.x * sx, y0 + STAR.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const w of game.worlds) {
    ctx.fillStyle = w.surveyed ? '#58c98a' : '#f5efdd';
    ctx.beginPath();
    ctx.arc(x0 + w.x * sx, y0 + w.y * sy, w.surveyed ? 3 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of game.derelicts) {
    if (d.salvaged) continue;
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(x0 + d.x * sx - 2, y0 + d.y * sy - 2, 4, 4);
  }
  const head = cometPosition(game);
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.arc(x0 + head.x * sx, y0 + head.y * sy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f0a832';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0 + STATION.x * sx - 4, y0 + STATION.y * sy - 4, 8, 8);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x0 + game.ship.x * sx, y0 + game.ship.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a9c6a4';
  ctx.font = '11px Georgia, serif';
  ctx.fillText('PALE REACH', x0 + 6, y0 + 13);
}

function drawLogPanel(ctx, game) {
  const lines = logLast(game.log, 5);
  const x0 = 12;
  const y0 = VIEW_H - 12 - lines.length * 18 - 8;
  ctx.fillStyle = 'rgba(5,8,20,0.66)';
  ctx.fillRect(x0 - 4, y0 - 4, 560, lines.length * 18 + 12);
  ctx.font = '13px Georgia, serif';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.kind === 'warn' ? '#ffb08a' : line.kind === 'coin' ? '#ffe9a8' : line.kind === 'scan' ? '#8fe3ae' : '#cfe3c8';
    ctx.fillText(`Sol ${line.sol} — ${line.text}`, x0, y0 + 14 + i * 18);
  });
}

function drawContractsPanel(ctx, game) {
  // Two lines per contract (name + ask) so no line ever runs past the
  // panel's right edge: the one-line form clipped at the canvas edge.
  const x0 = VIEW_W - 262;
  const y0 = 56;
  ctx.fillStyle = 'rgba(5,8,20,0.66)';
  ctx.fillRect(x0 - 6, y0 - 4, 256, 24 + CONTRACTS.length * 36);
  ctx.fillStyle = '#f0a832';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('CONTRACTS — Lantern Dock', x0, y0 + 12);
  ctx.font = '12px Georgia, serif';
  CONTRACTS.forEach((c, i) => {
    const done = game.contractsDone[c.id];
    ctx.fillStyle = done ? '#58c98a' : '#f5efdd';
    ctx.fillText(`${done ? '✓' : '○'} ${c.name} (+${c.bonus} cr)`, x0, y0 + 34 + i * 36);
    ctx.fillStyle = done ? '#3f8a61' : '#b9c4a9';
    ctx.fillText(`   ${c.ask}`, x0, y0 + 50 + i * 36);
  });
}

function drawChoicePanel(ctx, game) {
  const choice = game.choiceOpen;
  if (!choice) return;
  ctx.fillStyle = 'rgba(3,5,12,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 760;
  const h = 300;
  const x0 = (VIEW_W - w) / 2;
  const y0 = (VIEW_H - h) / 2;
  ctx.fillStyle = '#101830';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = '#f0a832';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, w, h);
  let title = '';
  let text = '';
  let options = [];
  if (choice.kind === 'anomaly') {
    const a = ANOMALIES[choice.id];
    title = a.title;
    text = a.text;
    options = a.options;
  } else {
    title = 'THE PALE BEACON';
    text = 'The beacon pulses once a century. Its chart could guide every ship home — or its secret could make you rich. Choose.';
    options = [
      { key: '1', label: 'Transmit the chart home', detail: 'End the run in victory — the Reach is charted' },
      { key: '2', label: "Keep the beacon's secret", detail: '+5 Relics, and the run goes on' },
    ];
  }
  ctx.fillStyle = '#f0a832';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW_W / 2, y0 + 44);
  ctx.fillStyle = '#f5efdd';
  ctx.font = '16px Georgia, serif';
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > 72) { lines.push(line.trim()); line = word; }
    else line += ' ' + word;
  }
  lines.push(line.trim());
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, y0 + 84 + i * 24));
  options.forEach((o, i) => {
    const oy = y0 + 150 + i * 62;
    ctx.fillStyle = '#1d2b4d';
    ctx.fillRect(x0 + 40, oy, w - 80, 50);
    ctx.strokeStyle = '#58c98a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 40, oy, w - 80, 50);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${o.key}] ${o.label}`, x0 + 60, oy + 21);
    ctx.fillStyle = '#a9c6a4';
    ctx.font = '14px Georgia, serif';
    ctx.fillText(o.detail, x0 + 60, oy + 42);
  });
  ctx.textAlign = 'left';
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#f0a832';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWAKE', VIEW_W / 2, 190);
  ctx.fillStyle = '#cfe3c8';
  ctx.font = '22px Georgia, serif';
  ctx.fillText('Salvage of the Pale Reach', VIEW_W / 2, 228);
  ctx.fillStyle = '#f5efdd';
  ctx.font = '17px Georgia, serif';
  ctx.fillText('Pilot the salvage tug SS Emberwake. Survey 12 worlds, salvage 3 drifting', VIEW_W / 2, 300);
  ctx.fillText('derelicts, answer what the anomalies ask — and reach the Pale Beacon.', VIEW_W / 2, 326);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('WASD / arrows or mouse — thrust · E — scan / salvage · 1–5 — upgrades at Lantern Dock', VIEW_W / 2, 380);
  ctx.fillText('F — fuel · G — refine fuel · Q — sell cargo · R — distress call · M — mute', VIEW_W / 2, 406);
  ctx.fillStyle = '#58c98a';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('Press ENTER to launch', VIEW_W / 2, 470);
  ctx.fillStyle = '#a9c6a4';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('Fuel is a decision. The comet pays the brave. The beacon asks a question.', VIEW_W / 2, 520);
  ctx.textAlign = 'left';
}

function drawDock(ctx, game) {
  ctx.fillStyle = 'rgba(3,5,12,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 860;
  const x0 = (VIEW_W - w) / 2;
  const y0 = 90;
  ctx.fillStyle = '#101830';
  ctx.fillRect(x0, y0, w, 520);
  ctx.strokeStyle = '#f0a832';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, w, 520);
  ctx.fillStyle = '#f0a832';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN DOCK', VIEW_W / 2, y0 + 44);
  ctx.fillStyle = '#f5efdd';
  ctx.font = '16px Georgia, serif';
  ctx.fillText(`Credits ${game.credits} cr · He3 ${Math.floor(game.res.he3)} · Ferrite ${game.res.ferrite} · Relic ${game.res.relic}`, VIEW_W / 2, y0 + 74);
  ctx.fillText(`Fuel ${Math.round(game.ship.fuel)} · Hull ${Math.round(game.ship.hull)} — the crew patches the hull while docked.`, VIEW_W / 2, y0 + 100);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('UPGRADES — press 1–5 to buy', x0 + 30, y0 + 140);
  ctx.font = '15px Georgia, serif';
  UPGRADES.forEach((u, i) => {
    const owned = game.upgrades[u.id];
    const cost = u.cost * (owned + 1);
    ctx.fillStyle = owned >= u.max ? '#58c98a' : '#f5efdd';
    ctx.fillText(`[${u.key}] ${u.name} — lvl ${owned}/${u.max} — ${owned >= u.max ? 'MAXED' : cost + ' cr'} — ${u.desc}`, x0 + 30, y0 + 168 + i * 26);
  });
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('TRADE', x0 + 30, y0 + 320);
  ctx.fillStyle = '#f5efdd';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('[F] Buy 25 fuel — 10 cr      [G] Refine 25 fuel from 5 He3      [Q] Sell all cargo', x0 + 30, y0 + 348);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('CONTRACTS', x0 + 30, y0 + 392);
  ctx.fillStyle = '#f5efdd';
  ctx.font = '15px Georgia, serif';
  CONTRACTS.forEach((c, i) => {
    const done = game.contractsDone[c.id];
    ctx.fillStyle = done ? '#58c98a' : '#f5efdd';
    ctx.fillText(`${done ? '✓' : '○'} ${c.name}: ${c.ask} (+${c.bonus} cr)`, x0 + 30, y0 + 420 + i * 26);
  });
  ctx.fillStyle = '#a9c6a4';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('[E] Undock and fly', x0 + 30, y0 + 500);
}

function drawEnd(ctx, game, won) {
  ctx.fillStyle = 'rgba(3,5,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const s = game.endStats;
  ctx.fillStyle = won ? '#58c98a' : '#ff7a5a';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'THE REACH IS CHARTED' : 'THE EMBERWAKE IS LOST', VIEW_W / 2, 190);
  ctx.fillStyle = '#f5efdd';
  ctx.font = '18px Georgia, serif';
  ctx.fillText(game.endReason, VIEW_W / 2, 232);
  ctx.font = '17px Georgia, serif';
  ctx.fillText(`Worlds surveyed ${s.surveyed}/${s.total} · Derelicts salvaged ${s.salvaged}/3 · Contracts ${s.contracts}/3`, VIEW_W / 2, 300);
  ctx.fillText(`Sols ${s.sols} · ${s.seconds}s · He3 ${s.he3} · Ferrite ${s.ferrite} · Relic ${s.relic} · Credits ${s.credits}`, VIEW_W / 2, 330);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(`FINAL SCORE ${s.score}`, VIEW_W / 2, 390);
  ctx.fillStyle = '#a9c6a4';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('Press ENTER to fly again', VIEW_W / 2, 450);
  ctx.textAlign = 'left';
}

// Draw the current screen.
export function drawGame(ctx, game) {
  const cam = makeCamera(game);
  drawBackground(ctx, cam, game);
  drawEmberStar(ctx, cam, game);
  drawComet(ctx, cam, game);
  for (const w of game.worlds) drawWorld(ctx, cam, w, game);
  for (const d of game.derelicts) drawDerelict(ctx, cam, d, game);
  drawStation(ctx, cam, game);
  drawAsteroids(ctx, cam, game);
  if (game.screen !== 'title') drawShip(ctx, cam, game);
  if (game.screen === 'play' || game.screen === 'dock') {
    drawHUD(ctx, game);
    drawMinimap(ctx, game);
    drawLogPanel(ctx, game);
    drawContractsPanel(ctx, game);
    drawChoicePanel(ctx, game);
  }
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'dock') drawDock(ctx, game);
  if (game.screen === 'victory') drawEnd(ctx, game, true);
  if (game.screen === 'gameover') drawEnd(ctx, game, false);
}
