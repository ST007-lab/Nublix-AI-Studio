import { useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CameraMotionPreset,
  CreativeProject,
  TimelineClip,
  TimelineTrack,
  TransitionStyle,
} from '../../types/studio';
import { getProjectDuration } from '../../utils/videoEngine';
import { createId, formatTimecode } from '../../utils/id';

interface MultitrackTimelineProps {
  project: CreativeProject;
  currentTime: number;
  onTimeChange: (t: number) => void;
  onUpdateTracks: (tracks: TimelineTrack[]) => void;
  onUpdateClips: (clips: TimelineClip[]) => void;
}

const TRACK_COLORS: Record<string, string> = {
  main_video: 'bg-[#1D4ED8]/80 border-[#3B82F6]',
  secondary_video: 'bg-[#1E40AF]/75 border-[#60A5FA]',
  images: 'bg-[#0F3A68]/85 border-[#38BDF8]',
  overlays: 'bg-[#1E293B] border-[#64748B]',
  text: 'bg-[#312E81]/80 border-[#818CF8]',
  motion: 'bg-[#1E3A8A]/90 border-[#60A5FA]',
  music: 'bg-[#065F46]/75 border-[#34D399]',
  sfx: 'bg-[#78350F]/75 border-[#FBBF24]',
  voiceover: 'bg-[#4C1D95]/75 border-[#A78BFA]',
};

export function MultitrackTimeline({
  project,
  currentTime,
  onTimeChange,
  onUpdateTracks,
  onUpdateClips,
}: MultitrackTimelineProps) {
  const [pxPerSec, setPxPerSec] = useState(56);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const trackAreaRef = useRef<HTMLDivElement>(null);

  const duration = Math.max(12, Math.ceil(getProjectDuration(project) + 4));
  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;

  const startDragMove = (e: React.MouseEvent, clip: TimelineClip) => {
    const trk = project.tracks.find((t) => t.id === clip.trackId);
    if (trk?.locked) return;
    e.stopPropagation();
    setSelectedClipId(clip.id);
    const startX = e.clientX;
    const origStart = clip.startTime;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const nextStart = Math.max(0, Math.round((origStart + dx / pxPerSec) * 10) / 10);
      onUpdateClips(project.clips.map((c) => (c.id === clip.id ? { ...c, startTime: nextStart } : c)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startTrimRight = (e: React.MouseEvent, clip: TimelineClip) => {
    const trk = project.tracks.find((t) => t.id === clip.trackId);
    if (trk?.locked) return;
    e.stopPropagation();
    const startX = e.clientX;
    const origDur = clip.duration;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const nextDur = Math.max(0.5, Math.round((origDur + dx / pxPerSec) * 10) / 10);
      onUpdateClips(project.clips.map((c) => (c.id === clip.id ? { ...c, duration: nextDur } : c)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const splitAtPlayhead = () => {
    const target =
      selectedClip ||
      project.clips.find((c) => currentTime > c.startTime + 0.3 && currentTime < c.startTime + c.duration - 0.3);
    if (!target) return;
    if (currentTime <= target.startTime + 0.25 || currentTime >= target.startTime + target.duration - 0.25) return;

    const firstDur = currentTime - target.startTime;
    const secondDur = target.duration - firstDur;
    const second: TimelineClip = {
      ...JSON.parse(JSON.stringify(target)),
      id: createId('clp'),
      label: `${target.label} (Part 2)`,
      startTime: currentTime,
      duration: secondDur,
      trimIn: target.trimIn + firstDur * (target.speed || 1),
    };
    onUpdateClips(
      project.clips.flatMap((c) => (c.id === target.id ? [{ ...c, duration: firstDur }, second] : [c])),
    );
    setSelectedClipId(second.id);
  };

  const deleteSelected = () => {
    if (!selectedClipId) return;
    onUpdateClips(project.clips.filter((c) => c.id !== selectedClipId));
    setSelectedClipId(null);
  };

  const addKeyframe = () => {
    if (!selectedClip) return;
    const relTime = Math.max(0, Math.min(selectedClip.duration, currentTime - selectedClip.startTime));
    onUpdateClips(
      project.clips.map((c) =>
        c.id === selectedClip.id
          ? {
              ...c,
              keyframes: [
                ...c.keyframes,
                { id: createId('kf'), time: relTime, property: 'scale', value: 1.15 },
              ],
            }
          : c,
      ),
    );
  };

  const visibleTracks = project.tracks;

  return (
    <div className="flex flex-col h-[260px] shrink-0 bg-[#0C1220] border-t border-[#1C2A45] select-none">
      {/* Timeline Toolbar */}
      <div className="h-10 px-3 border-b border-[#1C2A45] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-semibold text-[#F8FAFC] mr-2 whitespace-nowrap">Multitrack Timeline</span>
          <button
            type="button"
            onClick={splitAtPlayhead}
            title="Split clip at playhead"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-[11px] text-[#9FB0C9] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Scissors className="w-3 h-3" /> Split
          </button>
          <button
            type="button"
            onClick={addKeyframe}
            disabled={!selectedClip}
            title="Add keyframe at playhead"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-[11px] text-[#9FB0C9] hover:text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" /> Keyframe
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            disabled={!selectedClip}
            title="Delete selected clip"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-[11px] text-[#9FB0C9] hover:text-rose-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" /> Delete
          </button>
        </div>

        {/* Selected Clip quick controls */}
        {selectedClip && (
          <div className="hidden md:flex items-center gap-2 text-[11px]">
            <select
              value={selectedClip.transitionIn}
              onChange={(e) =>
                onUpdateClips(
                  project.clips.map((c) =>
                    c.id === selectedClip.id ? { ...c, transitionIn: e.target.value as TransitionStyle } : c,
                  ),
                )
              }
              aria-label="Clip transition"
              className="px-2 py-0.5 rounded bg-[#060A12] border border-[#1C2A45] text-[#E2E8F0] focus:outline-none"
            >
              <option value="none">No Transition</option>
              <option value="crossfade">Crossfade</option>
              <option value="zoom">Zoom</option>
              <option value="slide_left">Slide</option>
              <option value="wipe">Wipe</option>
              <option value="flash">Flash</option>
            </select>
            <select
              value={selectedClip.cameraMotion}
              onChange={(e) =>
                onUpdateClips(
                  project.clips.map((c) =>
                    c.id === selectedClip.id ? { ...c, cameraMotion: e.target.value as CameraMotionPreset } : c,
                  ),
                )
              }
              aria-label="Clip camera motion"
              className="px-2 py-0.5 rounded bg-[#060A12] border border-[#1C2A45] text-[#E2E8F0] focus:outline-none"
            >
              <option value="none">Static</option>
              <option value="slow_zoom_in">Slow Zoom In</option>
              <option value="slow_zoom_out">Slow Zoom Out</option>
              <option value="pan_left">Pan Left</option>
              <option value="pan_right">Pan Right</option>
              <option value="dynamic_push">Dynamic Push</option>
            </select>
            <select
              value={String(selectedClip.speed)}
              onChange={(e) =>
                onUpdateClips(
                  project.clips.map((c) =>
                    c.id === selectedClip.id ? { ...c, speed: Number(e.target.value) } : c,
                  ),
                )
              }
              aria-label="Clip speed"
              className="px-2 py-0.5 rounded bg-[#060A12] border border-[#1C2A45] text-[#E2E8F0] font-mono-tabular focus:outline-none"
            >
              <option value="0.5">0.5x</option>
              <option value="1">1.0x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2.0x</option>
            </select>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.max(24, z - 12))}
            aria-label="Zoom out timeline"
            className="p-1 text-[#9FB0C9] hover:text-white cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-tabular text-[10px] text-[#7F92B0] w-8 text-center">{pxPerSec}</span>
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.min(120, z + 12))}
            aria-label="Zoom in timeline"
            className="p-1 text-[#9FB0C9] hover:text-white cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Track Grid */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Track Headers */}
        <div className="w-[158px] shrink-0 border-r border-[#1C2A45] overflow-y-auto bg-[#090F1B]">
          <div className="h-6 border-b border-[#1C2A45] px-2.5 flex items-center text-[10px] font-mono-tabular text-[#7F92B0]">
            {formatTimecode(currentTime)}
          </div>
          {visibleTracks.map((trk) => {
            const isAudio = trk.type === 'music' || trk.type === 'sfx' || trk.type === 'voiceover';
            return (
              <div
                key={trk.id}
                className="h-8 px-2 border-b border-[#1C2A45]/70 flex items-center justify-between gap-1 text-[11px]"
              >
                <span className="truncate text-[#CBD5E1] font-medium">{trk.name}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  {isAudio ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTracks(
                          project.tracks.map((t) => (t.id === trk.id ? { ...t, muted: !t.muted } : t)),
                        )
                      }
                      aria-label={trk.muted ? 'Unmute track' : 'Mute track'}
                      className="p-0.5 text-[#7F92B0] hover:text-white cursor-pointer"
                    >
                      {trk.muted ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3" />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTracks(
                          project.tracks.map((t) => (t.id === trk.id ? { ...t, visible: !t.visible } : t)),
                        )
                      }
                      aria-label={trk.visible ? 'Hide track' : 'Show track'}
                      className="p-0.5 text-[#7F92B0] hover:text-white cursor-pointer"
                    >
                      {trk.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-400" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTracks(
                        project.tracks.map((t) => (t.id === trk.id ? { ...t, locked: !t.locked } : t)),
                      )
                    }
                    aria-label={trk.locked ? 'Unlock track' : 'Lock track'}
                    className="p-0.5 text-[#7F92B0] hover:text-white cursor-pointer"
                  >
                    {trk.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Lanes & Ruler */}
        <div ref={trackAreaRef} className="flex-1 overflow-auto relative bg-[#060A12]">
          <div style={{ width: `${duration * pxPerSec}px` }} className="relative min-w-full">
            {/* Ruler */}
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                onTimeChange(Math.max(0, x / pxPerSec));
              }}
              className="h-6 border-b border-[#1C2A45] relative cursor-pointer sticky top-0 z-20 bg-[#090F1B]"
            >
              {Array.from({ length: duration + 1 }).map((_, sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-[#1C2A45] pl-1 text-[9px] font-mono-tabular text-[#7F92B0]"
                >
                  {sec}s
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {visibleTracks.map((trk) => {
              const clips = project.clips.filter((c) => c.trackId === trk.id);
              return (
                <div
                  key={trk.id}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onTimeChange(Math.max(0, (e.clientX - rect.left) / pxPerSec));
                    setSelectedClipId(null);
                  }}
                  className={`h-8 border-b border-[#1C2A45]/60 relative ${trk.locked ? 'opacity-65' : ''}`}
                >
                  {clips.map((clip) => {
                    const isSelected = clip.id === selectedClipId;
                    return (
                      <div
                        key={clip.id}
                        onMouseDown={(e) => startDragMove(e, clip)}
                        style={{
                          left: `${clip.startTime * pxPerSec}px`,
                          width: `${Math.max(24, clip.duration * pxPerSec)}px`,
                        }}
                        className={`absolute top-1 bottom-1 rounded border px-2 flex items-center justify-between text-[10px] font-medium text-white cursor-grab active:cursor-grabbing overflow-hidden ${
                          TRACK_COLORS[trk.type] || 'bg-[#1E3A8A] border-[#3B82F6]'
                        } ${isSelected ? 'ring-1 ring-white z-10' : ''}`}
                      >
                        <span className="truncate pr-1">{clip.label}</span>
                        {clip.keyframes.length > 0 && (
                          <span className="w-1.5 h-1.5 rotate-45 bg-amber-300 shrink-0" title="Has keyframes" />
                        )}
                        <div
                          onMouseDown={(e) => startTrimRight(e, clip)}
                          title="Drag to trim clip duration"
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/15 hover:bg-white/40"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Playhead */}
            <div
              style={{ left: `${currentTime * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-px bg-[#3B82F6] z-30 pointer-events-none"
            >
              <div className="w-2.5 h-2.5 -ml-[5px] bg-[#3B82F6] rotate-45 -mt-1" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
