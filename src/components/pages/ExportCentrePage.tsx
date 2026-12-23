import { useState } from 'react';
import { AudioLines, CheckCircle2, Download, Film, Image as ImageIcon, Info } from 'lucide-react';
import type { CreativeProject, ExportRecord, MediaAsset } from '../../types/studio';
import { exportImageBlob } from '../../utils/imageEngine';
import { exportCompositeVideoBlob, getProjectDuration } from '../../utils/videoEngine';
import { decodeAudioFromUrl, renderProcessedAudioWav } from '../../utils/audioEngine';
import { createId, formatBytes, formatRelativeDate, sanitizeFilename } from '../../utils/id';

interface ExportCentrePageProps {
  projects: CreativeProject[];
  activeProject: CreativeProject;
  assets: MediaAsset[];
  exportsList: ExportRecord[];
  onRecordExport: (rec: ExportRecord) => Promise<void>;
  onSelectProject: (id: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ExportCentrePage({
  projects,
  activeProject,
  assets,
  exportsList,
  onRecordExport,
  onSelectProject,
  onNotify,
}: ExportCentrePageProps) {
  const [kind, setKind] = useState<'image' | 'video' | 'audio'>(
    activeProject.mode === 'image' ? 'image' : activeProject.mode === 'audio' ? 'audio' : 'video',
  );
  const [resolution, setResolution] = useState<'720p' | '1080p' | '4k'>('1080p');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1' | '4:5'>('16:9');
  const [fps, setFps] = useState<24 | 30>(30);
  const [imageFormat, setImageFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [progress, setProgress] = useState<number | null>(null);
  const [statusText, setStatusText] = useState('');
  const [lastDownload, setLastDownload] = useState<ExportRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const projAssets = assets.filter(
    (a) => activeProject.assetIds.includes(a.id) || a.projectId === activeProject.id,
  );
  const duration = getProjectDuration(activeProject);

  const runExport = async () => {
    setError(null);
    setLastDownload(null);
    setProgress(5);

    try {
      if (kind === 'image') {
        const srcAsset =
          projAssets.find((a) => a.id === activeProject.primaryAssetId && a.type === 'image') ||
          projAssets.find((a) => a.type === 'image') ||
          projAssets.find((a) => a.thumbnailUrl);
        const srcUrl = srcAsset?.type === 'image' ? srcAsset.url : srcAsset?.thumbnailUrl;
        if (!srcUrl) throw new Error('This project has no image asset to export.');

        setStatusText('Rendering Canvas 2D layers and colour grade...');
        setProgress(45);
        const edge = resolution === '4k' ? 3200 : resolution === '1080p' ? 1920 : 1280;
        const res = await exportImageBlob(
          srcUrl,
          { ...activeProject.adjustments, aspectRatio },
          activeProject.layers,
          imageFormat,
          0.92,
          edge,
        );
        const url = URL.createObjectURL(res.blob);
        const ext = imageFormat === 'jpeg' ? 'jpg' : imageFormat;
        const filename = `${sanitizeFilename(activeProject.title)}.${ext}`;
        const rec: ExportRecord = {
          id: createId('exp'),
          projectId: activeProject.id,
          projectTitle: activeProject.title,
          kind: 'image',
          format: ext.toUpperCase(),
          resolution: `${res.width}×${res.height}`,
          aspectRatio,
          fileSize: res.blob.size,
          status: 'completed',
          createdAt: new Date().toISOString(),
          downloadUrl: url,
          filename,
        };
        setProgress(100);
        setStatusText('Export complete');
        setLastDownload(rec);
        await onRecordExport(rec);
      } else if (kind === 'video') {
        setStatusText(`Compositing ${duration.toFixed(1)}s timeline in real time via MediaRecorder...`);
        const res = await exportCompositeVideoBlob(activeProject, projAssets, {
          resolution,
          aspectRatio,
          fps,
          onProgress: (p) => setProgress(p),
        });
        const url = URL.createObjectURL(res.blob);
        const isMp4 = res.mimeType.includes('mp4');
        const ext = isMp4 ? 'mp4' : 'webm';
        const filename = `${sanitizeFilename(activeProject.title)}.${ext}`;
        const rec: ExportRecord = {
          id: createId('exp'),
          projectId: activeProject.id,
          projectTitle: activeProject.title,
          kind: 'video',
          format: ext.toUpperCase(),
          resolution: `${res.width}×${res.height}`,
          aspectRatio,
          fileSize: res.blob.size,
          duration: res.duration,
          status: 'completed',
          createdAt: new Date().toISOString(),
          downloadUrl: url,
          filename,
        };
        setProgress(100);
        setStatusText('Video render complete');
        setLastDownload(rec);
        await onRecordExport(rec);
      } else {
        const audioAsset = projAssets.find((a) => a.type === 'audio');
        if (!audioAsset) {
          throw new Error('No audio asset in this project. Upload an audio file or generate a test WAV in the AI Audio Editor.');
        }
        setStatusText('Decoding and mastering audio via Web Audio API...');
        setProgress(35);
        const buf = await decodeAudioFromUrl(audioAsset.url);
        const res = await renderProcessedAudioWav(buf, activeProject.audioMix);
        const url = URL.createObjectURL(res.blob);
        const filename = `${sanitizeFilename(activeProject.title)}_audio.wav`;
        const rec: ExportRecord = {
          id: createId('exp'),
          projectId: activeProject.id,
          projectTitle: activeProject.title,
          kind: 'audio',
          format: 'WAV',
          resolution: `${buf.sampleRate} Hz PCM`,
          aspectRatio: 'Stereo',
          fileSize: res.blob.size,
          duration: res.duration,
          status: 'completed',
          createdAt: new Date().toISOString(),
          downloadUrl: url,
          filename,
        };
        setProgress(100);
        setStatusText('Audio render complete');
        setLastDownload(rec);
        await onRecordExport(rec);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setError(msg);
      setProgress(null);
      setStatusText('');
      onNotify(msg, 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1160px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">Export Centre</h1>
          <p className="text-sm text-[#9FB0C9] mt-1">
            Render and download real output files directly from your active project using built-in browser encoders.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Export Configurator */}
          <div className="lg:col-span-2 rounded-xl border border-[#1C2A45] bg-[#0C1220] p-6 space-y-5">
            <label className="block space-y-1.5 text-xs">
              <span className="text-[#9FB0C9] font-medium">Project to Export</span>
              <select
                value={activeProject.id}
                onChange={(e) => onSelectProject(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#060A12] border border-[#1C2A45] text-sm text-white"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.type})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'video', label: 'Video', icon: Film },
                { id: 'image', label: 'Image', icon: ImageIcon },
                { id: 'audio', label: 'Audio', icon: AudioLines },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setKind(t.id as 'video' | 'image' | 'audio')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    kind === t.id
                      ? 'bg-[#2563EB]/18 border-[#3B82F6] text-white'
                      : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
                  }`}
                >
                  <t.icon className="w-4 h-4" />
                  {t.label}
                </button>
              ))}
            </div>

            {kind !== 'audio' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="text-[#9FB0C9]">Resolution</span>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as '720p' | '1080p' | '4k')}
                    className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="4k">4K / Hi-Res</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="text-[#9FB0C9]">Aspect Ratio</span>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1' | '4:5')}
                    className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
                  >
                    <option value="16:9">16:9 Landscape</option>
                    <option value="9:16">9:16 Vertical / Reels</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="4:5">4:5 Portrait</option>
                  </select>
                </label>
                {kind === 'video' ? (
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#9FB0C9]">Frame Rate</span>
                    <select
                      value={fps}
                      onChange={(e) => setFps(Number(e.target.value) as 24 | 30)}
                      className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white font-mono-tabular"
                    >
                      <option value={24}>24 fps</option>
                      <option value={30}>30 fps</option>
                    </select>
                  </label>
                ) : (
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#9FB0C9]">Format</span>
                    <select
                      value={imageFormat}
                      onChange={(e) => setImageFormat(e.target.value as 'png' | 'jpeg' | 'webp')}
                      className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white uppercase"
                    >
                      <option value="png">PNG</option>
                      <option value="jpeg">JPG</option>
                      <option value="webp">WebP</option>
                    </select>
                  </label>
                )}
              </div>
            )}

            <div className="flex items-start gap-2 rounded-lg bg-[#060A12] border border-[#1C2A45] p-3 text-[11px] text-[#9FB0C9] leading-relaxed">
              <Info className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
              <span>
                {kind === 'video'
                  ? `Renders ${Math.min(30, duration).toFixed(1)}s using browser Canvas capture + MediaRecorder (MP4 if supported by browser codecs, otherwise WebM). A server FFmpeg worker is required for headless H.264/HEVC encoding.`
                  : kind === 'audio'
                    ? 'Processes gain, fades, noise reduction filtering, voice clarity EQ, and compression to real uncompressed PCM WAV.'
                    : 'Exports a real raster file from the Canvas 2D compositor with all non-destructive grades, VFX, crops, and text layers baked in.'}
              </span>
            </div>

            {progress !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#CBD5E1]">{statusText}</span>
                  <span className="font-mono-tabular text-[#60A5FA]">{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#16223A] overflow-hidden">
                  <div className="h-full bg-[#2563EB] transition-all duration-150" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            {lastDownload?.downloadUrl && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-white">{lastDownload.filename}</p>
                    <p className="text-[11px] text-emerald-200/80 font-mono-tabular">
                      {lastDownload.format} · {lastDownload.resolution} · {formatBytes(lastDownload.fileSize)}
                    </p>
                  </div>
                </div>
                <a
                  href={lastDownload.downloadUrl}
                  download={lastDownload.filename}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Download File
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={runExport}
              disabled={progress !== null && progress < 100}
              className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              {progress !== null && progress < 100 ? 'Rendering Export...' : `Render & Export ${kind.toUpperCase()}`}
            </button>
          </div>

          {/* Export History */}
          <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">Export History</h2>
            {exportsList.length === 0 ? (
              <p className="text-xs text-[#7F92B0]">Completed renders will appear here with format, resolution, and file size metadata.</p>
            ) : (
              <div className="space-y-2">
                {exportsList.map((rec) => (
                  <div key={rec.id} className="rounded-lg bg-[#060A12] border border-[#1C2A45] p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F8FAFC] truncate">{rec.filename}</span>
                      <span className="text-[10px] text-emerald-400 shrink-0">Completed</span>
                    </div>
                    <p className="text-[11px] text-[#7F92B0] font-mono-tabular">
                      {rec.format} · {rec.resolution} · {formatBytes(rec.fileSize)}
                    </p>
                    <p className="text-[10px] text-[#64748B]">{formatRelativeDate(rec.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
