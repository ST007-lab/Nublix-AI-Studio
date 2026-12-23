import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AspectRatioPreset,
  AudioMixSettings,
  CameraMotionPreset,
  CanvasOverlayLayer,
  ColorGradePreset,
  CreativeProject,
  CreativeTemplate,
  DesignCanvasState,
  EditingMode,
  EditingOperation,
  EditingPlan,
  ExportRecord,
  ImageAdjustments,
  MediaAsset,
  MotionTitleConfig,
  MotionTitleStyle,
  NavSection,
  ProjectType,
  ProviderStatus,
  Storyboard,
  TimelineClip,
  TimelineTrack,
  TransitionStyle,
  UserProfile,
  VersionSnapshot,
} from '../types/studio';
import {
  DEFAULT_USER_PROFILE,
  INITIAL_DEMO_ASSETS,
  INITIAL_DEMO_PROJECTS,
  createDefaultTracks,
} from '../data/demoProjects';
import {
  clearAllStudioData,
  deleteMediaFromDb,
  getStorageUsage,
  loadAllMediaFromDb,
  loadExportRecords,
  loadProjectsFromDb,
  loadUserProfile,
  saveExportRecord,
  saveMediaAssetWithBlob,
  saveProjectsToDb,
  saveUserProfile,
} from '../services/storage';
import { fetchProviderStatus } from '../services/aiClient';
import { COLOR_GRADE_PRESETS, DEFAULT_ADJUSTMENTS } from '../utils/imageEngine';
import { DEFAULT_AUDIO_MIX } from '../utils/audioEngine';
import { createId } from '../utils/id';

type ProjectSnapshot = {
  adjustments: ImageAdjustments;
  layers: CanvasOverlayLayer[];
  titles: MotionTitleConfig[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  audioMix: AudioMixSettings;
  design: DesignCanvasState;
};

function takeSnapshot(p: CreativeProject): ProjectSnapshot {
  return JSON.parse(
    JSON.stringify({
      adjustments: p.adjustments,
      layers: p.layers,
      titles: p.titles,
      tracks: p.tracks,
      clips: p.clips,
      audioMix: p.audioMix,
      design: p.design,
    }),
  );
}

export function useStudioState() {
  const [navSection, setNavSection] = useState<NavSection>('dashboard');
  const [projects, setProjects] = useState<CreativeProject[]>(INITIAL_DEMO_PROJECTS);
  const [activeProjectId, setActiveProjectId] = useState<string>(INITIAL_DEMO_PROJECTS[0].id);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(INITIAL_DEMO_ASSETS);
  const [exportsList, setExportsList] = useState<ExportRecord[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [storageInfo, setStorageInfo] = useState({ usedBytes: 0, quotaBytes: 500 * 1024 * 1024, blobCount: 0 });
  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [toast, setToast] = useState<{ id: string; text: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const undoStacks = useRef<Map<string, ProjectSnapshot[]>>(new Map());
  const redoStacks = useRef<Map<string, ProjectSnapshot[]>>(new Map());
  const [historyVersion, setHistoryVersion] = useState(0);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = createId('toast');
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  }, []);

  const refreshStorageInfo = useCallback(async () => {
    const info = await getStorageUsage();
    setStorageInfo(info);
  }, []);

  // Hydrate from IndexedDB & fetch live server provider status
  useEffect(() => {
    let active = true;
    async function boot() {
      const [dbProjects, dbMedia, dbExports, dbProfile] = await Promise.all([
        loadProjectsFromDb(),
        loadAllMediaFromDb(),
        loadExportRecords(),
        loadUserProfile(),
      ]);

      if (!active) return;

      if (dbProjects.length > 0) {
        setProjects(dbProjects);
        setActiveProjectId(dbProjects[0].id);
      }

      if (dbMedia.length > 0) {
        const merged = new Map<string, MediaAsset>();
        for (const demo of INITIAL_DEMO_ASSETS) merged.set(demo.id, demo);
        for (const item of dbMedia) merged.set(item.id, item);
        setMediaAssets(Array.from(merged.values()));
      }

      if (dbExports.length > 0) setExportsList(dbExports);
      if (dbProfile) setProfile(dbProfile);

      setHydrated(true);
      await refreshStorageInfo();
    }

    boot().catch(() => setHydrated(true));
    fetchProviderStatus()
      .then((list) => active && setProviders(list))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [refreshStorageInfo]);

  // Debounced persist of projects to IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    setSaveState('saving');
    const timer = setTimeout(() => {
      saveProjectsToDb(projects)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('saved'));
    }, 350);
    return () => clearTimeout(timer);
  }, [projects, hydrated]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || INITIAL_DEMO_PROJECTS[0],
    [projects, activeProjectId],
  );

  const projectAssets = useMemo(() => {
    const idSet = new Set(activeProject.assetIds);
    return mediaAssets.filter((a) => idSet.has(a.id) || a.projectId === activeProject.id);
  }, [activeProject, mediaAssets]);

  const canUndo = (undoStacks.current.get(activeProject.id)?.length || 0) > 0;
  const canRedo = (redoStacks.current.get(activeProject.id)?.length || 0) > 0;

  const updateProject = useCallback(
    (projectId: string, updater: (p: CreativeProject) => CreativeProject, pushUndo = true) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          if (pushUndo) {
            const stack = undoStacks.current.get(projectId) || [];
            stack.push(takeSnapshot(p));
            if (stack.length > 35) stack.shift();
            undoStacks.current.set(projectId, stack);
            redoStacks.current.set(projectId, []);
            setHistoryVersion((v) => v + 1);
          }
          const updated = updater(p);
          return {
            ...updated,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
    },
    [],
  );

  const updateActiveProject = useCallback(
    (updater: (p: CreativeProject) => CreativeProject, pushUndo = true) => {
      updateProject(activeProject.id, updater, pushUndo);
    },
    [activeProject.id, updateProject],
  );

  const undo = useCallback(() => {
    const stack = undoStacks.current.get(activeProject.id);
    if (!stack || stack.length === 0) return;
    const prevSnap = stack.pop()!;
    const redo = redoStacks.current.get(activeProject.id) || [];
    redo.push(takeSnapshot(activeProject));
    redoStacks.current.set(activeProject.id, redo);
    setHistoryVersion((v) => v + 1);

    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, ...prevSnap, updatedAt: new Date().toISOString() }
          : p,
      ),
    );
    showToast('Undid last change', 'info');
  }, [activeProject, showToast]);

  const redo = useCallback(() => {
    const stack = redoStacks.current.get(activeProject.id);
    if (!stack || stack.length === 0) return;
    const nextSnap = stack.pop()!;
    const undoArr = undoStacks.current.get(activeProject.id) || [];
    undoArr.push(takeSnapshot(activeProject));
    undoStacks.current.set(activeProject.id, undoArr);
    setHistoryVersion((v) => v + 1);

    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, ...nextSnap, updatedAt: new Date().toISOString() }
          : p,
      ),
    );
    showToast('Redid change', 'info');
  }, [activeProject, showToast]);

  const createVersionSnapshot = useCallback(
    (label: string, prompt?: string) => {
      updateActiveProject(
        (p) => {
          const snap: VersionSnapshot = {
            id: createId('ver'),
            label,
            prompt,
            timestamp: new Date().toISOString(),
            adjustments: JSON.parse(JSON.stringify(p.adjustments)),
            layers: JSON.parse(JSON.stringify(p.layers)),
            titles: JSON.parse(JSON.stringify(p.titles)),
            tracks: JSON.parse(JSON.stringify(p.tracks)),
            clips: JSON.parse(JSON.stringify(p.clips)),
            audioMix: JSON.parse(JSON.stringify(p.audioMix)),
          };
          return { ...p, versions: [snap, ...p.versions].slice(0, 20) };
        },
        false,
      );
    },
    [updateActiveProject],
  );

  const restoreVersion = useCallback(
    (versionId: string) => {
      const snap = activeProject.versions.find((v) => v.id === versionId);
      if (!snap) return;
      updateActiveProject((p) => ({
        ...p,
        adjustments: JSON.parse(JSON.stringify(snap.adjustments)),
        layers: JSON.parse(JSON.stringify(snap.layers)),
        titles: JSON.parse(JSON.stringify(snap.titles)),
        tracks: JSON.parse(JSON.stringify(snap.tracks)),
        clips: JSON.parse(JSON.stringify(snap.clips)),
        audioMix: JSON.parse(JSON.stringify(snap.audioMix)),
      }));
      showToast(`Restored version "${snap.label}"`, 'success');
    },
    [activeProject.versions, updateActiveProject, showToast],
  );

  const revertToOriginal = useCallback(() => {
    updateActiveProject((p) => ({
      ...p,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      layers: [],
      titles: [],
      audioMix: { ...DEFAULT_AUDIO_MIX },
    }));
    showToast('Reverted non-destructive edits to original media', 'info');
  }, [updateActiveProject, showToast]);

  const createProject = useCallback(
    (type: ProjectType, title?: string, openAfter = true): CreativeProject => {
      const mode: EditingMode =
        type === 'image' || type === 'design'
          ? 'image'
          : type === 'audio'
            ? 'audio'
            : type === 'mixed'
              ? 'mixed'
              : 'video';

      const labels: Record<ProjectType, string> = {
        video: 'Untitled Video Project',
        image: 'Untitled Image Project',
        audio: 'Untitled Audio Session',
        motion: 'Untitled Motion Sequence',
        design: 'Untitled Design Canvas',
        mixed: 'Untitled Mixed-Media Project',
      };

      const now = new Date().toISOString();
      const proj: CreativeProject = {
        id: createId('proj'),
        title: title?.trim() || labels[type],
        description: 'New editable workspace ready for uploaded media and natural-language prompts.',
        type,
        mode,
        thumbnailUrl: '',
        isDemo: false,
        editingStatus: 'draft',
        exportStatus: 'not_exported',
        createdAt: now,
        updatedAt: now,
        assetIds: [],
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        layers: [],
        titles: [],
        tracks: createDefaultTracks(),
        clips: [],
        audioMix: { ...DEFAULT_AUDIO_MIX },
        design: {
          format: type === 'design' ? 'Event Poster 4:5' : 'YouTube Thumbnail 16:9',
          width: type === 'design' ? 1080 : 1280,
          height: type === 'design' ? 1350 : 720,
          backgroundStart: '#060A12',
          backgroundEnd: '#0E1F3D',
          accentColor: '#3B82F6',
          backgroundOpacity: 0.72,
          elements: [],
        },
        messages: [
          {
            id: createId('msg'),
            role: 'system',
            text: 'Workspace ready. Upload images, video, or audio and describe what you want to create or change.',
            timestamp: now,
            status: 'complete',
          },
        ],
        history: [],
        versions: [],
      };

      setProjects((prev) => [proj, ...prev]);
      setActiveProjectId(proj.id);

      if (openAfter) {
        if (type === 'audio') setNavSection('audio');
        else if (type === 'motion') setNavSection('motion');
        else if (type === 'design') setNavSection('design');
        else if (type === 'image') setNavSection('image');
        else if (type === 'video') setNavSection('video');
        else setNavSection('workspace');
      }
      showToast(`Created "${proj.title}"`, 'success');
      return proj;
    },
    [showToast],
  );

  const createProjectFromTemplate = useCallback(
    (tpl: CreativeTemplate) => {
      const base = createProject(tpl.category, `${tpl.title} Copy`, false);
      const demoMatch = INITIAL_DEMO_ASSETS.find((a) => a.url === tpl.thumbnailUrl);
      const presetCfg = COLOR_GRADE_PRESETS[tpl.preset]?.defaults || {};

      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== base.id) return p;
          const next: CreativeProject = {
            ...p,
            description: tpl.description,
            thumbnailUrl: tpl.thumbnailUrl,
            assetIds: demoMatch ? [demoMatch.id] : [],
            primaryAssetId: demoMatch?.id,
            adjustments: {
              ...DEFAULT_ADJUSTMENTS,
              ...presetCfg,
              preset: tpl.preset,
              aspectRatio: tpl.aspectRatio,
            },
            titles:
              tpl.category === 'video' || tpl.category === 'motion' || tpl.category === 'mixed'
                ? [
                    {
                      id: createId('ttl'),
                      text: tpl.titleText,
                      subtext: tpl.titleSubtext,
                      style: tpl.category === 'motion' ? 'logo_reveal' : '3d_reveal',
                      color: '#F8FAFC',
                      accentColor: '#3B82F6',
                      position: 'center',
                      fontSize: 56,
                      startTime: 0.5,
                      endTime: 5.5,
                      rotationY: 0,
                      scale: 1,
                      opacity: 1,
                      easing: 'ease-out',
                      particles: tpl.category === 'motion',
                    },
                  ]
                : [],
            clips:
              demoMatch && (tpl.category === 'video' || tpl.category === 'motion' || tpl.category === 'mixed')
                ? [
                    {
                      id: createId('clp'),
                      trackId: 'trk_images',
                      assetId: demoMatch.id,
                      label: demoMatch.name,
                      kind: 'image',
                      startTime: 0,
                      duration: 7,
                      trimIn: 0,
                      speed: 1,
                      volume: 1,
                      opacity: 1,
                      transitionIn: 'crossfade',
                      transitionDuration: 0.6,
                      cameraMotion: 'slow_zoom_in',
                      keyframes: [],
                    },
                  ]
                : [],
            design: {
              ...p.design,
              backgroundImageId: demoMatch?.id,
              elements:
                tpl.category === 'design'
                  ? [
                      {
                        id: createId('el'),
                        kind: 'text',
                        text: tpl.titleText,
                        subtext: tpl.titleSubtext,
                        color: '#F8FAFC',
                        fontFamily: 'Plus Jakarta Sans',
                        fontSize: 80,
                        fontWeight: 700,
                        xPct: 50,
                        yPct: 72,
                        opacity: 1,
                        align: 'center',
                        visible: true,
                      },
                    ]
                  : [],
            },
            messages: [
              {
                id: createId('msg'),
                role: 'system',
                text: `Started from template "${tpl.title}". Try prompt: "${tpl.defaultPrompt}"`,
                timestamp: new Date().toISOString(),
                status: 'complete',
              },
            ],
          };
          return next;
        }),
      );

      setActiveProjectId(base.id);
      if (tpl.category === 'design') setNavSection('design');
      else if (tpl.category === 'motion') setNavSection('motion');
      else if (tpl.category === 'image') setNavSection('image');
      else setNavSection('workspace');
      showToast(`Opened template "${tpl.title}"`, 'success');
    },
    [createProject, showToast],
  );

  const duplicateProject = useCallback(
    (id: string) => {
      const target = projects.find((p) => p.id === id);
      if (!target) return;
      const now = new Date().toISOString();
      const copy: CreativeProject = {
        ...JSON.parse(JSON.stringify(target)),
        id: createId('proj'),
        title: `${target.title} (Copy)`,
        isDemo: false,
        exportStatus: 'not_exported',
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [copy, ...prev]);
      showToast(`Duplicated "${target.title}"`, 'success');
    },
    [projects, showToast],
  );

  const renameProject = useCallback((id: string, newTitle: string) => {
    const clean = newTitle.trim();
    if (!clean) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, title: clean, updatedAt: new Date().toISOString() } : p)),
    );
  }, []);

  const deleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.id !== id);
        if (activeProjectId === id && remaining.length > 0) {
          setActiveProjectId(remaining[0].id);
        }
        return remaining.length > 0 ? remaining : INITIAL_DEMO_PROJECTS.slice(0, 1);
      });
      showToast('Project deleted', 'info');
    },
    [activeProjectId, showToast],
  );

  const addUploadedAssets = useCallback(
    async (items: Array<{ asset: MediaAsset; blob: Blob }>, attachToProjectId?: string) => {
      const targetId = attachToProjectId || activeProject.id;
      const savedAssets: MediaAsset[] = [];

      for (const { asset, blob } of items) {
        const fullAsset: MediaAsset = { ...asset, projectId: targetId, isOriginal: true, storedInDb: true };
        await saveMediaAssetWithBlob(fullAsset, blob).catch(() => {});
        savedAssets.push(fullAsset);
      }

      setMediaAssets((prev) => [...savedAssets, ...prev]);
      refreshStorageInfo();

      if (savedAssets.length > 0) {
        const hasVideo = savedAssets.some((a) => a.type === 'video');
        const hasImage = savedAssets.some((a) => a.type === 'image');
        const hasAudio = savedAssets.some((a) => a.type === 'audio');

        updateProject(targetId, (p) => {
          const nextAssetIds = Array.from(new Set([...p.assetIds, ...savedAssets.map((a) => a.id)]));
          const nextClips = [...p.clips];
          let cursor = nextClips
            .filter((c) => c.kind === 'video' || c.kind === 'image')
            .reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);

          for (const a of savedAssets) {
            if (a.type === 'video') {
              nextClips.push({
                id: createId('clp'),
                trackId: 'trk_main_video',
                assetId: a.id,
                label: a.name,
                kind: 'video',
                startTime: cursor,
                duration: Math.max(1, a.duration || 8),
                trimIn: 0,
                speed: 1,
                volume: 1,
                opacity: 1,
                transitionIn: 'crossfade',
                transitionDuration: 0.5,
                cameraMotion: 'none',
                keyframes: [],
              });
              cursor += Math.max(1, a.duration || 8);
            } else if (a.type === 'image') {
              nextClips.push({
                id: createId('clp'),
                trackId: 'trk_images',
                assetId: a.id,
                label: a.name,
                kind: 'image',
                startTime: cursor,
                duration: 5,
                trimIn: 0,
                speed: 1,
                volume: 1,
                opacity: 1,
                transitionIn: 'crossfade',
                transitionDuration: 0.5,
                cameraMotion: 'slow_zoom_in',
                keyframes: [],
              });
              cursor += 5;
            } else if (a.type === 'audio') {
              nextClips.push({
                id: createId('clp'),
                trackId: 'trk_music',
                assetId: a.id,
                label: a.name,
                kind: 'audio',
                startTime: 0,
                duration: Math.max(2, a.duration || 12),
                trimIn: 0,
                speed: 1,
                volume: 0.85,
                opacity: 1,
                transitionIn: 'none',
                transitionDuration: 0,
                cameraMotion: 'none',
                keyframes: [],
              });
            }
          }

          const firstVisual = savedAssets.find((a) => a.type === 'video' || a.type === 'image');
          const nextMode: EditingMode =
            (hasVideo && hasImage) || ((hasVideo || hasImage) && hasAudio && p.assetIds.length > 0)
              ? 'mixed'
              : !p.primaryAssetId && hasVideo
                ? 'video'
                : !p.primaryAssetId && hasImage
                  ? 'image'
                  : !p.primaryAssetId && hasAudio
                    ? 'audio'
                    : p.mode;

          return {
            ...p,
            assetIds: nextAssetIds,
            primaryAssetId: p.primaryAssetId || firstVisual?.id || savedAssets[0].id,
            thumbnailUrl: p.thumbnailUrl || firstVisual?.thumbnailUrl || (firstVisual?.type === 'image' ? firstVisual.url : ''),
            mode: nextMode,
            clips: nextClips,
            design: {
              ...p.design,
              backgroundImageId: p.design.backgroundImageId || (hasImage ? savedAssets.find((a) => a.type === 'image')?.id : undefined),
            },
          };
        });

        showToast(`Uploaded ${savedAssets.length} media file${savedAssets.length > 1 ? 's' : ''}`, 'success');
      }
      return savedAssets;
    },
    [activeProject.id, refreshStorageInfo, showToast, updateProject],
  );

  const removeMediaAsset = useCallback(
    async (assetId: string) => {
      const target = mediaAssets.find((a) => a.id === assetId);
      if (target?.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      await deleteMediaFromDb(assetId).catch(() => {});
      setMediaAssets((prev) => prev.filter((a) => a.id !== assetId));
      setProjects((prev) =>
        prev.map((p) => ({
          ...p,
          assetIds: p.assetIds.filter((id) => id !== assetId),
          primaryAssetId: p.primaryAssetId === assetId ? p.assetIds.find((id) => id !== assetId) : p.primaryAssetId,
          clips: p.clips.filter((c) => c.assetId !== assetId),
        })),
      );
      refreshStorageInfo();
      showToast('Removed media file', 'info');
    },
    [mediaAssets, refreshStorageInfo, showToast],
  );

  // Execute a validated Gemini EditingPlan against the active project
  const applyEditingPlan = useCallback(
    (plan: EditingPlan, prompt: string): EditingOperation[] => {
      const executedOps: EditingOperation[] = [];
      const now = new Date().toISOString();

      updateActiveProject((p) => {
        const nextAdj: ImageAdjustments = { ...p.adjustments };
        const nextLayers: CanvasOverlayLayer[] = [...p.layers];
        const nextTitles: MotionTitleConfig[] = [...p.titles];
        const nextClips: TimelineClip[] = [...p.clips];
        const nextAudio: AudioMixSettings = { ...p.audioMix };

        for (const op of plan.operations) {
          const params = op.parameters || {};
          if (!op.supported || op.executor === 'external_adapter') {
            executedOps.push({
              ...op,
              status: 'skipped',
              error: op.alternative_suggestion || 'Requires external generative provider.',
              prompt,
              timestamp: now,
            });
            continue;
          }

          try {
            if (op.type === 'color_grade') {
              const preset = params.preset as ColorGradePreset | undefined;
              if (preset && COLOR_GRADE_PRESETS[preset]) {
                nextAdj.preset = preset;
                const d = COLOR_GRADE_PRESETS[preset].defaults;
                if (d) Object.assign(nextAdj, d);
              }
              if (typeof params.brightness === 'number') nextAdj.brightness = params.brightness;
              if (typeof params.contrast === 'number') nextAdj.contrast = params.contrast;
              if (typeof params.saturation === 'number') nextAdj.saturation = params.saturation;
              if (typeof params.temperature === 'number') nextAdj.temperature = params.temperature;
              if (typeof params.exposure === 'number') nextAdj.exposure = params.exposure;
              if (typeof params.sharpness === 'number') nextAdj.sharpness = Math.max(0, Math.min(100, params.sharpness));
              if (typeof params.blur === 'number') nextAdj.blur = Math.max(0, Math.min(20, params.blur));
            } else if (op.type === 'visual_effect') {
              if (typeof params.vignette === 'number') nextAdj.vignette = Math.max(0, Math.min(100, params.vignette));
              if (typeof params.grain === 'number') nextAdj.grain = Math.max(0, Math.min(100, params.grain));
              if (typeof params.glow === 'number') nextAdj.glow = Math.max(0, Math.min(100, params.glow));
              if (typeof params.light_leak === 'number') nextAdj.lightLeak = Math.max(0, Math.min(100, params.light_leak));
              if (typeof params.glitch === 'number') nextAdj.glitch = Math.max(0, Math.min(100, params.glitch));
              if (typeof params.camera_shake === 'number') nextAdj.cameraShake = Math.max(0, Math.min(50, params.camera_shake));
            } else if (op.type === 'transform_crop') {
              if (typeof params.aspect_ratio === 'string') {
                nextAdj.aspectRatio = params.aspect_ratio as AspectRatioPreset;
              }
              if (typeof params.rotation === 'number') nextAdj.rotation = params.rotation;
              if (typeof params.flip_h === 'boolean') nextAdj.flipH = params.flip_h;
              if (typeof params.flip_v === 'boolean') nextAdj.flipV = params.flip_v;
              if (typeof params.zoom === 'number') nextAdj.zoom = Math.max(1, Math.min(2, params.zoom));
            } else if (op.type === 'animated_title') {
              const id = createId('ttl');
              const startT = typeof op.start_time === 'number' ? op.start_time : typeof params.start_time === 'number' ? params.start_time : 0.4;
              const endT = typeof op.end_time === 'number' ? op.end_time : typeof params.end_time === 'number' ? params.end_time : startT + 4.2;
              const titleObj: MotionTitleConfig = {
                id,
                text: String(params.text || p.title).toUpperCase().slice(0, 48),
                subtext: String(params.subtext || ''),
                style: (String(params.style || '3d_reveal') as MotionTitleStyle),
                color: String(params.color || '#F8FAFC'),
                accentColor: '#3B82F6',
                position: (String(params.position || 'center') as MotionTitleConfig['position']),
                fontSize: typeof params.font_size === 'number' ? params.font_size : 56,
                startTime: startT,
                endTime: Math.max(startT + 1.5, endT),
                rotationY: params.style === '3d_reveal' ? -8 : 0,
                scale: 1,
                opacity: 1,
                easing: 'ease-out',
                particles: params.style === '3d_reveal' || params.style === 'logo_reveal',
              };
              nextTitles.push(titleObj);
              nextClips.push({
                id: createId('clp'),
                trackId: 'trk_motion',
                label: `Title: ${titleObj.text}`,
                kind: 'motion',
                startTime: titleObj.startTime,
                duration: titleObj.endTime - titleObj.startTime,
                trimIn: 0,
                speed: 1,
                volume: 1,
                opacity: 1,
                transitionIn: 'none',
                transitionDuration: 0,
                cameraMotion: 'none',
                motionConfigId: id,
                keyframes: [],
              });
            } else if (op.type === 'transition') {
              const style = String(params.style || 'crossfade') as TransitionStyle;
              const dur = typeof params.duration === 'number' ? Math.max(0.2, Math.min(2.5, params.duration)) : 0.65;
              nextClips.forEach((c, idx) => {
                if (c.kind === 'video' || c.kind === 'image') {
                  if (params.target === 'intro' && idx > 0) return;
                  c.transitionIn = style;
                  c.transitionDuration = dur;
                }
              });
            } else if (op.type === 'camera_motion') {
              const motion = String(params.motion || 'slow_zoom_in') as CameraMotionPreset;
              nextClips.forEach((c) => {
                if (c.kind === 'video' || c.kind === 'image') {
                  c.cameraMotion = motion;
                }
              });
            } else if (op.type === 'timeline_edit') {
              const action = String(params.action || '');
              const val = typeof params.value === 'number' ? params.value : 1;
              if (action === 'set_speed') {
                nextClips.forEach((c) => {
                  if (c.kind === 'video') c.speed = Math.max(0.25, Math.min(3, val));
                });
              } else if (action === 'move_title_to_end' && nextTitles.length > 0) {
                const maxEnd = nextClips
                  .filter((c) => c.kind === 'video' || c.kind === 'image')
                  .reduce((m, c) => Math.max(m, c.startTime + c.duration), 8);
                const lastTitle = nextTitles[nextTitles.length - 1];
                const dur = Math.max(2, lastTitle.endTime - lastTitle.startTime);
                lastTitle.startTime = Math.max(0, maxEnd - Math.min(5, dur));
                lastTitle.endTime = maxEnd;
                const linkedClip = nextClips.find((c) => c.motionConfigId === lastTitle.id);
                if (linkedClip) {
                  linkedClip.startTime = lastTitle.startTime;
                  linkedClip.duration = lastTitle.endTime - lastTitle.startTime;
                }
              } else if (action === 'trim_end' && val > 1) {
                const visual = nextClips.filter((c) => c.kind === 'video' || c.kind === 'image');
                const last = visual[visual.length - 1];
                if (last) last.duration = Math.max(1, val);
              }
            } else if (op.type === 'text_layer') {
              nextLayers.push({
                id: createId('lyr'),
                kind: 'text',
                text: String(params.text || 'NUBLIX'),
                color: String(params.color || '#F8FAFC'),
                fontFamily: 'Plus Jakarta Sans',
                fontSize: typeof params.font_size === 'number' ? params.font_size : 48,
                fontWeight: 700,
                xPct: typeof params.x_pct === 'number' ? params.x_pct : 50,
                yPct: typeof params.y_pct === 'number' ? params.y_pct : 82,
                opacity: 1,
                align: (String(params.align || 'center') as 'left' | 'center' | 'right'),
                visible: true,
              });
            } else if (op.type === 'audio_mix') {
              if (typeof params.volume === 'number') nextAudio.volume = Math.max(0, Math.min(1.5, params.volume));
              if (typeof params.fade_in === 'number') nextAudio.fadeIn = Math.max(0, Math.min(5, params.fade_in));
              if (typeof params.fade_out === 'number') nextAudio.fadeOut = Math.max(0, Math.min(5, params.fade_out));
              if (typeof params.noise_reduction === 'number') nextAudio.noiseReduction = Math.max(0, Math.min(100, params.noise_reduction));
              if (typeof params.voice_enhance === 'number') nextAudio.voiceEnhance = Math.max(0, Math.min(100, params.voice_enhance));
              if (typeof params.compressor === 'boolean') nextAudio.compressor = params.compressor;
            }

            executedOps.push({
              ...op,
              status: 'applied',
              prompt,
              timestamp: now,
            });
          } catch (err) {
            executedOps.push({
              ...op,
              status: 'failed',
              error: err instanceof Error ? err.message : 'Execution failed',
              prompt,
              timestamp: now,
            });
          }
        }

        const snap: VersionSnapshot = {
          id: createId('ver'),
          label: prompt.slice(0, 38) + (prompt.length > 38 ? '…' : ''),
          prompt,
          timestamp: now,
          adjustments: JSON.parse(JSON.stringify(nextAdj)),
          layers: JSON.parse(JSON.stringify(nextLayers)),
          titles: JSON.parse(JSON.stringify(nextTitles)),
          tracks: JSON.parse(JSON.stringify(p.tracks)),
          clips: JSON.parse(JSON.stringify(nextClips)),
          audioMix: JSON.parse(JSON.stringify(nextAudio)),
        };

        return {
          ...p,
          editingStatus: 'in_progress',
          adjustments: nextAdj,
          layers: nextLayers,
          titles: nextTitles,
          clips: nextClips,
          audioMix: nextAudio,
          history: [...executedOps, ...p.history].slice(0, 80),
          versions: [snap, ...p.versions].slice(0, 20),
        };
      });

      return executedOps;
    },
    [updateActiveProject],
  );

  const removeHistoryOperation = useCallback(
    (opId: string) => {
      updateActiveProject((p) => ({
        ...p,
        history: p.history.filter((o) => o.id !== opId),
      }), false);
    },
    [updateActiveProject],
  );

  const applyStoryboardToTimeline = useCallback(
    (sb: Storyboard) => {
      updateActiveProject((p) => {
        const visualAssets = mediaAssets.filter(
          (a) => (a.type === 'image' || a.type === 'video') && (p.assetIds.includes(a.id) || a.projectId === p.id),
        );
        let cursor = 0;
        const newClips: TimelineClip[] = [];
        const newTitles: MotionTitleConfig[] = [];

        sb.scenes.forEach((scene, idx) => {
          const asset = visualAssets.length > 0 ? visualAssets[idx % visualAssets.length] : undefined;
          const dur = Math.max(2, Number(scene.duration) || 4);
          newClips.push({
            id: createId('clp'),
            trackId: asset?.type === 'video' ? 'trk_main_video' : 'trk_images',
            assetId: asset?.id,
            label: `${scene.order}. ${scene.title}`,
            kind: asset?.type === 'video' ? 'video' : 'image',
            startTime: cursor,
            duration: dur,
            trimIn: 0,
            speed: 1,
            volume: 1,
            opacity: 1,
            transitionIn: (scene.transition as TransitionStyle) || 'crossfade',
            transitionDuration: 0.6,
            cameraMotion: (scene.camera_motion as CameraMotionPreset) || 'slow_zoom_in',
            colorPreset: (scene.color_preset as ColorGradePreset) || undefined,
            keyframes: [],
          });

          if (scene.text_overlay) {
            const tid = createId('ttl');
            newTitles.push({
              id: tid,
              text: scene.text_overlay,
              subtext: scene.title,
              style: (scene.motion_style as MotionTitleStyle) || '3d_reveal',
              color: '#F8FAFC',
              accentColor: '#3B82F6',
              position: idx === sb.scenes.length - 1 ? 'center' : 'bottom_left',
              fontSize: idx === 0 || idx === sb.scenes.length - 1 ? 54 : 38,
              startTime: cursor + 0.35,
              endTime: cursor + Math.max(1.8, dur - 0.3),
              rotationY: -6,
              scale: 1,
              opacity: 1,
              easing: 'ease-out',
              particles: idx === 0,
            });
            newClips.push({
              id: createId('clp'),
              trackId: 'trk_motion',
              label: `Title: ${scene.text_overlay}`,
              kind: 'motion',
              startTime: cursor + 0.35,
              duration: Math.max(1.5, dur - 0.65),
              trimIn: 0,
              speed: 1,
              volume: 1,
              opacity: 1,
              transitionIn: 'none',
              transitionDuration: 0,
              cameraMotion: 'none',
              motionConfigId: tid,
              keyframes: [],
            });
          }

          cursor += dur;
        });

        const firstPreset = sb.scenes[0]?.color_preset as ColorGradePreset;
        return {
          ...p,
          storyboard: sb,
          clips: newClips,
          titles: newTitles,
          mode: 'video',
          adjustments:
            firstPreset && COLOR_GRADE_PRESETS[firstPreset]
              ? { ...p.adjustments, ...COLOR_GRADE_PRESETS[firstPreset].defaults, preset: firstPreset }
              : p.adjustments,
        };
      });
      showToast(`Applied ${sb.scenes.length}-scene storyboard to timeline`, 'success');
    },
    [mediaAssets, showToast, updateActiveProject],
  );

  const recordExport = useCallback(
    async (record: ExportRecord) => {
      setExportsList((prev) => [record, ...prev]);
      await saveExportRecord(record).catch(() => {});
      setProjects((prev) =>
        prev.map((p) =>
          p.id === record.projectId ? { ...p, exportStatus: 'exported', editingStatus: 'ready' } : p,
        ),
      );
      showToast(`Exported ${record.filename}`, 'success');
    },
    [showToast],
  );

  const updateProfile = useCallback(
    async (next: UserProfile) => {
      setProfile(next);
      await saveUserProfile(next).catch(() => {});
      showToast('Profile saved locally', 'success');
    },
    [showToast],
  );

  const resetAllData = useCallback(async () => {
    await clearAllStudioData().catch(() => {});
    setProjects(INITIAL_DEMO_PROJECTS);
    setActiveProjectId(INITIAL_DEMO_PROJECTS[0].id);
    setMediaAssets(INITIAL_DEMO_ASSETS);
    setExportsList([]);
    setProfile(DEFAULT_USER_PROFILE);
    undoStacks.current.clear();
    redoStacks.current.clear();
    refreshStorageInfo();
    showToast('Local workspace reset to demonstration projects', 'info');
  }, [refreshStorageInfo, showToast]);

  return {
    navSection,
    setNavSection,
    projects,
    activeProject,
    activeProjectId,
    setActiveProjectId,
    projectAssets,
    mediaAssets,
    exportsList,
    providers,
    profile,
    storageInfo,
    saveState,
    hydrated,
    toast,
    dismissToast: () => setToast(null),
    showToast,
    canUndo,
    canRedo,
    historyVersion,
    undo,
    redo,
    updateActiveProject,
    updateProject,
    createProject,
    createProjectFromTemplate,
    duplicateProject,
    renameProject,
    deleteProject,
    addUploadedAssets,
    removeMediaAsset,
    applyEditingPlan,
    removeHistoryOperation,
    applyStoryboardToTimeline,
    createVersionSnapshot,
    restoreVersion,
    revertToOriginal,
    recordExport,
    updateProfile,
    resetAllData,
    refreshStorageInfo,
  };
}
