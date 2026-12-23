import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client — never exposed to browser
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getMimeType(value: unknown): string {
  if (typeof value !== 'string') return 'image/jpeg';
  const allowed = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
  ]);
  return allowed.has(value) ? value : 'image/jpeg';
}

function sanitizeBase64(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  // Strip optional data URL prefix
  const cleaned = value.includes(',') ? value.split(',')[1] : value;
  if (!cleaned || cleaned.length > 8_000_000) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(cleaned.replace(/\s+/g, ''))) return null;
  return cleaned.replace(/\s+/g, '');
}

async function callWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (retries <= 0) throw err;
    await new Promise((r) => setTimeout(r, 700));
    return callWithRetry(fn, retries - 1);
  }
}

function formatGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('400')) {
    return {
      status: 400,
      code: 'API_KEY_OR_REQUEST_ERROR',
      message:
        'Gemini rejected the request or API key. Check your GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message:
        'Permission denied by Gemini API. Verify that your GEMINI_API_KEY is valid in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message:
        'Gemini rate limit or quota reached. Wait a moment or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: `AI orchestration request failed: ${raw.slice(0, 260)}`,
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------------------------------------------------------------------
// Health & Provider Readiness API
// ---------------------------------------------------------------------------
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'nublix-ai-studio' });
});

app.get('/api/providers/status', (_req: Request, res: Response) => {
  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
  );
  res.json({
    providers: [
      {
        id: 'gemini_orchestrator',
        name: 'Gemini Creative Orchestrator',
        category: 'intelligence',
        model: 'gemini-helium',
        configured: hasGeminiKey,
        executionMode: 'server_api',
        capabilities: [
          'Prompt interpretation & multi-turn context',
          'Structured JSON editing plans',
          'Multimodal image & frame analysis',
          'Storyboard & scene planning',
          'Design layout & motion presets',
          'Audio mixing plans',
        ],
        setupNote: hasGeminiKey
          ? 'Connected via server-side GEMINI_API_KEY.'
          : 'Configure GEMINI_API_KEY in Settings > Secrets to enable AI planning and media analysis.',
      },
      {
        id: 'canvas_image_engine',
        name: 'Studio Canvas Image Engine',
        category: 'image',
        model: 'local-canvas-2d',
        configured: true,
        executionMode: 'browser_local',
        capabilities: [
          'Non-destructive colour grading & LUT presets',
          'Exposure, contrast, saturation, warmth, tint, clarity',
          'Sharpening, blur, vignette, film grain, glow, light leak, RGB glitch',
          'Crop, aspect ratio framing, rotate, flip & resize',
          'Editable text & geometric shape layers',
          'Real PNG, JPG, and WebP file export',
        ],
        setupNote: 'Built-in engine. Runs locally without external API calls.',
      },
      {
        id: 'canvas_video_engine',
        name: 'Timeline Video Compositor & Exporter',
        category: 'video',
        model: 'html5-canvas-mediarecorder',
        configured: true,
        executionMode: 'browser_local',
        capabilities: [
          'Real-time multitrack video & image sequence preview',
          'Live colour grading, VFX & transitions',
          'Ken Burns camera motion & animated 3D-style titles',
          'Video-to-image frame extraction',
          'Browser WebM/MP4 video rendering & export',
        ],
        setupNote: 'Built-in browser engine. MP4 support depends on browser MediaRecorder codecs.',
      },
      {
        id: 'web_audio_engine',
        name: 'Web Audio Mastering Engine',
        category: 'audio',
        model: 'web-audio-api',
        configured: true,
        executionMode: 'browser_local',
        capabilities: [
          'Real waveform peak extraction',
          'Trim, split, volume gain, fade in & fade out',
          'Noise reduction high-pass/low-pass filtering',
          'Voice clarity presence EQ & dynamics compression',
          'Real PCM WAV file rendering & export',
        ],
        setupNote: 'Built-in browser engine. Processes audio locally in memory.',
      },
      {
        id: 'generative_image_adapter',
        name: 'Generative Image Editing Adapter',
        category: 'image',
        model: 'gemini-3.1-flash-lite-image / gemini-nano-banana-3',
        configured: false,
        executionMode: 'external_adapter',
        requiresBilling: true,
        capabilities: [
          'AI background replacement & removal',
          'Generative object removal & addition',
          'Outpainting / image expansion',
          'Photorealistic restyling & product staging',
        ],
        setupNote:
          'Requires a billing-enabled Gemini API key activated for image generation models. Non-destructive Studio Canvas edits remain active.',
      },
      {
        id: 'generative_video_adapter',
        name: 'Generative Video & Motion Adapter',
        category: 'video',
        model: 'gemini-omni-1.2-flash',
        configured: false,
        executionMode: 'external_adapter',
        requiresBilling: true,
        capabilities: [
          'AI text-to-video generation',
          'AI image-to-video true synthesized motion',
          'Video extension & generative video-to-video edits',
        ],
        setupNote:
          'Requires a billing-enabled Gemini API key activated for Omni Flash video generation. Keyframe camera movement and compositing remain available locally.',
      },
      {
        id: 'generative_audio_adapter',
        name: 'Generative Music & Voice Adapter',
        category: 'audio',
        model: 'lyria-4 / gemini-3.8-flash-tts',
        configured: false,
        executionMode: 'external_adapter',
        requiresBilling: true,
        capabilities: [
          'Full-length soundtrack generation (Lyria 4)',
          'Voiceover speech synthesis',
        ],
        setupNote:
          'Requires a billing-enabled Gemini API key activated for Lyria music generation. Upload your own audio files to mix and master locally.',
      },
      {
        id: 'ffmpeg_server_worker',
        name: 'Server FFmpeg Rendering Worker',
        category: 'rendering',
        model: 'ffmpeg-worker-adapter',
        configured: false,
        executionMode: 'external_adapter',
        capabilities: [
          'Headless H.264/H.265 4K MP4 encoding',
          'High-bitrate MP3 export',
          'Background batch render queues',
        ],
        setupNote:
          'No dedicated FFmpeg worker container is configured in this runtime. Browser Canvas + MediaRecorder (WebM/MP4 where supported) and WAV export are active.',
      },
    ],
  });
});

// ---------------------------------------------------------------------------
// 1. AI Editing Orchestration Engine (/api/ai/plan)
// ---------------------------------------------------------------------------
app.post('/api/ai/plan', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message:
        'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI editing plans.',
    });
    return;
  }

  const {
    prompt,
    projectType = 'mixed',
    projectTitle = 'Untitled Project',
    mediaAssets = [],
    currentState = {},
    history = [],
    previewImageBase64,
    previewImageMimeType,
  } = req.body ?? {};

  if (typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'INVALID_PROMPT', message: 'Please provide an editing prompt.' });
    return;
  }

  if (prompt.length > 4000) {
    res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Prompt must be under 4,000 characters.' });
    return;
  }

  const safeAssets = Array.isArray(mediaAssets)
    ? mediaAssets.slice(0, 20).map((a: Record<string, unknown>) => ({
        id: String(a?.id ?? ''),
        name: String(a?.name ?? ''),
        type: String(a?.type ?? ''),
        duration: typeof a?.duration === 'number' ? a.duration : undefined,
        width: typeof a?.width === 'number' ? a.width : undefined,
        height: typeof a?.height === 'number' ? a.height : undefined,
      }))
    : [];

  const safeHistory = Array.isArray(history)
    ? history.slice(-8).map((h: Record<string, unknown>) => ({
        role: String(h?.role ?? 'user'),
        text: String(h?.text ?? '').slice(0, 400),
      }))
    : [];

  const systemInstruction = `You are the AI Editing Orchestration Engine for NUBLIX AI STUDIO, a professional creative editing suite.
Your job is to interpret natural-language editing instructions and produce a validated, strictly honest JSON editing plan.

CRITICAL HONESTY RULE:
You must ONLY mark an operation as supported: true if our built-in local studio engines (Canvas 2D Image Engine, Timeline Video Compositor, Motion Graphics Engine, Web Audio Engine) can ACTUALLY execute it right now.
Never claim generative pixel replacement, AI object removal, AI background removal/replacement, true AI-synthesized video motion, or AI music generation is executed locally. Mark those supported: false with executor: "external_adapter" and provide a concrete supported alternative (and list them in unsupported_requests).

SUPPORTED LOCAL OPERATION TYPES (supported: true):
1. color_grade (executor: "canvas_engine")
   parameters:
   - preset: "none" | "cinematic_blue" | "teal_orange" | "noir" | "vivid_commercial" | "warm_film" | "obsidian_studio" | "cool_tech" | "golden_hour"
   - brightness: number (-50 to 50)
   - contrast: number (-50 to 80)
   - saturation: number (-100 to 100)
   - temperature: number (-60 to 60, negative = cool/blue, positive = warm)
   - exposure: number (-40 to 40)
   - sharpness: number (0 to 100)
   - blur: number (0 to 20)
2. visual_effect (executor: "canvas_engine")
   parameters:
   - vignette: number (0 to 100)
   - grain: number (0 to 100)
   - glow: number (0 to 100)
   - light_leak: number (0 to 100)
   - glitch: number (0 to 100)
   - camera_shake: number (0 to 50)
3. transform_crop (executor: "canvas_engine")
   parameters:
   - aspect_ratio: "16:9" | "9:16" | "1:1" | "4:5" | "4:3" | "original"
   - rotation: number (degrees, e.g. 0, 90, -90, 180)
   - flip_h: boolean
   - flip_v: boolean
   - zoom: number (1.0 to 2.0)
4. animated_title (executor: "motion_engine")
   parameters:
   - text: string (concise impactful headline)
   - subtext: string (optional subtitle)
   - style: "3d_reveal" | "kinetic" | "lower_third" | "minimal_fade" | "electric_slide" | "logo_reveal"
   - color: string (hex, e.g. "#FFFFFF" or "#3B82F6")
   - position: "center" | "top" | "bottom" | "bottom_left"
   - font_size: number (24 to 120)
   - start_time: number (seconds)
   - end_time: number (seconds)
5. transition (executor: "video_engine")
   parameters:
   - style: "crossfade" | "zoom" | "slide_left" | "wipe" | "blur" | "glitch" | "flash"
   - duration: number (0.2 to 2.5 seconds)
   - target: "all" | "intro" | "outro" | "between_clips"
6. camera_motion (executor: "video_engine")
   parameters:
   - motion: "none" | "slow_zoom_in" | "slow_zoom_out" | "pan_left" | "pan_right" | "dynamic_push"
   - intensity: number (0.05 to 0.35)
7. timeline_edit (executor: "video_engine")
   parameters:
   - action: "set_speed" | "trim_end" | "move_title_to_end" | "set_duration"
   - value: number (e.g. speed 0.5 to 2.0, or seconds)
8. text_layer (executor: "canvas_engine")
   parameters:
   - text: string
   - color: string (hex)
   - font_size: number (18 to 140)
   - x_pct: number (5 to 95)
   - y_pct: number (5 to 95)
   - align: "left" | "center" | "right"
   - style: "headline" | "subhead" | "badge" | "editorial"
9. audio_mix (executor: "audio_engine")
   parameters:
   - volume: number (0 to 1.5)
   - fade_in: number (0 to 5 seconds)
   - fade_out: number (0 to 5 seconds)
   - noise_reduction: number (0 to 100)
   - voice_enhance: number (0 to 100)
   - compressor: boolean

UNSUPPORTED / EXTERNAL ADAPTER OPERATION TYPES (supported: false, executor: "external_adapter"):
- generative_background_replace
- generative_background_remove
- generative_object_remove
- generative_object_add
- generative_image_expand
- generative_video_motion
- generative_music
- generative_voiceover

Return ONLY valid JSON matching the schema. Always keep labels concise and human-readable (plain English, no snake_case). Be specific with parameters tuned to the user's request and current project state.`;

  const contextPayload = {
    projectTitle,
    projectType,
    mediaAssets: safeAssets,
    currentState,
    recentConversation: safeHistory,
    userPrompt: prompt.trim(),
  };

  const validImage = sanitizeBase64(previewImageBase64);
  const inputBlocks = validImage
    ? [
        {
          type: 'image' as const,
          mime_type: getMimeType(previewImageMimeType),
          data: validImage,
        },
        {
          type: 'text' as const,
          text: `Active Project Context:\n${JSON.stringify(contextPayload, null, 2)}\n\nGenerate the structured editing plan for the user's latest prompt.`,
        },
      ]
    : `Active Project Context:\n${JSON.stringify(contextPayload, null, 2)}\n\nGenerate the structured editing plan for the user's latest prompt.`;

  const planSchema = {
    type: 'object',
    properties: {
      project_type: { type: 'string' },
      style: { type: 'string' },
      summary: { type: 'string' },
      assistant_message: { type: 'string' },
      operations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            type: { type: 'string' },
            label: { type: 'string' },
            target_asset_id: { type: 'string' },
            executor: { type: 'string' },
            supported: { type: 'boolean' },
            reversible: { type: 'boolean' },
            start_time: { type: 'number' },
            end_time: { type: 'number' },
            parameters: {
              type: 'object',
              properties: {
                preset: { type: 'string' },
                brightness: { type: 'number' },
                contrast: { type: 'number' },
                saturation: { type: 'number' },
                temperature: { type: 'number' },
                exposure: { type: 'number' },
                sharpness: { type: 'number' },
                blur: { type: 'number' },
                vignette: { type: 'number' },
                grain: { type: 'number' },
                glow: { type: 'number' },
                light_leak: { type: 'number' },
                glitch: { type: 'number' },
                camera_shake: { type: 'number' },
                aspect_ratio: { type: 'string' },
                rotation: { type: 'number' },
                flip_h: { type: 'boolean' },
                flip_v: { type: 'boolean' },
                zoom: { type: 'number' },
                text: { type: 'string' },
                subtext: { type: 'string' },
                style: { type: 'string' },
                color: { type: 'string' },
                position: { type: 'string' },
                font_size: { type: 'number' },
                duration: { type: 'number' },
                target: { type: 'string' },
                motion: { type: 'string' },
                intensity: { type: 'number' },
                action: { type: 'string' },
                value: { type: 'number' },
                x_pct: { type: 'number' },
                y_pct: { type: 'number' },
                align: { type: 'string' },
                volume: { type: 'number' },
                fade_in: { type: 'number' },
                fade_out: { type: 'number' },
                noise_reduction: { type: 'number' },
                voice_enhance: { type: 'number' },
                compressor: { type: 'boolean' },
              },
            },
            alternative_suggestion: { type: 'string' },
          },
          required: ['id', 'type', 'label', 'executor', 'supported', 'reversible', 'parameters'],
        },
      },
      unsupported_requests: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            requested_feature: { type: 'string' },
            reason: { type: 'string' },
            required_integration: { type: 'string' },
            supported_alternative: { type: 'string' },
          },
          required: ['requested_feature', 'reason', 'required_integration', 'supported_alternative'],
        },
      },
      follow_up_suggestions: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: [
      'project_type',
      'style',
      'summary',
      'assistant_message',
      'operations',
      'unsupported_requests',
      'follow_up_suggestions',
    ],
  };

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: inputBlocks,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: planSchema,
        },
      }),
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: 'EMPTY_AI_RESPONSE',
        message: 'Gemini returned an empty response. Please rephrase your editing prompt.',
      });
      return;
    }

    const plan = JSON.parse(text);
    res.json({ plan });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// 2. Multimodal Media Analysis (/api/ai/analyze-media)
// ---------------------------------------------------------------------------
app.post('/api/ai/analyze-media', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  const { imageBase64, mimeType, mediaName = 'Media', question } = req.body ?? {};
  const validImage = sanitizeBase64(imageBase64);
  if (!validImage) {
    res.status(400).json({
      error: 'INVALID_IMAGE',
      message: 'A valid base64 image or extracted video frame is required for visual analysis.',
    });
    return;
  }

  const analysisSchema = {
    type: 'object',
    properties: {
      main_subject: { type: 'string' },
      lighting_assessment: { type: 'string' },
      color_palette: { type: 'array', items: { type: 'string' } },
      composition_notes: { type: 'string' },
      scene_mood: { type: 'string' },
      editing_opportunities: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            suggested_prompt: { type: 'string' },
          },
          required: ['title', 'description', 'suggested_prompt'],
        },
      },
    },
    required: [
      'main_subject',
      'lighting_assessment',
      'color_palette',
      'composition_notes',
      'scene_mood',
      'editing_opportunities',
    ],
  };

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: getMimeType(mimeType),
            data: validImage,
          },
          {
            type: 'text',
            text: question
              ? `Analyze "${String(mediaName).slice(0, 80)}" specifically focusing on: ${String(question).slice(0, 400)}`
              : `Perform a professional cinematography and photography analysis of "${String(mediaName).slice(0, 80)}" and provide 4 actionable editing prompts.`,
          },
        ],
        system_instruction:
          'You are a senior colorist, cinematographer, and creative director at NUBLIX AI STUDIO. Return crisp, practical analysis in JSON.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: analysisSchema,
        },
      }),
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'EMPTY_RESPONSE', message: 'No analysis returned.' });
      return;
    }
    res.json({ analysis: JSON.parse(text) });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// 3. Storyboard & Scene Planner (/api/ai/storyboard)
// ---------------------------------------------------------------------------
app.post('/api/ai/storyboard', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  const { prompt, durationSeconds = 20, aspectRatio = '16:9', mediaNames = [] } = req.body ?? {};
  if (typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'INVALID_PROMPT', message: 'Describe the storyboard you want to generate.' });
    return;
  }

  const safeDuration = Math.min(120, Math.max(5, Number(durationSeconds) || 20));
  const safeMedia = Array.isArray(mediaNames) ? mediaNames.slice(0, 15).map((m) => String(m).slice(0, 60)) : [];

  const storyboardSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      visual_style: { type: 'string' },
      total_duration: { type: 'number' },
      audio_direction: { type: 'string' },
      scenes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            order: { type: 'number' },
            title: { type: 'string' },
            description: { type: 'string' },
            duration: { type: 'number' },
            text_overlay: { type: 'string' },
            motion_style: { type: 'string' },
            transition: { type: 'string' },
            color_preset: { type: 'string' },
            camera_motion: { type: 'string' },
          },
          required: [
            'id',
            'order',
            'title',
            'description',
            'duration',
            'text_overlay',
            'motion_style',
            'transition',
            'color_preset',
            'camera_motion',
          ],
        },
      },
    },
    required: ['title', 'visual_style', 'total_duration', 'audio_direction', 'scenes'],
  };

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Create a cohesive commercial storyboard totaling approximately ${safeDuration} seconds (${aspectRatio}).\nAvailable uploaded assets: ${safeMedia.join(', ') || 'none yet'}.\nBrief: ${prompt.trim().slice(0, 1500)}`,
        system_instruction:
          'You are a commercial film director at NUBLIX AI STUDIO. Generate 3 to 6 crisp storyboard scenes whose durations sum to the requested total. Allowed transition values: crossfade, zoom, slide_left, wipe, blur, glitch, flash. Allowed color_preset values: cinematic_blue, teal_orange, noir, vivid_commercial, warm_film, obsidian_studio, cool_tech, golden_hour. Allowed camera_motion values: slow_zoom_in, slow_zoom_out, pan_left, pan_right, dynamic_push, none. Allowed motion_style values: 3d_reveal, kinetic, lower_third, minimal_fade, electric_slide, logo_reveal.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: storyboardSchema,
        },
      }),
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'EMPTY_RESPONSE', message: 'No storyboard returned.' });
      return;
    }
    res.json({ storyboard: JSON.parse(text) });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// 4. AI Design Studio Composition Generator (/api/ai/design-layout)
// ---------------------------------------------------------------------------
app.post('/api/ai/design-layout', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  const { prompt, format = 'poster', width = 1080, height = 1350 } = req.body ?? {};
  if (typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'INVALID_PROMPT', message: 'Please describe your design.' });
    return;
  }

  const designSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      background_start: { type: 'string' },
      background_end: { type: 'string' },
      accent_color: { type: 'string' },
      elements: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            kind: { type: 'string' },
            text: { type: 'string' },
            color: { type: 'string' },
            font_family: { type: 'string' },
            font_size: { type: 'number' },
            font_weight: { type: 'number' },
            x_pct: { type: 'number' },
            y_pct: { type: 'number' },
            width_pct: { type: 'number' },
            height_pct: { type: 'number' },
            opacity: { type: 'number' },
            align: { type: 'string' },
            shape: { type: 'string' },
          },
          required: ['id', 'kind', 'color', 'x_pct', 'y_pct', 'opacity'],
        },
      },
    },
    required: ['title', 'background_start', 'background_end', 'accent_color', 'elements'],
  };

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Design a professional ${String(format).slice(0, 40)} layout (${Number(width) || 1080}x${Number(height) || 1350}) based on: ${prompt.trim().slice(0, 1000)}`,
        system_instruction:
          'You are a brand graphic designer at NUBLIX AI STUDIO. Return crisp editable layout elements using coordinates as percentages (0-100). kind must be "text" or "shape". shape must be "rect", "circle", or "line". font_family can be "Plus Jakarta Sans", "DM Sans", or "JetBrains Mono". Keep text sharp, balanced, and non-overlapping with premium dark/high-contrast aesthetics.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: designSchema,
        },
      }),
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'EMPTY_RESPONSE', message: 'No design layout returned.' });
      return;
    }
    res.json({ design: JSON.parse(text) });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// 5. External Provider Adapter Endpoints (Honest Integration Requirements)
// ---------------------------------------------------------------------------
app.post('/api/providers/generative-image', (_req: Request, res: Response) => {
  res.status(501).json({
    error: 'INTEGRATION_REQUIRED',
    provider: 'gemini-3.1-flash-lite-image / gemini-nano-banana-3',
    message:
      'Generative image synthesis and pixel-level background/object editing require a billing-enabled Gemini API key activated for image generation models. Use the built-in Studio Canvas tools for immediate non-destructive colour grading, lighting, effects, cropping, and layering.',
  });
});

app.post('/api/providers/generative-video', (_req: Request, res: Response) => {
  res.status(501).json({
    error: 'INTEGRATION_REQUIRED',
    provider: 'gemini-omni-1.2-flash',
    message:
      'AI-synthesized video motion generation requires a billing-enabled Gemini API key activated for Omni Flash. Use keyframe camera motion (zoom/pan) and animated motion graphics in the local Timeline Compositor as an immediate alternative.',
  });
});

app.post('/api/providers/generative-audio', (_req: Request, res: Response) => {
  res.status(501).json({
    error: 'INTEGRATION_REQUIRED',
    provider: 'lyria-4 / gemini-3.8-flash-tts',
    message:
      'AI music generation and voiceover synthesis require a billing-enabled Gemini API key activated for Lyria / TTS models. Upload MP3, WAV, or AAC audio files to trim, master, denoise, and mix locally.',
  });
});

// ---------------------------------------------------------------------------
// Serve Vite in dev or built dist in production
// ---------------------------------------------------------------------------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NUBLIX AI STUDIO server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
