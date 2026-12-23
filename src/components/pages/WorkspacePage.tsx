import { useState } from 'react';
import {
  Clapperboard,
  FolderOpen,
  History,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CameraMotionPreset,
  ChatMessage,
  ColorGradePreset,
  CreativeProject,
  EditingOperation,
  EditingPlan,
  EffectLibraryItem,
  ExportRecord,
  MediaAsset,
  Storyboard,
  TransitionStyle,
} from '../../types/studio';
import { COLOR_GRADE_PRESETS } from '../../utils/imageEngine';
import { createId, formatBytes } from '../../utils/id';
import { MediaUploader } from '../media/MediaUploader';
import { ImageCanvasEditor } from '../editor/ImageCanvasEditor';
import { VideoPreviewPlayer } from '../editor/VideoPreviewPlayer';
import { MultitrackTimeline } from '../timeline/MultitrackTimeline';
import { AiAssistantPanel } from '../editor/AiAssistantPanel';
import { EffectsLibraryPanel } from '../editor/EffectsLibraryPanel';
import { StoryboardPanel } from '../editor/StoryboardPanel';
import { HistoryVersionPanel } from '../editor/HistoryVersionPanel';
import { SafeImage } from '../common/SafeImage';

interface WorkspacePageProps {
  project: CreativeProject;
  assets: MediaAsset[];
  forcedMode?: 'video' | 'image';
  onUpdateProject: (updater: (p: CreativeProject) => CreativeProject, pushUndo?: boolean) => void;
  onUploadMedia: (items: Array<{ asset: MediaAsset; blob: Blob }>) => Promise<unknown>;
  onRemoveMedia: (assetId: string) => Promise<void>;
  onExecutePlan: (plan: EditingPlan, prompt: string) => EditingOperation[];
  onRemoveHistoryOp: (opId: string) => void;
  onApplyStoryboard: (sb: Storyboard) => void;
  onRestoreVersion: (versionId: string) => void;
  onRevertOriginal: () => void;
  onRecordExport: (rec: ExportRecord) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function WorkspacePage({
  project,
  assets,
  forcedMode,
  onUpdateProject,
  onUploadMedia,
  onRemoveMedia,
  onExecutePlan,
  onRemoveHistoryOp,
  onApplyStoryboard,
  onRestoreVersion,
  onRevertOriginal,
  onRecordExport,
  onNotify,
}: WorkspacePageProps) {
  const [leftTab, setLeftTab] = useState<'media' | 'effects' | 'storyboard' | 'history'>('media');
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const effectiveMode = forcedMode || (project.mode === 'image' ? 'image' : 'video');
  const showTimeline = effectiveMode !== 'image';

  const handleApplyEffect = (fx: EffectLibraryItem) => {
    onUpdateProject((p) => {
      if (fx.applyKey === 'preset') {
        const preset = fx.applyValue as ColorGradePreset;
        const d = COLOR_GRADE_PRESETS[preset]?.defaults || {};
        return { ...p, adjustments: { ...p.adjustments, ...d, preset } };
      }
      if (fx.applyKey === 'transition') {
        const tr = fx.applyValue as TransitionStyle;
        return {
          ...p,
          clips: p.clips.map((c) =>
            c.kind === 'video' || c.kind === 'image'
              ? { ...c, transitionIn: tr, transitionDuration: 0.65 }
              : c,
          ),
        };
      }
      if (fx.applyKey === 'cameraMotion') {
        const motion = fx.applyValue as CameraMotionPreset;
        return {
          ...p,
          clips: p.clips.map((c) =>
            c.kind === 'video' || c.kind === 'image' ? { ...c, cameraMotion: motion } : c,
          ),
        };
      }
      return {
        ...p,
        adjustments: {
          ...p.adjustments,
          [fx.applyKey]: fx.applyValue,
        },
      };
    });
    onNotify(`Applied ${fx.name}`, 'success');
  };

  const addAssetToTimeline = (asset: MediaAsset) => {
    if (asset.type === 'image' && effectiveMode === 'image') {
      onUpdateProject((p) => ({ ...p, primaryAssetId: asset.id }));
      return;
    }
    onUpdateProject((p) => {
      const cursor = p.clips
        .filter((c) => c.kind === 'video' || c.kind === 'image')
        .reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
      return {
        ...p,
        primaryAssetId: p.primaryAssetId || asset.id,
        clips: [
          ...p.clips,
          {
            id: createId('clp'),
            trackId: asset.type === 'video' ? 'trk_main_video' : asset.type === 'audio' ? 'trk_music' : 'trk_images',
            assetId: asset.id,
            label: asset.name,
            kind: asset.type,
            startTime: asset.type === 'audio' ? 0 : cursor,
            duration: asset.duration || (asset.type === 'image' ? 5 : 10),
            trimIn: 0,
            speed: 1,
            volume: 0.9,
            opacity: 1,
            transitionIn: 'crossfade',
            transitionDuration: 0.6,
            cameraMotion: asset.type === 'image' ? 'slow_zoom_in' : 'none',
            keyframes: [],
          },
        ],
      };
    });
    onNotify(`Added "${asset.name}" to timeline`, 'success');
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[#060A12]">
      {/* Upper 3 zones: Left Drawer + Center Canvas/Preview + Right AI Assistant */}
      <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
        {/* Zone 1: Left Asset & Tools Drawer */}
        <div className="w-full xl:w-[258px] shrink-0 border-b xl:border-b-0 xl:border-r border-[#1C2A45] bg-[#0C1220] flex flex-col max-h-[240px] xl:max-h-none min-h-0">
          <div className="grid grid-cols-4 border-b border-[#1C2A45] p-1 gap-1 shrink-0">
            {[
              { id: 'media', label: 'Media', icon: FolderOpen },
              { id: 'effects', label: 'FX', icon: Sparkles },
              { id: 'storyboard', label: 'Plan', icon: Clapperboard },
              { id: 'history', label: 'Hist', icon: History },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setLeftTab(t.id as typeof leftTab)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                  leftTab === t.id ? 'bg-[#16223A] text-white' : 'text-[#7F92B0] hover:text-[#F8FAFC]'
                }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
            {leftTab === 'media' && (
              <>
                <MediaUploader compact onFilesReady={onUploadMedia} label="Upload media" />
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#7F92B0]">
                    Project Media ({assets.length})
                  </p>
                  {assets.length === 0 ? (
                    <p className="text-[11px] text-[#64748B] leading-relaxed">
                      Upload JPG, PNG, WebP, SVG, MP4, MOV, WebM, MP3, or WAV files. Originals are preserved.
                    </p>
                  ) : (
                    assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="group flex items-center gap-2 rounded-lg border border-[#1C2A45] bg-[#060A12] p-1.5 hover:border-[#273A5E]"
                      >
                        <div className="w-11 h-9 rounded overflow-hidden shrink-0 bg-[#0C1220]">
                          <SafeImage
                            src={asset.type === 'image' ? asset.url : asset.thumbnailUrl}
                            alt={asset.name}
                            fallbackKind={asset.type}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-medium text-[#F8FAFC] truncate">{asset.name}</p>
                          <p className="text-[10px] text-[#7F92B0] capitalize font-mono-tabular">
                            {asset.type} · {formatBytes(asset.size)}
                          </p>
                        </div>
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => addAssetToTimeline(asset)}
                            title="Use in editor / add to timeline"
                            className="p-1 rounded hover:bg-[#16223A] text-[#60A5FA] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          {!asset.isDemo && (
                            <button
                              type="button"
                              onClick={() => onRemoveMedia(asset.id)}
                              title="Delete media"
                              className="p-1 rounded hover:bg-[#16223A] text-[#7F92B0] hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {leftTab === 'effects' && (
              <EffectsLibraryPanel project={project} onApplyEffect={handleApplyEffect} />
            )}

            {leftTab === 'storyboard' && (
              <StoryboardPanel
                project={project}
                assets={assets}
                onApplyStoryboard={onApplyStoryboard}
                onNotify={onNotify}
              />
            )}

            {leftTab === 'history' && (
              <HistoryVersionPanel
                project={project}
                onRestoreVersion={onRestoreVersion}
                onRemoveOp={onRemoveHistoryOp}
                onRevertOriginal={onRevertOriginal}
              />
            )}
          </div>
        </div>

        {/* Zone 2: Center Workspace (Canvas OR Video Player) */}
        <div className="flex-1 flex flex-col min-w-0 min-h-[340px] overflow-hidden">
          {effectiveMode === 'image' ? (
            <ImageCanvasEditor
              project={project}
              assets={assets}
              onChangeAdjustments={(adjustments) => onUpdateProject((p) => ({ ...p, adjustments }))}
              onChangeLayers={(layers) => onUpdateProject((p) => ({ ...p, layers }))}
              onUploadMedia={onUploadMedia}
              onSelectPrimaryAsset={(assetId) => onUpdateProject((p) => ({ ...p, primaryAssetId: assetId }))}
              onExportSuccess={async (info) => {
                await onRecordExport({
                  id: createId('exp'),
                  projectId: project.id,
                  projectTitle: project.title,
                  kind: 'image',
                  format: info.format,
                  resolution: `${info.width}×${info.height}`,
                  aspectRatio: project.adjustments.aspectRatio,
                  fileSize: info.fileSize,
                  status: 'completed',
                  createdAt: new Date().toISOString(),
                  downloadUrl: info.url,
                  filename: info.filename,
                });
              }}
              onNotify={onNotify}
            />
          ) : (
            <VideoPreviewPlayer
              project={project}
              assets={assets}
              currentTime={currentTime}
              onTimeChange={setCurrentTime}
              playing={playing}
              onTogglePlay={() => setPlaying((v) => !v)}
              onExtractFrame={async (asset, blob) => {
                await onUploadMedia([{ asset, blob }]);
              }}
              onNotify={onNotify}
            />
          )}
        </div>

        {/* Zone 3: Right AI Creative Assistant Panel */}
        <div className="w-full xl:w-[328px] shrink-0 border-t xl:border-t-0 xl:border-l border-[#1C2A45] bg-[#0C1220] flex flex-col h-[340px] xl:h-auto min-h-0">
          <AiAssistantPanel
            project={project}
            assets={assets}
            onAddMessage={(msg: ChatMessage) =>
              onUpdateProject((p) => ({ ...p, messages: [...p.messages, msg] }), false)
            }
            onExecutePlan={onExecutePlan}
            onNotify={onNotify}
          />
        </div>
      </div>

      {/* Zone 4: Bottom Multitrack Timeline (Video & Mixed-Media only) */}
      {showTimeline && (
        <MultitrackTimeline
          project={project}
          currentTime={currentTime}
          onTimeChange={setCurrentTime}
          onUpdateTracks={(tracks) => onUpdateProject((p) => ({ ...p, tracks }))}
          onUpdateClips={(clips) => onUpdateProject((p) => ({ ...p, clips }))}
        />
      )}
    </div>
  );
}
