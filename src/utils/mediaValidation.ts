import type { MediaType } from '../types/studio';

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'avif']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'm4v', 'ogv', 'mkv']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac', 'webm']);

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024; // 200 MB
export const MAX_AUDIO_BYTES = 60 * 1024 * 1024; // 60 MB

export interface ValidationResult {
  valid: boolean;
  mediaType?: MediaType;
  error?: string;
}

export function classifyMediaFile(file: File): ValidationResult {
  const nameParts = file.name.toLowerCase().split('.');
  const ext = nameParts.length > 1 ? nameParts.pop() || '' : '';
  const mime = (file.type || '').toLowerCase();

  let mediaType: MediaType | undefined;

  if (mime.startsWith('image/') || IMAGE_EXTS.has(ext)) {
    mediaType = 'image';
  } else if (mime.startsWith('video/') || VIDEO_EXTS.has(ext)) {
    mediaType = 'video';
  } else if (mime.startsWith('audio/') || (AUDIO_EXTS.has(ext) && ext !== 'webm')) {
    mediaType = 'audio';
  }

  if (!mediaType) {
    return {
      valid: false,
      error: `Unsupported file type "${file.name}". Upload JPG, PNG, WebP, SVG, MP4, MOV, WebM, MP3, WAV, or AAC.`,
    };
  }

  if (mediaType === 'image' && file.size > MAX_IMAGE_BYTES) {
    return { valid: false, error: `"${file.name}" exceeds the 25 MB image limit.` };
  }
  if (mediaType === 'video' && file.size > MAX_VIDEO_BYTES) {
    return { valid: false, error: `"${file.name}" exceeds the 200 MB browser workspace video limit.` };
  }
  if (mediaType === 'audio' && file.size > MAX_AUDIO_BYTES) {
    return { valid: false, error: `"${file.name}" exceeds the 60 MB audio limit.` };
  }

  return { valid: true, mediaType };
}

export async function isSafeSvgFile(file: File): Promise<boolean> {
  if (!file.name.toLowerCase().endsWith('.svg') && file.type !== 'image/svg+xml') {
    return true;
  }
  const text = await file.text();
  const lowered = text.toLowerCase();
  // Reject script tags, event handlers, or javascript: URIs in uploaded SVGs
  if (
    lowered.includes('<script') ||
    /\son[a-z]+\s*=/i.test(text) ||
    lowered.includes('javascript:') ||
    lowered.includes('<foreignobject')
  ) {
    return false;
  }
  return true;
}

export async function readImageMetadata(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
    img.onerror = () => resolve({ width: 1280, height: 720 });
    img.src = url;
  });
}

export async function readVideoMetadata(
  url: string,
): Promise<{ width: number; height: number; duration: number; thumbnailUrl?: string }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const finish = (thumb?: string) => {
      resolve({
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
        duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10,
        thumbnailUrl: thumb,
      });
    };

    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.4, (video.duration || 1) * 0.1);
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = Math.max(200, Math.round((480 * (video.videoHeight || 720)) / (video.videoWidth || 1280)));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          finish(canvas.toDataURL('image/jpeg', 0.78));
          return;
        }
      } catch {
        // Fallback without thumbnail
      }
      finish();
    };

    video.onerror = () => finish();
    setTimeout(() => finish(), 3500);
    video.src = url;
  });
}

export async function readAudioMetadata(url: string): Promise<{ duration: number }> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      resolve({
        duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 15,
      });
    };
    audio.onerror = () => resolve({ duration: 15 });
    setTimeout(() => resolve({ duration: 15 }), 3000);
    audio.src = url;
  });
}
