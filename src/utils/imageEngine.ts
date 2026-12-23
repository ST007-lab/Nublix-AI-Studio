import type {
  CanvasOverlayLayer,
  ColorGradePreset,
  DesignCanvasState,
  ImageAdjustments,
} from '../types/studio';

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  preset: 'none',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  exposure: 0,
  sharpness: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
  glow: 0,
  lightLeak: 0,
  glitch: 0,
  cameraShake: 0,
  aspectRatio: 'original',
  rotation: 0,
  flipH: false,
  flipV: false,
  zoom: 1,
};

export const COLOR_GRADE_PRESETS: Record<
  ColorGradePreset,
  { label: string; filter: string; tint?: string; tintOpacity?: number; defaults?: Partial<ImageAdjustments> }
> = {
  none: { label: 'Original', filter: '' },
  cinematic_blue: {
    label: 'Cinematic Blue',
    filter: 'contrast(1.16) saturate(0.92) brightness(0.96)',
    tint: 'rgba(24, 92, 210, 0.22)',
    tintOpacity: 0.22,
    defaults: { contrast: 18, temperature: -24, vignette: 32, grain: 14 },
  },
  teal_orange: {
    label: 'Teal & Orange',
    filter: 'contrast(1.18) saturate(1.16)',
    tint: 'rgba(14, 116, 144, 0.16)',
    tintOpacity: 0.16,
    defaults: { contrast: 22, saturation: 18, temperature: 12, vignette: 24 },
  },
  noir: {
    label: 'Monochrome Noir',
    filter: 'grayscale(1) contrast(1.32) brightness(0.95)',
    defaults: { contrast: 32, saturation: -100, grain: 26, vignette: 42 },
  },
  vivid_commercial: {
    label: 'Vivid Commercial',
    filter: 'contrast(1.14) saturate(1.24) brightness(1.06)',
    defaults: { brightness: 8, contrast: 14, saturation: 24, sharpness: 25 },
  },
  warm_film: {
    label: 'Warm Film',
    filter: 'sepia(0.18) contrast(1.08) saturate(1.1)',
    tint: 'rgba(217, 119, 6, 0.12)',
    tintOpacity: 0.12,
    defaults: { temperature: 22, grain: 22, vignette: 18 },
  },
  obsidian_studio: {
    label: 'Obsidian Studio',
    filter: 'contrast(1.24) brightness(0.92) saturate(0.86)',
    tint: 'rgba(15, 23, 42, 0.2)',
    tintOpacity: 0.2,
    defaults: { contrast: 24, brightness: -8, vignette: 36, sharpness: 30 },
  },
  cool_tech: {
    label: 'Cool Electric',
    filter: 'contrast(1.12) saturate(1.08) hue-rotate(-8deg)',
    tint: 'rgba(37, 99, 235, 0.18)',
    tintOpacity: 0.18,
    defaults: { temperature: -30, glow: 20, contrast: 14 },
  },
  golden_hour: {
    label: 'Golden Hour',
    filter: 'contrast(1.08) saturate(1.22) brightness(1.04)',
    tint: 'rgba(245, 158, 11, 0.18)',
    tintOpacity: 0.18,
    defaults: { temperature: 32, lightLeak: 28, glow: 18 },
  },
};

export function buildCssFilter(adj: ImageAdjustments): string {
  const presetInfo = COLOR_GRADE_PRESETS[adj.preset] || COLOR_GRADE_PRESETS.none;
  const brightness = Math.max(0.2, 1 + (adj.brightness + adj.exposure * 0.7) / 100);
  const contrast = Math.max(0.2, 1 + adj.contrast / 100);
  const saturate = Math.max(0, 1 + adj.saturation / 100);
  const blur = adj.blur > 0 ? `blur(${(adj.blur * 0.35).toFixed(2)}px)` : '';
  const sepia = adj.temperature > 0 ? `sepia(${Math.min(0.65, adj.temperature / 120).toFixed(2)})` : '';
  const hue = adj.temperature < 0 ? `hue-rotate(${Math.max(-28, adj.temperature * 0.35).toFixed(1)}deg)` : '';

  return [
    presetInfo.filter,
    `brightness(${brightness.toFixed(2)})`,
    `contrast(${contrast.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    sepia,
    hue,
    blur,
  ]
    .filter(Boolean)
    .join(' ');
}

export function computeCropRect(
  srcW: number,
  srcH: number,
  aspectRatio: ImageAdjustments['aspectRatio'],
): { sx: number; sy: number; sw: number; sh: number; outW: number; outH: number } {
  if (aspectRatio === 'original') {
    return { sx: 0, sy: 0, sw: srcW, sh: srcH, outW: srcW, outH: srcH };
  }
  const ratios: Record<string, number> = {
    '16:9': 16 / 9,
    '9:16': 9 / 16,
    '1:1': 1,
    '4:5': 4 / 5,
    '4:3': 4 / 3,
  };
  const target = ratios[aspectRatio] || srcW / srcH;
  const current = srcW / srcH;

  if (current > target) {
    const sw = srcH * target;
    return { sx: (srcW - sw) / 2, sy: 0, sw, sh: srcH, outW: Math.round(sw), outH: srcH };
  } else {
    const sh = srcW / target;
    return { sx: 0, sy: (srcH - sh) / 2, sw: srcW, sh, outW: srcW, outH: Math.round(sh) };
  }
}

export function drawEffectsOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  adj: ImageAdjustments,
  timeSec = 0,
): void {
  const presetInfo = COLOR_GRADE_PRESETS[adj.preset];
  if (presetInfo?.tint) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = presetInfo.tint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Cool/Warm color wash from temperature
  if (Math.abs(adj.temperature) > 6) {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle =
      adj.temperature < 0
        ? `rgba(37, 99, 235, ${Math.min(0.28, Math.abs(adj.temperature) / 220)})`
        : `rgba(245, 158, 11, ${Math.min(0.26, adj.temperature / 240)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Cinematic glow bloom
  if (adj.glow > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.05, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, `rgba(96, 165, 250, ${(adj.glow / 100) * 0.24})`);
    grad.addColorStop(0.6, `rgba(37, 99, 235, ${(adj.glow / 100) * 0.08})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Light leak flare
  if (adj.lightLeak > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const lx = w * (0.12 + 0.08 * Math.sin(timeSec * 0.7));
    const grad = ctx.createRadialGradient(lx, h * 0.16, 10, lx, h * 0.24, w * 0.65);
    grad.addColorStop(0, `rgba(59, 130, 246, ${(adj.lightLeak / 100) * 0.4})`);
    grad.addColorStop(0.45, `rgba(245, 158, 11, ${(adj.lightLeak / 100) * 0.2})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Subtle scanline glitch bands
  if (adj.glitch > 0) {
    ctx.save();
    const bands = Math.max(2, Math.round((adj.glitch / 100) * 8));
    const seed = Math.floor(timeSec * 10);
    for (let i = 0; i < bands; i++) {
      const y = ((Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1;
      const bh = 2 + (i % 5);
      ctx.fillStyle = i % 2 === 0
        ? `rgba(59, 130, 246, ${(adj.glitch / 100) * 0.22})`
        : `rgba(244, 63, 94, ${(adj.glitch / 100) * 0.18})`;
      ctx.fillRect(0, y * h, w, bh);
    }
    ctx.restore();
  }

  // Vignette
  if (adj.vignette > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.28,
      w / 2,
      h / 2,
      Math.hypot(w, h) * 0.56,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(2,6,14,${Math.min(0.88, (adj.vignette / 100) * 0.85)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Film grain
  if (adj.grain > 0) {
    ctx.save();
    const density = Math.min(2800, Math.round((w * h * adj.grain) / 55000));
    const alpha = Math.min(0.24, (adj.grain / 100) * 0.22);
    for (let i = 0; i < density; i++) {
      const rx = ((Math.sin((i + 1) * 12.9898 + Math.floor(timeSec * 24) * 3.1) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin((i + 1) * 78.233 + Math.floor(timeSec * 24) * 7.7) * 24634.6345) % 1 + 1) % 1;
      const bright = i % 2 === 0 ? 255 : 0;
      ctx.fillStyle = `rgba(${bright},${bright},${bright},${alpha})`;
      ctx.fillRect(rx * w, ry * h, 2, 2);
    }
    ctx.restore();
  }
}

export function drawOverlayLayers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  layers: CanvasOverlayLayer[],
): void {
  const scale = Math.min(w, h) / 720;
  for (const layer of layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    const x = (layer.xPct / 100) * w;
    const y = (layer.yPct / 100) * h;

    if (layer.kind === 'shape') {
      const sw = ((layer.widthPct ?? 24) / 100) * w;
      const sh = ((layer.heightPct ?? 12) / 100) * h;
      ctx.fillStyle = layer.color;
      ctx.strokeStyle = layer.color;
      if (layer.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(x, y, Math.min(sw, sh) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (layer.shape === 'line') {
        ctx.lineWidth = Math.max(2, 4 * scale);
        ctx.beginPath();
        ctx.moveTo(x - sw / 2, y);
        ctx.lineTo(x + sw / 2, y);
        ctx.stroke();
      } else {
        ctx.fillRect(x - sw / 2, y - sh / 2, sw, sh);
      }
    } else if (layer.kind === 'text' && layer.text) {
      const fs = Math.max(12, Math.round(layer.fontSize * scale));
      ctx.font = `${layer.fontWeight || 700} ${fs}px "${layer.fontFamily || 'Plus Jakarta Sans'}", system-ui, sans-serif`;
      ctx.textAlign = layer.align || 'center';
      ctx.textBaseline = 'middle';

      if (layer.backgroundColor) {
        const metrics = ctx.measureText(layer.text);
        const padX = fs * 0.48;
        const padY = fs * 0.25;
        let bx = x - metrics.width / 2 - padX;
        if (layer.align === 'left') bx = x - padX;
        if (layer.align === 'right') bx = x - metrics.width - padX;
        ctx.fillStyle = layer.backgroundColor;
        ctx.fillRect(bx, y - fs / 2 - padY, metrics.width + padX * 2, fs + padY * 2);
      }

      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 14 * scale;
      ctx.shadowOffsetY = 4 * scale;
      ctx.fillStyle = layer.color || '#F8FAFC';
      ctx.fillText(layer.text, x, y);

      if (layer.subtext) {
        const subFs = Math.max(10, Math.round(fs * 0.36));
        ctx.font = `500 ${subFs}px "DM Sans", system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(226,232,240,0.88)';
        ctx.fillText(layer.subtext, x, y + fs * 0.72);
      }
    }
    ctx.restore();
  }
}

export function renderImageToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  adj: ImageAdjustments,
  layers: CanvasOverlayLayer[],
  maxEdge = 1600,
): void {
  const srcW = img.naturalWidth || 1280;
  const srcH = img.naturalHeight || 720;
  const crop = computeCropRect(srcW, srcH, adj.aspectRatio);

  const rotated90 = Math.abs(adj.rotation % 180) === 90;
  const targetW = rotated90 ? crop.outH : crop.outW;
  const targetH = rotated90 ? crop.outW : crop.outH;
  const scale = Math.min(1, maxEdge / Math.max(targetW, targetH));

  const outW = Math.max(1, Math.round(targetW * scale));
  const outH = Math.max(1, Math.round(targetH * scale));
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, outW, outH);
  ctx.save();
  ctx.filter = buildCssFilter(adj);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((adj.rotation * Math.PI) / 180);
  ctx.scale(adj.flipH ? -adj.zoom : adj.zoom, adj.flipV ? -adj.zoom : adj.zoom);

  const drawW = rotated90 ? outH : outW;
  const drawH = rotated90 ? outW : outH;
  ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Optional mild convolution sharpening on smaller exports
  if (adj.sharpness > 0 && outW * outH <= 1800 * 1800) {
    applySharpen(ctx, outW, outH, adj.sharpness / 100);
  }

  drawEffectsOverlay(ctx, outW, outH, adj, 0);
  drawOverlayLayers(ctx, outW, outH, layers);
}

function applySharpen(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number): void {
  try {
    const srcData = ctx.getImageData(0, 0, w, h);
    const dstData = ctx.createImageData(w, h);
    const s = srcData.data;
    const d = dstData.data;
    const k = Math.min(1.0, amount * 0.65);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          d[idx] = s[idx];
          d[idx + 1] = s[idx + 1];
          d[idx + 2] = s[idx + 2];
          d[idx + 3] = s[idx + 3];
          continue;
        }
        for (let c = 0; c < 3; c++) {
          const center = s[idx + c];
          const blurAvg =
            (s[idx - 4 + c] + s[idx + 4 + c] + s[idx - w * 4 + c] + s[idx + w * 4 + c]) * 0.25;
          d[idx + c] = Math.max(0, Math.min(255, center + (center - blurAvg) * k * 2.2));
        }
        d[idx + 3] = s[idx + 3];
      }
    }
    ctx.putImageData(dstData, 0, 0);
  } catch {
    // Ignore CORS-tainted canvas if ever encountered
  }
}

export async function exportImageBlob(
  imageUrl: string,
  adj: ImageAdjustments,
  layers: CanvasOverlayLayer[],
  format: 'png' | 'jpeg' | 'webp',
  quality = 0.92,
  maxEdge = 2048,
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load source image for export.'));
    el.src = imageUrl;
  });

  const canvas = document.createElement('canvas');
  renderImageToCanvas(canvas, img, adj, layers, maxEdge);
  const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas export produced an empty file.'))),
      mime,
      format === 'png' ? undefined : quality,
    );
  });

  return { blob, width: canvas.width, height: canvas.height };
}

export async function renderDesignToCanvas(
  canvas: HTMLCanvasElement,
  design: DesignCanvasState,
  backgroundImageUrl?: string,
): Promise<void> {
  canvas.width = design.width;
  canvas.height = design.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, design.width, design.height);
  grad.addColorStop(0, design.backgroundStart);
  grad.addColorStop(1, design.backgroundEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, design.width, design.height);

  if (backgroundImageUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('bg load failed'));
        el.src = backgroundImageUrl;
      });
      ctx.save();
      ctx.globalAlpha = design.backgroundOpacity;
      const scale = Math.max(design.width / img.naturalWidth, design.height / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (design.width - dw) / 2, (design.height - dh) / 2, dw, dh);
      ctx.restore();

      const scrim = ctx.createLinearGradient(0, 0, 0, design.height);
      scrim.addColorStop(0, 'rgba(6, 10, 18, 0.25)');
      scrim.addColorStop(0.55, 'rgba(6, 10, 18, 0.45)');
      scrim.addColorStop(1, 'rgba(6, 10, 18, 0.85)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, design.width, design.height);
    } catch {
      // Fallback gracefully to gradient background
    }
  }

  // Subtle architectural grid accent
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  const step = Math.round(design.width / 12);
  for (let x = step; x < design.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, design.height);
    ctx.stroke();
  }
  ctx.restore();

  drawOverlayLayers(ctx, design.width, design.height, design.elements);
}
