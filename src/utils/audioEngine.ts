import type { AudioMixSettings } from '../types/studio';

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  volume: 1,
  fadeIn: 0.4,
  fadeOut: 0.6,
  noiseReduction: 0,
  voiceEnhance: 0,
  compressor: false,
  pan: 0,
  trimStart: 0,
  trimEnd: 0,
  muted: false,
};

export async function decodeAudioFromUrl(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to load audio asset.');
  const arr = await res.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arr);
  } finally {
    ctx.close().catch(() => {});
  }
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const ch = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    let max = 0;
    for (let j = 0; j < blockSize && start + j < ch.length; j++) {
      const v = Math.abs(ch[start + j]);
      if (v > max) max = v;
    }
    peaks.push(max);
  }
  return peaks;
}

export async function renderProcessedAudioWav(
  sourceBuffer: AudioBuffer,
  mix: AudioMixSettings,
): Promise<{ blob: Blob; duration: number }> {
  const start = Math.max(0, Math.min(sourceBuffer.duration - 0.1, mix.trimStart || 0));
  const end =
    mix.trimEnd > start + 0.1 && mix.trimEnd <= sourceBuffer.duration
      ? mix.trimEnd
      : sourceBuffer.duration;
  const duration = Math.max(0.2, end - start);
  const sampleRate = sourceBuffer.sampleRate;
  const channels = Math.min(2, sourceBuffer.numberOfChannels);
  const frameCount = Math.ceil(duration * sampleRate);

  const offline = new OfflineAudioContext(channels, frameCount, sampleRate);
  const source = offline.createBufferSource();
  source.buffer = sourceBuffer;

  let currentNode: AudioNode = source;

  // Noise reduction: high-pass to remove low rumble + subtle low-pass hiss roll-off
  if (mix.noiseReduction > 0) {
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 60 + mix.noiseReduction * 1.4;
    hp.Q.value = 0.7;

    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 18000 - mix.noiseReduction * 95;
    lp.Q.value = 0.7;

    currentNode.connect(hp);
    hp.connect(lp);
    currentNode = lp;
  }

  // Voice clarity presence boost around 3 kHz
  if (mix.voiceEnhance > 0) {
    const eq = offline.createBiquadFilter();
    eq.type = 'peaking';
    eq.frequency.value = 3000;
    eq.Q.value = 1.1;
    eq.gain.value = (mix.voiceEnhance / 100) * 8;
    currentNode.connect(eq);
    currentNode = eq;
  }

  if (mix.compressor) {
    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 24;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.16;
    currentNode.connect(comp);
    currentNode = comp;
  }

  const panner = offline.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, mix.pan || 0));
  currentNode.connect(panner);

  const gain = offline.createGain();
  const targetGain = mix.muted ? 0 : Math.max(0, Math.min(1.5, mix.volume));
  const fadeIn = Math.min(duration * 0.45, Math.max(0, mix.fadeIn));
  const fadeOut = Math.min(duration * 0.45, Math.max(0, mix.fadeOut));

  if (fadeIn > 0.01) {
    gain.gain.setValueAtTime(0.0001, 0);
    gain.gain.linearRampToValueAtTime(targetGain, fadeIn);
  } else {
    gain.gain.setValueAtTime(targetGain, 0);
  }

  if (fadeOut > 0.01) {
    gain.gain.setValueAtTime(targetGain, Math.max(fadeIn, duration - fadeOut));
    gain.gain.linearRampToValueAtTime(0.0001, duration);
  }

  panner.connect(gain);
  gain.connect(offline.destination);

  source.start(0, start, duration);
  const rendered = await offline.startRendering();
  const wavBlob = audioBufferToWav(rendered);
  return { blob: wavBlob, duration: rendered.duration };
}

function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function generateSynthesizedToneDemoWav(durationSec = 8): Promise<Blob> {
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, sampleRate * durationSec, sampleRate);
  const master = offline.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(0.26, 1.2);
  master.gain.setValueAtTime(0.26, durationSec - 1.5);
  master.gain.linearRampToValueAtTime(0.001, durationSec);
  master.connect(offline.destination);

  const notes = [110, 164.81, 220, 261.63]; // Deep ambient A minor cinematic chord
  notes.forEach((freq, idx) => {
    const osc = offline.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.value = freq;
    const g = offline.createGain();
    g.gain.value = idx === 0 ? 0.35 : 0.16;
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, 0);
    lp.frequency.linearRampToValueAtTime(1100, durationSec * 0.5);
    lp.frequency.linearRampToValueAtTime(280, durationSec);
    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(0);
    osc.stop(durationSec);
  });

  const rendered = await offline.startRendering();
  return audioBufferToWav(rendered);
}
