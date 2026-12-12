// The vault's own small sounds, synthesized in the browser: a quill scratch for a step,
// a dead thud for a wall, a chime for brass, a creak for a lock, a bell for the gold door.
// No files, no samples, nothing borrowed.

export function createSound() {
  let context = null;
  const ensure = () => {
    if (!context) {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    }
    if (context.state === 'suspended') context.resume();
    return context;
  };

  const tone = (freq, seconds, type = 'sine', gain = 0.05, slide = 0) => {
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide !== 0) osc.frequency.linearRampToValueAtTime(freq + slide, ctx.currentTime + seconds);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  };

  const scratch = () => {
    const ctx = ensure();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * 0.05);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) * 0.35;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    const amp = ctx.createGain();
    amp.gain.value = 0.05;
    source.buffer = buffer;
    source.connect(filter).connect(amp).connect(ctx.destination);
    source.start();
  };

  return {
    step: () => scratch(),
    bump: () => tone(90, 0.12, 'square', 0.035, -30),
    key: () => { tone(880, 0.25, 'triangle', 0.05, 220); tone(1320, 0.35, 'sine', 0.03, 120); },
    door: () => { tone(140, 0.35, 'sawtooth', 0.03, 60); tone(420, 0.5, 'triangle', 0.03, 180); },
    compass: () => tone(660, 0.3, 'sine', 0.04, 160),
    chalk: () => scratch(),
    string: () => tone(320, 0.22, 'triangle', 0.04, 140),
    lantern: () => { tone(240, 0.4, 'sine', 0.04, 120); tone(360, 0.5, 'sine', 0.025, 90); },
    wrong: () => { tone(120, 0.4, 'square', 0.05, -50); tone(80, 0.5, 'sawtooth', 0.03, -20); },
    win: () => { tone(523, 0.3, 'triangle', 0.05); tone(659, 0.35, 'triangle', 0.045); tone(784, 0.6, 'sine', 0.05); },
  };
}
