export class MotorAudio {
  constructor() {
    this.muted = false;
  }
  start() {
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext()),
        master = (this.master = ctx.createGain());
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.filter = ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.Q.value = 0.7;
      this.filter.connect(master);
      this.oscs = [1, 1.51, 2.01].map((ratio, i) => {
        const osc = ctx.createOscillator(),
          g = ctx.createGain();
        osc.type = i === 1 ? "triangle" : "sawtooth";
        g.gain.value = [0.34, 0.2, 0.09][i];
        osc.connect(g);
        g.connect(this.filter);
        osc.start();
        return { osc, ratio };
      });
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate),
        data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
      this.noise = buffer;
    }
    this.ctx.resume().catch(() => {});
  }
  update(car, active, rpm) {
    if (!this.ctx) return;
    const ctx = this.ctx,
      t = ctx.currentTime,
      on = active && !this.muted;
    this.master.gain.setTargetAtTime(on ? 0.086 : 0, t, 0.08);
    if (!car || !on) return;
    for (const { osc, ratio } of this.oscs)
      osc.frequency.setTargetAtTime((rpm / 60) * 0.82 * ratio, t, 0.055);
    this.filter.frequency.setTargetAtTime(
      360 + rpm * 0.16 + (car.drive?.gas || 0) * 380,
      t,
      0.12,
    );
  }
  impact(strength) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx,
      src = ctx.createBufferSource(),
      g = ctx.createGain();
    src.buffer = this.noise;
    src.playbackRate.value = 0.65;
    g.gain.value = Math.min(0.38, strength * 0.022);
    src.connect(g);
    g.connect(ctx.destination);
    src.start();
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
  }
}
