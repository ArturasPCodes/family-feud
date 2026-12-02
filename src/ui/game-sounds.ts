import type { SoundCue } from "../game/sound-cues";

export class GameSounds {
  private context: AudioContext | undefined;
  private enabled = false;

  get isEnabled(): boolean {
    return this.enabled;
  }

  async enable(): Promise<void> {
    if (typeof window.AudioContext !== "function") {
      throw new Error("This browser does not support game sounds.");
    }

    this.context ??= new window.AudioContext();
    if (this.context.state !== "running") {
      await this.context.resume();
    }
    if (this.context.state !== "running") {
      throw new Error("Audio is blocked by the browser. Allow audio for this page and try again.");
    }
    this.enabled = true;
  }

  disable(): void {
    this.enabled = false;
  }

  play(cue: SoundCue): void {
    if (!this.enabled || !this.context || this.context.state !== "running") {
      return;
    }

    if (cue === "answer") {
      this.playTone(587, 0.2, "sine", 0, 0.07);
      this.playTone(740, 0.24, "sine", 0.13, 0.06);
      this.playTone(880, 0.52, "triangle", 0.26, 0.075);
      this.playTone(1175, 0.42, "sine", 0.27, 0.025);
      return;
    }

    if (cue === "miss") {
      this.playSweep(180, 105, 1.05, "sawtooth", 0, 0.075);
      this.playSweep(184, 108, 1.05, "sawtooth", 0.015, 0.065);
      this.playTone(85, 0.24, "square", 0.92, 0.04);
      return;
    }
  }

  private playTone(
    frequency: number,
    duration: number,
    waveform: OscillatorType,
    delay: number,
    peakVolume = 0.08,
  ): void {
    const context = this.context;
    if (!context) {
      return;
    }

    const startTime = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, startTime);
    volume.gain.setValueAtTime(0.0001, startTime);
    volume.gain.exponentialRampToValueAtTime(peakVolume, startTime + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.01);
  }

  private playSweep(
    startFrequency: number,
    endFrequency: number,
    duration: number,
    waveform: OscillatorType,
    delay: number,
    peakVolume: number,
  ): void {
    const context = this.context;
    if (!context) {
      return;
    }

    const startTime = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(startFrequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
    volume.gain.setValueAtTime(0.0001, startTime);
    volume.gain.exponentialRampToValueAtTime(peakVolume, startTime + 0.015);
    volume.gain.setValueAtTime(peakVolume, startTime + duration * 0.88);
    volume.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.01);
  }
}
