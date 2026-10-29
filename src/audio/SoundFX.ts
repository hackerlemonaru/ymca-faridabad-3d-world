export class SoundFX {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playGunshot(kind: 'rifle' | 'shotgun' | 'sniper' | 'pistol' | 'smg') {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    // Punchy low-end thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = kind === 'shotgun' ? 125 : kind === 'sniper' ? 185 : kind === 'pistol' ? 205 : kind === 'smg' ? 168 : 155;
    const dur = kind === 'shotgun' ? 0.34 : kind === 'sniper' ? 0.42 : kind === 'pistol' ? 0.15 : 0.16;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + dur * 0.75);
    oscGain.gain.setValueAtTime(kind === 'rifle' || kind === 'smg' ? 0.45 : kind === 'pistol' ? 0.52 : 0.65, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);

    // High-pressure ballistic crack
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(kind === 'sniper' ? 1650 : kind === 'shotgun' ? 880 : kind === 'pistol' ? 1780 : kind === 'smg' ? 1240 : 1350, now);
    bp.Q.value = 0.75;

    const g = ctx.createGain();
    g.gain.setValueAtTime(kind === 'rifle' || kind === 'smg' ? 0.42 : kind === 'pistol' ? 0.5 : 0.62, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + dur);
  }

  playGlassShatter() {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    // Crisp high-frequency burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(hp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.27);

    // Tinkling falling glass shards
    for (let i = 0; i < 6; i++) {
      const t = now + 0.03 + i * 0.045 + Math.random() * 0.03;
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(2900 + Math.random() * 3400, t);
      og.gain.setValueAtTime(0.09, t);
      og.gain.exponentialRampToValueAtTime(0.0008, t + 0.08);
      o.connect(og).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.09);
    }
  }

  playLightPop() {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    // Bulb pop + electric zaps
    this.playGlassShatter();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(420, now);
    o.frequency.linearRampToValueAtTime(95, now + 0.16);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.19);
  }

  playMasonryHit(collapsed = false) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = collapsed ? 460 : 1200;
    const dur = collapsed ? 0.65 : 0.11;
    const g = ctx.createGain();
    g.gain.setValueAtTime(collapsed ? 0.55 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + dur);
  }

  playExplosion() {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(18, now + 0.9);
    og.gain.setValueAtTime(0.85, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.96);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 1.15);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.75, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    src.connect(lp).connect(ng).connect(ctx.destination);
    src.start(now);
    src.stop(now + 1.22);
  }
}
