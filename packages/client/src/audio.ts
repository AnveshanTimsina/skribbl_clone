import { Howl } from 'howler';

// No audio assets: each cue is a short synthesized tone as a WAV data URI.
function toneWav(freq: number, ms: number, volume = 0.25): string {
  const sampleRate = 8000;
  const samples = Math.floor((sampleRate * ms) / 1000);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    const fade = Math.min(1, (samples - i) / (sampleRate * 0.02)); // short release
    const s = Math.sin(2 * Math.PI * freq * t) * volume * fade;
    view.setInt16(44 + i * 2, s * 0x7fff, true);
  }
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

const howl = (freq: number, ms: number): Howl => new Howl({ src: [toneWav(freq, ms)], format: ['wav'] });

const sounds = {
  correct: howl(880, 160),
  tick: howl(1000, 50),
  turnEnd: howl(440, 260),
  yourTurn: howl(660, 200),
};
export type SoundName = keyof typeof sounds;

export const soundLog: Record<SoundName, number> = { correct: 0, tick: 0, turnEnd: 0, yourTurn: 0 };

export function playSound(name: SoundName): void {
  try {
    sounds[name].play();
  } catch {
    /* audio device/autoplay may be unavailable in headless — counting still proves wiring */
  }
  soundLog[name] += 1;
  (window as unknown as { __soundLog?: typeof soundLog }).__soundLog = soundLog;
}
