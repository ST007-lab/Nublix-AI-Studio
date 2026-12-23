import type {
  EditingPlan,
  MediaAsset,
  ProviderStatus,
  Storyboard,
} from '../types/studio';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchProviderStatus(): Promise<ProviderStatus[]> {
  const res = await fetch('/api/providers/status');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Could not fetch provider readiness.');
  return (data.providers || []) as ProviderStatus[];
}

export async function generateEditingPlan(payload: {
  prompt: string;
  projectType: string;
  projectTitle: string;
  mediaAssets: MediaAsset[];
  currentState: Record<string, unknown>;
  history: Array<{ role: string; text: string }>;
  previewImageBase64?: string;
  previewImageMimeType?: string;
}): Promise<EditingPlan> {
  const data = await postJson<{ plan: EditingPlan }>('/api/ai/plan', {
    ...payload,
    mediaAssets: payload.mediaAssets.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      duration: a.duration,
      width: a.width,
      height: a.height,
    })),
  });
  return data.plan;
}

export interface MediaAnalysisResult {
  main_subject: string;
  lighting_assessment: string;
  color_palette: string[];
  composition_notes: string;
  scene_mood: string;
  editing_opportunities: Array<{
    title: string;
    description: string;
    suggested_prompt: string;
  }>;
}

export async function analyzeMediaFrame(payload: {
  imageBase64: string;
  mimeType: string;
  mediaName: string;
  question?: string;
}): Promise<MediaAnalysisResult> {
  const data = await postJson<{ analysis: MediaAnalysisResult }>('/api/ai/analyze-media', payload);
  return data.analysis;
}

export async function generateStoryboard(payload: {
  prompt: string;
  durationSeconds: number;
  aspectRatio: string;
  mediaNames: string[];
}): Promise<Storyboard> {
  const data = await postJson<{ storyboard: Storyboard }>('/api/ai/storyboard', payload);
  return data.storyboard;
}

export interface GeneratedDesignResponse {
  title: string;
  background_start: string;
  background_end: string;
  accent_color: string;
  elements: Array<{
    id: string;
    kind: string;
    text?: string;
    color: string;
    font_family?: string;
    font_size?: number;
    font_weight?: number;
    x_pct: number;
    y_pct: number;
    width_pct?: number;
    height_pct?: number;
    opacity: number;
    align?: string;
    shape?: string;
  }>;
}

export async function generateDesignLayout(payload: {
  prompt: string;
  format: string;
  width: number;
  height: number;
}): Promise<GeneratedDesignResponse> {
  const data = await postJson<{ design: GeneratedDesignResponse }>('/api/ai/design-layout', payload);
  return data.design;
}

export async function checkGenerativeAdapter(
  kind: 'generative-image' | 'generative-video' | 'generative-audio',
): Promise<string> {
  const res = await fetch(`/api/providers/${kind}`, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  return data?.message || 'External integration setup required.';
}

export async function imageUrlToCompactBase64(
  url: string,
  maxSize = 512,
): Promise<{ base64: string; mimeType: string } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 512) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 512) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve({ base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
