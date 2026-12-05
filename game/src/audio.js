// EMBERWAKE — audio.js
// One job: synthesized sound. Every effect is built from WebAudio
// oscillators and noise — no audio files, no network. The thrust hum
// follows the ship; the rest are one-shot blips.

export function createAudio() {
  return { ctx: null, muted: false, hum: null, humGain: null };
}

export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new AC();
    const osc = audio.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const gain = audio.ctx.createGain();
    gain.gain.value = 0;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    audio.hum = osc;
    audio.humGain = gain;
  } catch {
    audio.ctx = null;
  }
}

export function setThrustHum(audio, on) {
  if (!audio.ctx || !audio.humGain) return;
  const target = audio.muted ? 0 : on ? 0.05 : 0;
  audio.humGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.humGain) audio.humGain.gain.value = audio.muted ? 0 : 0.03;
  return audio.muted;
}

function blip(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

export function playScanPing(audio) { blip(audio, 880, 0.18, 'sine', 0.1, 1320); }
export function playDiscovery(audio) { blip(audio, 523, 0.25, 'triangle', 0.14, 784); setTimeout(() => blip(audio, 784, 0.3, 'triangle', 0.12, 1046), 90); }
export function playCoin(audio) { blip(audio, 660, 0.12, 'square', 0.07, 990); }
export function playAlarm(audio) { blip(audio, 220, 0.35, 'sawtooth', 0.1, 180); }
export function playThud(audio) { blip(audio, 90, 0.2, 'sine', 0.16, 55); }
export function playVictory(audio) {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(audio, f, 0.35, 'triangle', 0.13), i * 130));
}
