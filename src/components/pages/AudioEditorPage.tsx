import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Download,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioMixSettings,
  CreativeProject,
  ExportRecord,
  MediaAsset,
} from '../../types/studio';
import {
  DEFAULT_AUDIO_MIX,
  decodeAudioFromUrl,
  extractWaveformPeaks,
  generateSynthesizedToneDemoWav,
  renderProcessedAudioWav,
} from '../../utils/audioEngine';
import { checkGenerativeAdapter } from '../../services/aiClient';
import { MediaUploader } from '../media/MediaUploader';
import { createId, formatBytes, formatTimecode, sanitizeFilename } from '../../utils/id';

interface AudioEditorPageProps {
  project: CreativeProject;
  assets: MediaAsset[];
  onUpdateMix: (mix: AudioMixSettings) => void;
  onUploadMedia: (items: Array<{ asset: MediaAsset; blob: Blob }>) => Promise<unknown>;
  onRecordExport: (rec: ExportRecord) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AudioEditorPage({
  project,
  assets,
  onUpdateMix,
  onUploadMedia,
  onRecordExport,
  onNotify,
}: AudioEditorPageProps) {
  const audioAssets = assets.filter((a) => a.type === 'audio');
  const [selectedId, setSelectedId] = useState<string | null>(audioAssets[0]?.id || null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [adapterNotice, setAdapterNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  const activeAsset = audioAssets.find((a) => a.id === selectedId) || audioAssets[0];
  const mix = project.audioMix || DEFAULT_AUDIO_MIX;

  useEffect(() => {
    if (!activeAsset?.url) {
      setAudioBuffer(null);
      setPeaks([]);
      return;
    }
    let cancelled = false;
    decodeAudioFromUrl(activeAsset.url)
      .then((buf) => {
        if (cancelled) return;
        setAudioBuffer(buf);
        setPeaks(extractWaveformPeaks(buf, 110));
      })
      .catch(() => {
        if (!cancelled) {
          setAudioBuffer(null);
          setPeaks([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeAsset?.url]);

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#060A12';
    ctx.fillRect(0, 0, w, h);

    const bars = peaks.length || 80;
    const gap = w / bars;
    for (let i = 0; i < bars; i++) {
      const p = peaks.length > 0 ? peaks[i] : 0.08 + 0.06 * Math.sin(i * 0.4);
      const barH = Math.max(4, p * h * 0.85 * Math.min(1.2, mix.muted ? 0.1 : mix.volume));
      const x = i * gap;
      ctx.fillStyle = peaks.length > 0 ? '#3B82F6' : '#1C2A45';
      ctx.fillRect(x + 1, (h - barH) / 2, Math.max(2, gap - 2), barH);
    }

    // Center rule
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  }, [peaks, mix.volume, mix.muted]);

  const createDemoTrack = async () => {
    try {
      const blob = await generateSynthesizedToneDemoWav(8);
      const url = URL.createObjectURL(blob);
      const asset: MediaAsset = {
        id: createId('asset'),
        name: 'Ambient_Cinema_Bed_Demo.wav',
        type: 'audio',
        mimeType: 'audio/wav',
        size: blob.size,
        url,
        duration: 8,
        isOriginal: true,
        isDemo: false,
        createdAt: new Date().toISOString(),
      };
      await onUploadMedia([{ asset, blob }]);
      setSelectedId(asset.id);
      onNotify('Created local synthesized demo audio track (8s WAV)', 'success');
    } catch {
      onNotify('Could not synthesize demo track.', 'error');
    }
  };

  const togglePlay = () => {
    if (!audioRef.current || !activeAsset) return;
    audioRef.current.volume = mix.muted ? 0 : Math.min(1, mix.volume);
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setPlaying(true);
    }
  };

  const handleExportWav = async () => {
    if (!audioBuffer || !activeAsset) {
      onNotify('Upload an audio file first to master and export WAV.', 'info');
      return;
    }
    setExporting(true);
    try {
      const res = await renderProcessedAudioWav(audioBuffer, mix);
      const url = URL.createObjectURL(res.blob);
      const filename = `${sanitizeFilename(activeAsset.name.replace(/\.[^.]+$/, ''))}_mastered.wav`;
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      await onRecordExport({
        id: createId('exp'),
        projectId: project.id,
        projectTitle: project.title,
        kind: 'audio',
        format: 'WAV',
        resolution: `${audioBuffer.sampleRate} Hz PCM`,
        aspectRatio: 'Stereo',
        fileSize: res.blob.size,
        duration: res.duration,
        status: 'completed',
        createdAt: new Date().toISOString(),
        downloadUrl: url,
        filename,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'WAV export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1160px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">AI Audio Editor</h1>
            <p className="text-sm text-[#9FB0C9] mt-1">
              Real Web Audio API waveform preview, trim, noise reduction filtering, voice clarity EQ, compression, and WAV export.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={createDemoTrack}
              className="px-3.5 py-2 rounded-lg bg-[#111A2D] hover:bg-[#16223A] border border-[#273A5E] text-xs font-medium text-[#F8FAFC] cursor-pointer whitespace-nowrap"
            >
              Generate Test Tone (WAV)
            </button>
            <button
              type="button"
              onClick={handleExportWav}
              disabled={!audioBuffer || exporting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Rendering...' : 'Export WAV'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Waveform Stage */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <AudioLines className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                    {activeAsset ? activeAsset.name : 'No audio clip loaded'}
                  </span>
                </div>
                {audioBuffer && (
                  <span className="font-mono-tabular text-xs text-[#7F92B0] shrink-0">
                    {formatTimecode(audioBuffer.duration)} · {audioBuffer.sampleRate / 1000} kHz
                  </span>
                )}
              </div>

              <canvas
                ref={waveCanvasRef}
                width={760}
                height={180}
                className="w-full h-[180px] rounded-lg border border-[#1C2A45] block"
              />

              {activeAsset && (
                <>
                  <audio
                    ref={audioRef}
                    src={activeAsset.url}
                    onEnded={() => setPlaying(false)}
                    className="hidden"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={togglePlay}
                        className="w-9 h-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
                      >
                        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateMix({ ...mix, muted: !mix.muted })}
                        className="p-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-[#9FB0C9] hover:text-white cursor-pointer"
                      >
                        {mix.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <span className="font-mono-tabular text-xs text-[#9FB0C9]">
                        {formatBytes(activeAsset.size)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateMix({ ...DEFAULT_AUDIO_MIX })}
                      className="text-xs text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Reset DSP settings
                    </button>
                  </div>
                </>
              )}
            </div>

            <MediaUploader
              accept="audio/*,.mp3,.wav,.aac,.m4a,.ogg,.flac"
              label="Upload MP3, WAV, AAC, or OGG audio"
              onFilesReady={async (items) => {
                await onUploadMedia(items);
                if (items[0]?.asset) setSelectedId(items[0].asset.id);
              }}
            />

            {audioAssets.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#7F92B0]">Audio Tracks ({audioAssets.length})</p>
                {audioAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedId(a.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      a.id === activeAsset?.id
                        ? 'bg-[#2563EB]/15 border-[#3B82F6] text-white'
                        : 'bg-[#0C1220] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
                    }`}
                  >
                    <span className="truncate font-medium">{a.name}</span>
                    <span className="font-mono-tabular text-[11px] text-[#7F92B0] shrink-0">
                      {a.duration ? `${a.duration.toFixed(1)}s` : ''} · {formatBytes(a.size)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* DSP Mastering Controls */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">Mastering & Processing</h2>

              {[
                { key: 'volume', label: 'Output Gain', min: 0, max: 1.5, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
                { key: 'fadeIn', label: 'Fade In', min: 0, max: 4, step: 0.1, fmt: (v: number) => `${v.toFixed(1)}s` },
                { key: 'fadeOut', label: 'Fade Out', min: 0, max: 4, step: 0.1, fmt: (v: number) => `${v.toFixed(1)}s` },
                { key: 'noiseReduction', label: 'Noise Reduction Filter', min: 0, max: 100, step: 1, fmt: (v: number) => `${v}%` },
                { key: 'voiceEnhance', label: 'Voice Clarity EQ (3kHz)', min: 0, max: 100, step: 1, fmt: (v: number) => `${v}%` },
                { key: 'pan', label: 'Stereo Pan', min: -1, max: 1, step: 0.05, fmt: (v: number) => (v === 0 ? 'Center' : v < 0 ? `L ${Math.round(Math.abs(v) * 100)}` : `R ${Math.round(v * 100)}`) },
              ].map((ctrl) => {
                const value = mix[ctrl.key as keyof AudioMixSettings] as number;
                return (
                  <div key={ctrl.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#9FB0C9]">{ctrl.label}</span>
                      <span className="font-mono-tabular text-[#E2E8F0]">{ctrl.fmt(value)}</span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={value}
                      onChange={(e) => onUpdateMix({ ...mix, [ctrl.key]: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>
                );
              })}

              <label className="flex items-center justify-between pt-2 border-t border-[#1C2A45] text-xs cursor-pointer">
                <span className="text-[#E2E8F0]">Dynamics Compressor</span>
                <input
                  type="checkbox"
                  checked={mix.compressor}
                  onChange={(e) => onUpdateMix({ ...mix, compressor: e.target.checked })}
                  className="accent-[#2563EB] w-4 h-4"
                />
              </label>

              {audioBuffer && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1C2A45]">
                  <label className="text-[11px] text-[#7F92B0] space-y-1">
                    <span>Trim Start (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, audioBuffer.duration - 0.5)}
                      step={0.1}
                      value={mix.trimStart}
                      onChange={(e) => onUpdateMix({ ...mix, trimStart: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-xs text-white font-mono-tabular"
                    />
                  </label>
                  <label className="text-[11px] text-[#7F92B0] space-y-1">
                    <span>Trim End (0 = full)</span>
                    <input
                      type="number"
                      min={0}
                      max={audioBuffer.duration}
                      step={0.1}
                      value={mix.trimEnd}
                      onChange={(e) => onUpdateMix({ ...mix, trimEnd: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-xs text-white font-mono-tabular"
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
                <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span>Generative Audio Adapters</span>
              </div>
              <p className="text-[11px] text-[#9FB0C9] leading-relaxed">
                Need AI background music or voiceover synthesis? Check provider readiness below.
              </p>
              <button
                type="button"
                onClick={async () => setAdapterNotice(await checkGenerativeAdapter('generative-audio'))}
                className="w-full py-2 rounded-lg bg-[#111A2D] hover:bg-[#16223A] border border-[#1C2A45] text-xs font-medium text-[#E2E8F0] cursor-pointer"
              >
                Check Lyria / Voiceover Setup
              </button>
              {adapterNotice && (
                <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded-lg p-2.5 leading-relaxed">
                  {adapterNotice}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
