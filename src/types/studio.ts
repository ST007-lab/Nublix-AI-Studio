export type NavSection =
  | 'dashboard'
  | 'workspace'
  | 'video'
  | 'image'
  | 'audio'
  | 'motion'
  | 'design'
  | 'projects'
  | 'media'
  | 'templates'
  | 'export'
  | 'settings';

export type ProjectType =
  | 'video'
  | 'image'
  | 'audio'
  | 'motion'
  | 'design'
  | 'mixed';

export type EditingMode = 'video' | 'image' | 'audio' | 'mixed';

export type MediaType = 'image' | 'video' | 'audio';

export type AspectRatioPreset = '16:9' | '9:16' | '1:1' | '4:5' | '4:3' | 'original';

export type ColorGradePreset =
  | 'none'
  | 'cinematic_blue'
  | 'teal_orange'
  | 'noir'
  | 'vivid_commercial'
  | 'warm_film'
  | 'obsidian_studio'
  | 'cool_tech'
  | 'golden_hour';

export type TransitionStyle =
  | 'none'
  | 'crossfade'
  | 'zoom'
  | 'slide_left'
  | 'wipe'
  | 'blur'
  | 'glitch'
  | 'flash';

export type CameraMotionPreset =
  | 'none'
  | 'slow_zoom_in'
  | 'slow_zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'dynamic_push';

export type MotionTitleStyle =
  | '3d_reveal'
  | 'kinetic'
  | 'lower_third'
  | 'minimal_fade'
  | 'electric_slide'
  | 'logo_reveal';

export type TrackType =
  | 'main_video'
  | 'secondary_video'
  | 'images'
  | 'overlays'
  | 'text'
  | 'motion'
  | 'music'
  | 'sfx'
  | 'voiceover';

export interface ImageAdjustments {
  preset: ColorGradePreset;
  brightness: number; // -50..50
  contrast: number; // -50..80
  saturation: number; // -100..100
  temperature: number; // -60..60
  exposure: number; // -40..40
  sharpness: number; // 0..100
  blur: number; // 0..20
  vignette: number; // 0..100
  grain: number; // 0..100
  glow: number; // 0..100
  lightLeak: number; // 0..100
  glitch: number; // 0..100
  cameraShake: number; // 0..50
  aspectRatio: AspectRatioPreset;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  zoom: number;
}

export interface CanvasOverlayLayer {
  id: string;
  kind: 'text' | 'shape';
  text?: string;
  subtext?: string;
  shape?: 'rect' | 'circle' | 'line';
  color: string;
  backgroundColor?: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  xPct: number; // 0..100
  yPct: number; // 0..100
  widthPct?: number;
  heightPct?: number;
  opacity: number; // 0..1
  align: 'left' | 'center' | 'right';
  visible: boolean;
  style?: string;
}

export interface MotionTitleConfig {
  id: string;
  text: string;
  subtext: string;
  style: MotionTitleStyle;
  color: string;
  accentColor: string;
  position: 'center' | 'top' | 'bottom' | 'bottom_left';
  fontSize: number;
  startTime: number;
  endTime: number;
  rotationY: number; // -35..35 for 3D-style perspective
  scale: number;
  opacity: number;
  easing: 'ease-out' | 'spring' | 'linear' | 'ease-in-out';
  particles: boolean;
}

export interface AudioMixSettings {
  volume: number; // 0..1.5
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  noiseReduction: number; // 0..100
  voiceEnhance: number; // 0..100
  compressor: boolean;
  pan: number; // -1..1
  trimStart: number;
  trimEnd: number; // 0 means full duration
  muted: boolean;
}

export interface TimelineKeyframe {
  id: string;
  time: number; // relative to clip start
  property: 'scale' | 'opacity' | 'x' | 'y';
  value: number;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  assetId?: string;
  label: string;
  kind: MediaType | 'text' | 'motion' | 'overlay';
  startTime: number;
  duration: number;
  trimIn: number;
  speed: number;
  volume: number;
  opacity: number;
  transitionIn: TransitionStyle;
  transitionDuration: number;
  cameraMotion: CameraMotionPreset;
  colorPreset?: ColorGradePreset;
  textContent?: string;
  motionConfigId?: string;
  keyframes: TimelineKeyframe[];
}

export interface TimelineTrack {
  id: string;
  type: TrackType;
  name: string;
  visible: boolean;
  locked: boolean;
  muted: boolean;
  volume: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaType;
  mimeType: string;
  size: number;
  url: string; // Object URL or static /src/assets/images/... path
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  isDemo?: boolean;
  isOriginal: boolean;
  storedInDb?: boolean;
  folder?: string;
  createdAt: string;
  projectId?: string;
}

export interface EditingOperation {
  id: string;
  type: string;
  label: string;
  target_asset_id?: string;
  executor: 'canvas_engine' | 'video_engine' | 'motion_engine' | 'audio_engine' | 'external_adapter' | string;
  supported: boolean;
  reversible: boolean;
  start_time?: number;
  end_time?: number;
  parameters: Record<string, string | number | boolean | undefined>;
  status?: 'pending' | 'applied' | 'skipped' | 'failed';
  error?: string;
  alternative_suggestion?: string;
  prompt?: string;
  timestamp?: string;
}

export interface UnsupportedRequest {
  requested_feature: string;
  reason: string;
  required_integration: string;
  supported_alternative: string;
}

export interface EditingPlan {
  project_type: string;
  style: string;
  summary: string;
  assistant_message: string;
  operations: EditingOperation[];
  unsupported_requests: UnsupportedRequest[];
  follow_up_suggestions: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  plan?: EditingPlan;
  status?: 'complete' | 'error' | 'partial';
}

export interface StoryboardScene {
  id: string;
  order: number;
  title: string;
  description: string;
  duration: number;
  text_overlay: string;
  motion_style: MotionTitleStyle | string;
  transition: TransitionStyle | string;
  color_preset: ColorGradePreset | string;
  camera_motion: CameraMotionPreset | string;
}

export interface Storyboard {
  title: string;
  visual_style: string;
  total_duration: number;
  audio_direction: string;
  scenes: StoryboardScene[];
}

export interface DesignCanvasState {
  format: string;
  width: number;
  height: number;
  backgroundStart: string;
  backgroundEnd: string;
  accentColor: string;
  backgroundImageId?: string;
  backgroundOpacity: number;
  elements: CanvasOverlayLayer[];
}

export interface VersionSnapshot {
  id: string;
  label: string;
  prompt?: string;
  timestamp: string;
  adjustments: ImageAdjustments;
  layers: CanvasOverlayLayer[];
  titles: MotionTitleConfig[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  audioMix: AudioMixSettings;
}

export interface ExportRecord {
  id: string;
  projectId: string;
  projectTitle: string;
  kind: 'image' | 'video' | 'audio';
  format: string;
  resolution: string;
  aspectRatio: string;
  fileSize: number;
  duration?: number;
  status: 'completed' | 'failed';
  createdAt: string;
  downloadUrl?: string;
  filename: string;
}

export interface CreativeProject {
  id: string;
  title: string;
  description: string;
  type: ProjectType;
  mode: EditingMode;
  thumbnailUrl: string;
  isDemo: boolean;
  editingStatus: 'draft' | 'in_progress' | 'ready';
  exportStatus: 'not_exported' | 'exported';
  createdAt: string;
  updatedAt: string;
  assetIds: string[];
  primaryAssetId?: string;
  adjustments: ImageAdjustments;
  layers: CanvasOverlayLayer[];
  titles: MotionTitleConfig[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  audioMix: AudioMixSettings;
  design: DesignCanvasState;
  storyboard?: Storyboard;
  messages: ChatMessage[];
  history: EditingOperation[];
  versions: VersionSnapshot[];
}

export interface ProviderStatus {
  id: string;
  name: string;
  category: string;
  model: string;
  configured: boolean;
  executionMode: 'server_api' | 'browser_local' | 'external_adapter';
  requiresBilling?: boolean;
  capabilities: string[];
  setupNote: string;
}

export interface UserProfile {
  displayName: string;
  email: string;
  role: string;
  avatarUrl: string;
  authMode: 'local_prototype';
  plan: 'free' | 'pro' | 'creator' | 'team';
}

export interface CreativeTemplate {
  id: string;
  title: string;
  category: ProjectType;
  aspectRatio: AspectRatioPreset;
  duration?: string;
  description: string;
  thumbnailUrl: string;
  defaultPrompt: string;
  preset: ColorGradePreset;
  titleText: string;
  titleSubtext: string;
}

export interface EffectLibraryItem {
  id: string;
  name: string;
  category: 'cinematic' | 'dynamic' | 'creative' | 'transition';
  description: string;
  applyKey: string;
  applyValue: string | number;
}
