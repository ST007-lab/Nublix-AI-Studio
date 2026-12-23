import type {
  CameraMotionPreset,
  CreativeProject,
  ImageAdjustments,
  MediaAsset,
  MotionTitleConfig,
  TimelineClip,
} from '../types/studio';
import { buildCssFilter, drawEffectsOverlay } from './imageEngine';
import { getAspectDimensions } from './id';

export function getProjectDuration(project: CreativeProject): number {
  const clipMax = project.clips.reduce(
    (max, c) => Math.max(max, c.startTime + Math.max(0.5, c.duration)),
    0,
  );
  const titleMax = project.titles.reduce((max, t) => Math.max(max, t.endTime), 0);
  return Math.max(6, clipMax, titleMax);
}

export function drawCameraTransformedMedia(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  progress: number, // 0..1 across clip
  motion: CameraMotionPreset,
  adj: ImageAdjustments,
  transitionIn: string,
  clipLocalTime: number,
  transitionDuration: number,
): void {
  const coverScale = Math.max(outW / Math.max(1, srcW), outH / Math.max(1, srcH));
  let zoom = adj.zoom || 1;
  let panX = 0;
  let panY = 0;

  if (motion === 'slow_zoom_in') {
    zoom *= 1 + progress * 0.14;
  } else if (motion === 'slow_zoom_out') {
    zoom *= 1.14 - progress * 0.14;
  } else if (motion === 'pan_left') {
    zoom *= 1.12;
    panX = (0.5 - progress) * outW * 0.08;
  } else if (motion === 'pan_right') {
    zoom *= 1.12;
    panX = (progress - 0.5) * outW * 0.08;
  } else if (motion === 'dynamic_push') {
    const eased = 1 - Math.pow(1 - progress, 3);
    zoom *= 1.0 + eased * 0.24;
  }

  if (adj.cameraShake > 0) {
    const amp = (adj.cameraShake / 50) * 8;
    panX += Math.sin(clipLocalTime * 27) * amp;
    panY += Math.cos(clipLocalTime * 33) * amp * 0.6;
  }

  // Transition progress
  let alpha = 1;
  let transOffsetX = 0;
  if (transitionIn && transitionIn !== 'none' && transitionDuration > 0 && clipLocalTime < transitionDuration) {
    const t = Math.max(0, Math.min(1, clipLocalTime / transitionDuration));
    const eased = 1 - Math.pow(1 - t, 3);
    if (transitionIn === 'crossfade') alpha = eased;
    if (transitionIn === 'zoom') {
      alpha = eased;
      zoom *= 1.25 - eased * 0.25;
    }
    if (transitionIn === 'slide_left') {
      transOffsetX = (1 - eased) * outW * 0.35;
      alpha = eased;
    }
    if (transitionIn === 'blur' || transitionIn === 'glitch') {
      alpha = eased;
    }
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.filter = buildCssFilter(adj);
  ctx.translate(outW / 2 + panX + transOffsetX, outH / 2 + panY);
  ctx.rotate((adj.rotation * Math.PI) / 180);
  ctx.scale(adj.flipH ? -zoom : zoom, adj.flipV ? -zoom : zoom);

  const dw = srcW * coverScale;
  const dh = srcH * coverScale;
  ctx.drawImage(source, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  if (transitionIn === 'wipe' && transitionDuration > 0 && clipLocalTime < transitionDuration) {
    const t = clipLocalTime / transitionDuration;
    ctx.save();
    ctx.fillStyle = '#060A12';
    ctx.fillRect(outW * t, 0, outW * (1 - t), outH);
    ctx.restore();
  }

  if (transitionIn === 'flash' && transitionDuration > 0 && clipLocalTime < transitionDuration) {
    const t = 1 - clipLocalTime / transitionDuration;
    ctx.save();
    ctx.fillStyle = `rgba(219, 234, 254, ${t * 0.72})`;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }
}

export function drawAnimatedTitle(
  ctx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  title: MotionTitleConfig,
  currentTime: number,
): void {
  if (currentTime < title.startTime || currentTime > title.endTime) return;
  const duration = Math.max(0.5, title.endTime - title.startTime);
  const local = currentTime - title.startTime;
  const introT = Math.min(1, local / Math.min(0.85, duration * 0.35));
  const outroT = Math.min(1, (duration - local) / Math.min(0.65, duration * 0.25));
  const easedIn =
    title.easing === 'linear'
      ? introT
      : title.easing === 'spring'
        ? 1 - Math.cos(introT * Math.PI * 0.5)
        : 1 - Math.pow(1 - introT, 3);
  const opacity = Math.min(easedIn, outroT) * title.opacity;
  const scaleFactor = Math.min(outW, outH) / 720;

  let tx = outW / 2;
  let ty = outH / 2;
  let align: CanvasTextAlign = 'center';

  if (title.position === 'top') ty = outH * 0.2;
  if (title.position === 'bottom') ty = outH * 0.8;
  if (title.position === 'bottom_left') {
    tx = outW * 0.08;
    ty = outH * 0.82;
    align = 'left';
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity));

  // Optional subtle floating blue particles
  if (title.particles) {
    for (let i = 0; i < 20; i++) {
      const px = (((i * 197.3 + currentTime * 22) % 100) / 100) * outW;
      const py = (((i * 83.7 - currentTime * 16 + 100) % 100) / 100) * outH;
      const r = (1.2 + (i % 3)) * scaleFactor;
      ctx.fillStyle = `rgba(96, 165, 250, ${0.25 + (i % 4) * 0.1})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let slideX = 0;
  let slideY = 0;
  let animScale = title.scale || 1;
  let skewY = 0;

  if (title.style === '3d_reveal') {
    slideX = (1 - easedIn) * 60 * scaleFactor;
    skewY = ((1 - easedIn) * 0.14) + ((title.rotationY || 0) * Math.PI) / 180 * 0.25;
    animScale *= 0.92 + easedIn * 0.08;
  } else if (title.style === 'electric_slide') {
    slideX = (1 - easedIn) * -90 * scaleFactor;
  } else if (title.style === 'kinetic') {
    animScale *= 1.18 - easedIn * 0.18;
    slideY = (1 - easedIn) * 24 * scaleFactor;
  } else if (title.style === 'logo_reveal') {
    animScale *= 0.86 + easedIn * 0.14;
  } else if (title.style === 'lower_third') {
    slideX = (1 - easedIn) * -40 * scaleFactor;
  }

  ctx.translate(tx + slideX, ty + slideY);
  ctx.transform(1, skewY, 0, 1, 0, 0);
  ctx.scale(animScale, animScale);

  const fs = Math.max(18, Math.round(title.fontSize * scaleFactor));
  ctx.font = `700 ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  if (title.style === 'lower_third') {
    const metrics = ctx.measureText(title.text);
    const barW = Math.max(220 * scaleFactor, metrics.width + 44 * scaleFactor);
    const barH = (title.subtext ? 76 : 50) * scaleFactor;
    ctx.fillStyle = 'rgba(6, 10, 18, 0.84)';
    ctx.fillRect(-16 * scaleFactor, -barH * 0.5, barW, barH);
    ctx.fillStyle = title.accentColor || '#3B82F6';
    ctx.fillRect(-16 * scaleFactor, -barH * 0.5, 4 * scaleFactor, barH);
  }

  if (title.style === 'logo_reveal') {
    ctx.strokeStyle = title.accentColor || '#3B82F6';
    ctx.lineWidth = Math.max(1.5, 2.5 * scaleFactor);
    ctx.beginPath();
    ctx.moveTo(-120 * scaleFactor * easedIn, fs * 0.85);
    ctx.lineTo(120 * scaleFactor * easedIn, fs * 0.85);
    ctx.stroke();
  }

  // Subtle depth shadow for 3D-style appearance
  if (title.style === '3d_reveal') {
    ctx.fillStyle = 'rgba(29, 78, 216, 0.45)';
    ctx.fillText(title.text, 3 * scaleFactor, 3 * scaleFactor);
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 22 * scaleFactor;
  ctx.fillStyle = title.color || '#F8FAFC';
  ctx.fillText(title.text, 0, title.subtext ? -fs * 0.14 : 0);

  if (title.subtext) {
    const subFs = Math.max(11, Math.round(fs * 0.32));
    ctx.font = `500 ${subFs}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = title.style === 'lower_third' ? '#CBD5E1' : title.accentColor || '#93C5FD';
    ctx.fillText(title.subtext, 0, fs * 0.56);
  }

  ctx.restore();
}

export function renderCompositeFrame(
  ctx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  project: CreativeProject,
  currentTime: number,
  imageCache: Map<string, HTMLImageElement>,
  videoCache: Map<string, HTMLVideoElement>,
  fallbackAsset?: MediaAsset,
): void {
  ctx.fillStyle = '#060A12';
  ctx.fillRect(0, 0, outW, outH);

  const visibleTrackIds = new Set(project.tracks.filter((t) => t.visible).map((t) => t.id));
  const visualClips = project.clips
    .filter(
      (c) =>
        (c.kind === 'video' || c.kind === 'image' || c.kind === 'overlay') &&
        visibleTrackIds.has(c.trackId) &&
        currentTime >= c.startTime &&
        currentTime <= c.startTime + c.duration,
    )
    .sort((a, b) => a.startTime - b.startTime);

  const activeClip: TimelineClip | undefined = visualClips[visualClips.length - 1];

  if (activeClip?.assetId) {
    const progress = Math.max(0, Math.min(1, (currentTime - activeClip.startTime) / Math.max(0.1, activeClip.duration)));
    const localTime = currentTime - activeClip.startTime;
    const vidEl = videoCache.get(activeClip.assetId);
    const imgEl = imageCache.get(activeClip.assetId);

    if (vidEl && vidEl.readyState >= 2) {
      drawCameraTransformedMedia(
        ctx,
        vidEl,
        vidEl.videoWidth || outW,
        vidEl.videoHeight || outH,
        outW,
        outH,
        progress,
        activeClip.cameraMotion,
        project.adjustments,
        activeClip.transitionIn,
        localTime,
        activeClip.transitionDuration,
      );
    } else if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      drawCameraTransformedMedia(
        ctx,
        imgEl,
        imgEl.naturalWidth,
        imgEl.naturalHeight,
        outW,
        outH,
        progress,
        activeClip.cameraMotion,
        project.adjustments,
        activeClip.transitionIn,
        localTime,
        activeClip.transitionDuration,
      );
    }
  } else if (fallbackAsset) {
    const imgEl = imageCache.get(fallbackAsset.id);
    const vidEl = videoCache.get(fallbackAsset.id);
    if (vidEl && vidEl.readyState >= 2) {
      drawCameraTransformedMedia(
        ctx,
        vidEl,
        vidEl.videoWidth || outW,
        vidEl.videoHeight || outH,
        outW,
        outH,
        0,
        'none',
        project.adjustments,
        'none',
        currentTime,
        0,
      );
    } else if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      drawCameraTransformedMedia(
        ctx,
        imgEl,
        imgEl.naturalWidth,
        imgEl.naturalHeight,
        outW,
        outH,
        0,
        'slow_zoom_in',
        project.adjustments,
        'none',
        currentTime,
        0,
      );
    }
  }

  drawEffectsOverlay(ctx, outW, outH, project.adjustments, currentTime);

  // Subtle dark scrim under titles for legibility
  const activeTitles = project.titles.filter((t) => currentTime >= t.startTime && currentTime <= t.endTime);
  if (activeTitles.length > 0) {
    const scrim = ctx.createLinearGradient(0, 0, 0, outH);
    scrim.addColorStop(0, 'rgba(2, 6, 14, 0.12)');
    scrim.addColorStop(0.5, 'rgba(2, 6, 14, 0.25)');
    scrim.addColorStop(1, 'rgba(2, 6, 14, 0.45)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, outW, outH);
  }

  for (const t of activeTitles) {
    drawAnimatedTitle(ctx, outW, outH, t, currentTime);
  }
}

export function extractVideoFrameDataUrl(videoEl: HTMLVideoElement, format: 'png' | 'jpeg' = 'png'): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth || 1280;
    canvas.height = videoEl.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92);
  } catch {
    return null;
  }
}

export async function exportCompositeVideoBlob(
  project: CreativeProject,
  assets: MediaAsset[],
  options: {
    resolution: '720p' | '1080p' | '4k';
    aspectRatio: string;
    fps: number;
    onProgress?: (pct: number) => void;
  },
): Promise<{ blob: Blob; mimeType: string; width: number; height: number; duration: number }> {
  const baseLong = options.resolution === '4k' ? 1920 : options.resolution === '1080p' ? 1440 : 960;
  const { width, height } = getAspectDimensions(options.aspectRatio, baseLong);
  const duration = Math.min(30, getProjectDuration(project));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering context unavailable.');

  // Preload images
  const imageCache = new Map<string, HTMLImageElement>();
  const videoCache = new Map<string, HTMLVideoElement>();

  for (const asset of assets) {
    if (asset.type === 'image') {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('load fail'));
          el.src = asset.url;
        });
        imageCache.set(asset.id, img);
      } catch {
        // skip
      }
    } else if (asset.type === 'video') {
      try {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        vid.playsInline = true;
        vid.src = asset.url;
        await new Promise<void>((resolve) => {
          vid.onloadeddata = () => resolve();
          vid.onerror = () => resolve();
          setTimeout(resolve, 2500);
        });
        videoCache.set(asset.id, vid);
      } catch {
        // skip
      }
    }
  }

  const stream = canvas.captureStream(options.fps || 30);
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const selectedMime = mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: options.resolution === '4k' ? 8_000_000 : options.resolution === '1080p' ? 5_000_000 : 2_800_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const primaryAsset = assets.find((a) => a.id === project.primaryAssetId) || assets[0];

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Video recording failed during export.'));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: selectedMime });
      if (blob.size === 0) {
        reject(new Error('Rendered video blob is empty. Try a shorter duration or 720p.'));
        return;
      }
      resolve({ blob, mimeType: selectedMime, width, height, duration });
    };

    recorder.start(100);
    const startTs = performance.now();

    // Start any video elements
    videoCache.forEach((v) => {
      v.currentTime = 0;
      v.play().catch(() => {});
    });

    const step = () => {
      const elapsedSec = (performance.now() - startTs) / 1000;
      const pct = Math.min(100, Math.round((elapsedSec / duration) * 100));
      options.onProgress?.(pct);
      renderCompositeFrame(ctx, width, height, project, elapsedSec, imageCache, videoCache, primaryAsset);

      if (elapsedSec < duration) {
        requestAnimationFrame(step);
      } else {
        videoCache.forEach((v) => v.pause());
        recorder.stop();
      }
    };
    requestAnimationFrame(step);
  });
}
