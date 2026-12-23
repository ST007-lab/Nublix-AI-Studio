import { useEffect, useRef, useState } from 'react';
import { Camera, Maximize2, Pause, Play, SkipBack } from 'lucide-react';
import type { CreativeProject, MediaAsset } from '../../types/studio';
import {
  extractVideoFrameDataUrl,
  getProjectDuration,
  renderCompositeFrame,
} from '../../utils/videoEngine';
import { createId, formatTimecode, getAspectDimensions } from '../../utils/id';

interface VideoPreviewPlayerProps {
  project: CreativeProject;
  assets: MediaAsset[];
  currentTime: number;
  onTimeChange: (t: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  onExtractFrame: (asset: MediaAsset, blob: Blob) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function VideoPreviewPlayer({
  project,
  assets,
  currentTime,
  onTimeChange,
  playing,
  onTogglePlay,
  onExtractFrame,
  onNotify,
}: VideoPreviewPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const imageCache = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCache = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [quality, setQuality] = useState<'draft' | 'hd'>('hd');
  const [loadedTick, setLoadedTick] = useState(0);

  const duration = getProjectDuration(project);
  const aspect = project.adjustments.aspectRatio === 'original' ? '16:9' : project.adjustments.aspectRatio;
  const dims = getAspectDimensions(aspect, quality === 'hd' ? 1280 : 768);

  // Preload project images and videos into caches
  useEffect(() => {
    for (const asset of assets) {
      if (asset.type === 'image' && !imageCache.current.has(asset.id)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setLoadedTick((t) => t + 1);
        img.src = asset.url;
        imageCache.current.set(asset.id, img);
      } else if (asset.type === 'video' && !videoCache.current.has(asset.id)) {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.src = asset.url;
        vid.onloadeddata = () => setLoadedTick((t) => t + 1);
        videoCache.current.set(asset.id, vid);
      }
    }
  }, [assets]);

  // Playback RAF loop
  useEffect(() => {
    if (!playing) {
      videoCache.current.forEach((v) => v.pause());
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let cur = currentTime;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      cur += dt;
      if (cur >= duration) {
        cur = 0;
      }
      onTimeChange(cur);

      // Sync video clips loosely during playback
      const activeVidClip = project.clips.find(
        (c) => c.kind === 'video' && c.assetId && cur >= c.startTime && cur <= c.startTime + c.duration,
      );
      if (activeVidClip?.assetId) {
        const vid = videoCache.current.get(activeVidClip.assetId);
        if (vid) {
          vid.playbackRate = Math.max(0.25, Math.min(3, activeVidClip.speed || 1));
          const expected = activeVidClip.trimIn + (cur - activeVidClip.startTime) * (activeVidClip.speed || 1);
          if (Math.abs(vid.currentTime - expected) > 0.35) {
            vid.currentTime = Math.max(0, Math.min(vid.duration || expected, expected));
          }
          if (vid.paused) vid.play().catch(() => {});
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // Intentionally exclude currentTime from deps so loop stays smooth
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, duration, project.clips]);

  // Seek video when paused
  useEffect(() => {
    if (playing) return;
    const activeVidClip = project.clips.find(
      (c) => c.kind === 'video' && c.assetId && currentTime >= c.startTime && currentTime <= c.startTime + c.duration,
    );
    if (activeVidClip?.assetId) {
      const vid = videoCache.current.get(activeVidClip.assetId);
      if (vid && vid.readyState >= 1) {
        const target = Math.max(0, activeVidClip.trimIn + (currentTime - activeVidClip.startTime) * (activeVidClip.speed || 1));
        if (Math.abs(vid.currentTime - target) > 0.08) {
          vid.currentTime = Math.min(vid.duration || target, target);
        }
      }
    }
  }, [currentTime, playing, project.clips]);

  // Draw current composited frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const fallback =
      assets.find((a) => a.id === project.primaryAssetId) ||
      assets.find((a) => a.type === 'video' || a.type === 'image');
    renderCompositeFrame(
      ctx,
      dims.width,
      dims.height,
      project,
      currentTime,
      imageCache.current,
      videoCache.current,
      fallback,
    );
  }, [currentTime, dims.width, dims.height, project, assets, loadedTick]);

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen?.().catch(() => {});
    }
  };

  const handleExtractCurrentFrame = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const activeVidClip = project.clips.find(
      (c) => c.kind === 'video' && c.assetId && currentTime >= c.startTime && currentTime <= c.startTime + c.duration,
    );
    const vidEl = activeVidClip?.assetId ? videoCache.current.get(activeVidClip.assetId) : undefined;
    const dataUrl = vidEl && vidEl.readyState >= 2
      ? extractVideoFrameDataUrl(vidEl, 'png')
      : canvas.toDataURL('image/png');

    if (!dataUrl) {
      onNotify('Could not extract frame from current preview.', 'error');
      return;
    }

    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const asset: MediaAsset = {
      id: createId('asset'),
      name: `Frame_${formatTimecode(currentTime).replace(':', '-')}.png`,
      type: 'image',
      mimeType: 'image/png',
      size: blob.size,
      url,
      thumbnailUrl: url,
      width: canvas.width,
      height: canvas.height,
      isOriginal: true,
      createdAt: new Date().toISOString(),
    };
    await onExtractFrame(asset, blob);
    onNotify(`Extracted frame at ${formatTimecode(currentTime)} to Media Library`, 'success');
  };

  return (
    <div ref={containerRef} className="flex flex-col h-full min-h-0 bg-[#060A12]">
      {/* Canvas viewport */}
      <div className="flex-1 flex items-center justify-center p-4 min-h-0 overflow-hidden">
        <div className="relative max-w-full max-h-full flex items-center justify-center rounded-lg overflow-hidden border border-[#1C2A45] bg-black shadow-2xl">
          <canvas
            ref={canvasRef}
            className="max-w-full max-h-[50vh] w-auto h-auto block"
          />
          {assets.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
              <p className="text-sm font-medium text-[#CBD5E1]">No media clips on timeline yet</p>
              <p className="text-xs text-[#7F92B0] mt-1">Upload videos or images from the left panel to begin previewing</p>
            </div>
          )}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="px-4 py-2.5 bg-[#0C1220] border-t border-[#1C2A45] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onTimeChange(0)}
            title="Jump to start"
            aria-label="Jump to start"
            className="p-1.5 rounded-lg text-[#9FB0C9] hover:text-white hover:bg-[#16223A] cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="w-8 h-8 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <span className="font-mono-tabular text-xs text-[#E2E8F0] ml-1">
            {formatTimecode(currentTime)} <span className="text-[#7F92B0]">/ {formatTimecode(duration)}</span>
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={duration}
          step={0.05}
          value={Math.min(duration, currentTime)}
          onChange={(e) => onTimeChange(Number(e.target.value))}
          aria-label="Seek timeline position"
          className="flex-1 min-w-[120px] max-w-md studio-slider"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExtractCurrentFrame}
            title="Extract current frame to image (Video-to-Image)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#060A12] border border-[#1C2A45] text-[11px] text-[#9FB0C9] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-[#3B82F6]" />
            <span className="hidden sm:inline">Save Frame</span>
          </button>
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as 'draft' | 'hd')}
            aria-label="Preview quality"
            className="px-2 py-1 rounded-md bg-[#060A12] border border-[#1C2A45] text-[11px] text-[#E2E8F0] focus:outline-none cursor-pointer"
          >
            <option value="draft">Draft</option>
            <option value="hd">HD</option>
          </select>
          <button
            type="button"
            onClick={handleFullscreen}
            title="Fullscreen preview"
            aria-label="Fullscreen preview"
            className="p-1.5 rounded-lg text-[#9FB0C9] hover:text-white hover:bg-[#16223A] cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
