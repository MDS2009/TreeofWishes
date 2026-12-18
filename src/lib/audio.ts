// Procedural Web Audio API sound effects & 4 selectable festive background melodies.
import type { MelodyId } from '../types/wishlist';

interface MelodyNote {
  freq: number;
  beats: number;
}

interface MelodyTrack {
  bpm: number;
  notes: MelodyNote[];
  wave: OscillatorType;
  volume: number;
}

// Note frequencies in Hz (octave 4-5 warm music-box / celesta range)
const N = {
  REST: 0,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  Eb5: 622.25,
  E5: 659.25,
  F5: 698.46,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
};

const MELODY_TRACKS: Record<MelodyId, MelodyTrack> = {
  jingle: {
    bpm: 162,
    wave: 'sine',
    volume: 0.042,
    notes: [
      { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 2 },
      { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 2 },
      { freq: N.E5, beats: 1 }, { freq: N.G5, beats: 1 }, { freq: N.C5, beats: 1.5 }, { freq: N.D5, beats: 0.5 },
      { freq: N.E5, beats: 3 }, { freq: N.REST, beats: 1 },
      { freq: N.F5, beats: 1 }, { freq: N.F5, beats: 1 }, { freq: N.F5, beats: 1.5 }, { freq: N.F5, beats: 0.5 },
      { freq: N.F5, beats: 1 }, { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 0.5 }, { freq: N.E5, beats: 0.5 },
      { freq: N.E5, beats: 1 }, { freq: N.D5, beats: 1 }, { freq: N.D5, beats: 1 }, { freq: N.E5, beats: 1 },
      { freq: N.D5, beats: 2 }, { freq: N.G5, beats: 2 },
    ],
  },
  silent: {
    bpm: 92,
    wave: 'triangle',
    volume: 0.036,
    notes: [
      { freq: N.G4, beats: 1.5 }, { freq: N.A4, beats: 0.5 }, { freq: N.G4, beats: 1 }, { freq: N.E5, beats: 2.5 }, { freq: N.REST, beats: 0.5 },
      { freq: N.G4, beats: 1.5 }, { freq: N.A4, beats: 0.5 }, { freq: N.G4, beats: 1 }, { freq: N.E5, beats: 2.5 }, { freq: N.REST, beats: 0.5 },
      { freq: N.D5, beats: 2 }, { freq: N.D5, beats: 1 }, { freq: N.B4, beats: 2.5 }, { freq: N.REST, beats: 0.5 },
      { freq: N.C5, beats: 2 }, { freq: N.C5, beats: 1 }, { freq: N.G4, beats: 2.5 }, { freq: N.REST, beats: 0.5 },
      { freq: N.A4, beats: 2 }, { freq: N.A4, beats: 1 }, { freq: N.C5, beats: 1.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.A4, beats: 1 },
      { freq: N.G4, beats: 1.5 }, { freq: N.A4, beats: 0.5 }, { freq: N.G4, beats: 1 }, { freq: N.E5, beats: 2.5 }, { freq: N.REST, beats: 0.5 },
    ],
  },
  wewish: {
    bpm: 138,
    wave: 'triangle',
    volume: 0.036,
    notes: [
      { freq: N.G4, beats: 1 },
      { freq: N.C5, beats: 1 }, { freq: N.C5, beats: 0.5 }, { freq: N.D5, beats: 0.5 }, { freq: N.C5, beats: 0.5 }, { freq: N.B4, beats: 0.5 },
      { freq: N.A4, beats: 1 }, { freq: N.A4, beats: 1 }, { freq: N.A4, beats: 1 },
      { freq: N.D5, beats: 1 }, { freq: N.D5, beats: 0.5 }, { freq: N.E5, beats: 0.5 }, { freq: N.D5, beats: 0.5 }, { freq: N.C5, beats: 0.5 },
      { freq: N.B4, beats: 1 }, { freq: N.G4, beats: 1 }, { freq: N.G4, beats: 1 },
      { freq: N.E5, beats: 1 }, { freq: N.E5, beats: 0.5 }, { freq: N.F5, beats: 0.5 }, { freq: N.E5, beats: 0.5 }, { freq: N.D5, beats: 0.5 },
      { freq: N.C5, beats: 1 }, { freq: N.A4, beats: 1 }, { freq: N.G4, beats: 0.5 }, { freq: N.G4, beats: 0.5 },
      { freq: N.A4, beats: 1 }, { freq: N.D5, beats: 1 }, { freq: N.B4, beats: 1 }, { freq: N.C5, beats: 2.5 }, { freq: N.REST, beats: 0.5 },
    ],
  },
  carol: {
    bpm: 156,
    wave: 'sine',
    volume: 0.04,
    notes: [
      // Classic Shchedryk / Carol of the Bells 4-note ostinato motif
      { freq: N.B4, beats: 1 }, { freq: N.Bb4, beats: 0.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.G4, beats: 1 },
      { freq: N.B4, beats: 1 }, { freq: N.Bb4, beats: 0.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.G4, beats: 1 },
      { freq: N.B4, beats: 1 }, { freq: N.Bb4, beats: 0.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.G4, beats: 1 },
      { freq: N.B4, beats: 1 }, { freq: N.Bb4, beats: 0.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.G4, beats: 1 },
      { freq: N.D5, beats: 1 }, { freq: N.C5, beats: 0.5 }, { freq: N.D5, beats: 0.5 }, { freq: N.B4, beats: 1 },
      { freq: N.D5, beats: 1 }, { freq: N.C5, beats: 0.5 }, { freq: N.D5, beats: 0.5 }, { freq: N.B4, beats: 1 },
      { freq: N.G5, beats: 1 }, { freq: N.Fs5, beats: 0.5 }, { freq: N.E5, beats: 0.5 }, { freq: N.D5, beats: 1 },
      { freq: N.D5, beats: 1 }, { freq: N.C5, beats: 0.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.A4, beats: 1 },
      { freq: N.B4, beats: 1 }, { freq: N.Bb4, beats: 0.5 }, { freq: N.B4, beats: 0.5 }, { freq: N.G4, beats: 1 },
      { freq: N.REST, beats: 1 },
    ],
  },
};

class FestiveAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private activeMusicNodes = new Set<OscillatorNode>();
  private loopTimer: number | null = null;
  private enabled = false;
  private currentMelody: MelodyId = 'jingle';
  private playGeneration = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public sweep(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    delaySec = 0,
    volume = 0.06,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.linearRampToValueAtTime(freqEnd, t + durationSec);
    gain.gain.setValueAtTime(Math.max(0.0001, volume), t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + durationSec + 0.02);
  }

  private ensureMusicGain(ctx: AudioContext): GainNode {
    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      this.musicGain.gain.setValueAtTime(1, ctx.currentTime);
      this.musicGain.connect(ctx.destination);
    }
    return this.musicGain;
  }

  private playChimeNote(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec: number,
    gen: number,
  ): void {
    if (gen !== this.playGeneration || !this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bus = this.ensureMusicGain(ctx);
    const t = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t);

    const ovGain = ctx.createGain();
    ovGain.gain.setValueAtTime(0.16, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0006, t + Math.max(0.18, durationSec));

    osc.connect(gain);
    overtone.connect(ovGain);
    ovGain.connect(gain);
    gain.connect(bus);

    this.activeMusicNodes.add(osc);
    this.activeMusicNodes.add(overtone);
    const cleanup = () => {
      this.activeMusicNodes.delete(osc);
      this.activeMusicNodes.delete(overtone);
    };
    osc.onended = cleanup;
    overtone.onended = cleanup;

    osc.start(t);
    overtone.start(t);
    osc.stop(t + Math.max(0.2, durationSec) + 0.04);
    overtone.stop(t + Math.max(0.2, durationSec) + 0.04);
  }

  private stopScheduledLoop(): void {
    this.playGeneration += 1;
    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    // Immediately stop every scheduled melody oscillator so mute takes effect in 0 ms
    this.activeMusicNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        // node may already have stopped
      }
      try {
        node.disconnect();
      } catch {
        // ignore disconnect errors
      }
    });
    this.activeMusicNodes.clear();
    if (this.musicGain) {
      try {
        this.musicGain.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.musicGain = null;
    }
  }

  private scheduleCurrentTrack(): void {
    if (!this.enabled) return;
    const gen = this.playGeneration;
    const track = MELODY_TRACKS[this.currentMelody];
    const beatSec = 60 / track.bpm;
    let offsetSec = 0;

    track.notes.forEach((n) => {
      const noteSec = n.beats * beatSec;
      if (n.freq > 0) {
        this.playChimeNote(n.freq, noteSec * 1.15, track.wave, track.volume, offsetSec, gen);
      }
      offsetSec += noteSec;
    });

    const totalMs = Math.max(1200, Math.round((offsetSec + 0.45) * 1000));
    this.loopTimer = window.setTimeout(() => {
      if (this.enabled && gen === this.playGeneration) {
        this.scheduleCurrentTrack();
      }
    }, totalMs);
  }

  public playDoorCreak(): void {
    this.sweep(92, 188, 0.68, 'sawtooth', 0, 0.035);
    this.sweep(138, 124, 0.42, 'triangle', 0.25, 0.025);
  }

  public playWishChime(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.sweep(freq, freq, 0.45, 'triangle', i * 0.09, 0.05);
    });
  }

  public playPaperWrite(): void {
    this.sweep(620, 480, 0.14, 'sine', 0, 0.03);
    this.sweep(740, 560, 0.12, 'sine', 0.08, 0.02);
  }

  public playLampSwitch(on: boolean): void {
    this.sweep(on ? 520 : 410, on ? 780 : 280, 0.06, 'triangle', 0, 0.045);
  }

  public playSleighBells(): void {
    [1318.5, 1567.98, 1760.0, 2093.0, 1760.0, 2093.0].forEach((freq, i) => {
      this.sweep(freq, freq * 1.01, 0.16, 'sine', i * 0.12, 0.028);
    });
  }

  public setMelody(id: MelodyId, startPlaying = false): boolean {
    if (!startPlaying && id === this.currentMelody && this.enabled) {
      return true;
    }
    this.currentMelody = id;
    if (this.enabled || startPlaying) {
      this.stopScheduledLoop();
      this.enabled = true;
      this.scheduleCurrentTrack();
      return true;
    }
    return false;
  }

  public getMelody(): MelodyId {
    return this.currentMelody;
  }

  public toggleMusic(): boolean {
    if (this.enabled) {
      this.enabled = false;
      this.stopScheduledLoop();
      return false;
    }
    this.stopScheduledLoop();
    this.enabled = true;
    this.scheduleCurrentTrack();
    return true;
  }

  public isPlaying(): boolean {
    return this.enabled;
  }

  public dispose(): void {
    this.enabled = false;
    this.stopScheduledLoop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const festiveAudio = new FestiveAudioEngine();
