import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Plus, SendToBack } from 'lucide-react';
import type {
  CreativeProject,
  MotionTitleConfig,
  MotionTitleStyle,
} from '../../types/studio';
import { drawAnimatedTitle } from '../../utils/videoEngine';
import { createId } from '../../utils/id';

interface MotionGraphicsPageProps {
  project: CreativeProject;
  onAddTitleToProject: (title: MotionTitleConfig) => void;
  onNavigateToVideo: () => void;
}

const DEFAULT_MOTION: MotionTitleConfig = {
  id: 'preview_motion',
  text: 'NUBLIX STUDIO',
  subtext: 'Precision Motion Architecture',
  style: '3d_reveal',
  color: '#F8FAFC',
  accentColor: '#3B82F6',
  position: 'center',
  fontSize: 64,
  startTime: 0,
  endTime: 5,
  rotationY: -10,
  scale: 1,
  opacity: 1,
  easing: 'ease-out',
  particles: true,
};

export function MotionGraphicsPage({
  project,
  onAddTitleToProject,
  onNavigateToVideo,
}: MotionGraphicsPageProps) {
  const [config, setConfig] = useState<MotionTitleConfig>(
    project.titles[0] ? { ...project.titles[0] } : DEFAULT_MOTION,
  );
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const dur = Math.max(2, config.endTime - config.startTime);

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTime((t) => (t + dt >= dur ? 0 : t + dt));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, config.startTime, config.endTime]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = 960;
    const h = 540;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.65);
    grad.addColorStop(0, '#0F1E3A');
    grad.addColorStop(1, '#050810');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid perspective lines
    ctx.strokeStyle = 'rgba(59,130,246,0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    drawAnimatedTitle(ctx, w, h, { ...config, startTime: 0, endTime: Math.max(2, config.endTime - config.startTime) }, time);
  }, [config, time]);

  const pushToTimeline = () => {
    onAddTitleToProject({
      ...config,
      id: createId('ttl'),
      startTime: 0.4,
      endTime: 0.4 + Math.max(2, config.endTime - config.startTime),
    });
    onNavigateToVideo();
  };

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">Motion Graphics Studio</h1>
            <p className="text-sm text-[#9FB0C9] mt-1">
              Build kinetic typography, 3D-style perspective titles, logo reveals, and lower thirds rendered live via Canvas 2D.
            </p>
          </div>
          <button
            type="button"
            onClick={pushToTimeline}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add to Active Timeline
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Preview Canvas */}
          <div className="lg:col-span-2 space-y-3">
            <div className="rounded-xl border border-[#1C2A45] overflow-hidden bg-[#050810]">
              <canvas ref={canvasRef} className="w-full h-auto block" />
              <div className="px-4 py-3 border-t border-[#1C2A45] bg-[#0C1220] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((v) => !v)}
                    className="w-8 h-8 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
                  >
                    {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTime(0)}
                    className="px-2.5 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-xs text-[#9FB0C9] hover:text-white cursor-pointer"
                  >
                    Replay
                  </button>
                </div>
                <span className="text-[11px] text-[#7F92B0]">
                  Renderer: 2D Canvas animation & 3D-style perspective skew
                </span>
              </div>
            </div>

            {/* Motion Presets */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {([
                { id: '3d_reveal', label: '3D-Style Title Reveal' },
                { id: 'logo_reveal', label: 'Minimal Logo Reveal' },
                { id: 'kinetic', label: 'Kinetic Impact' },
                { id: 'lower_third', label: 'Broadcast Lower Third' },
                { id: 'electric_slide', label: 'Electric Slide In' },
                { id: 'minimal_fade', label: 'Editorial Fade' },
              ] as Array<{ id: MotionTitleStyle; label: string }>).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setConfig((c) => ({
                      ...c,
                      style: preset.id,
                      position: preset.id === 'lower_third' ? 'bottom_left' : 'center',
                    }));
                    setTime(0);
                  }}
                  className={`px-3 py-2.5 rounded-lg border text-xs font-medium text-left cursor-pointer transition-colors ${
                    config.style === preset.id
                      ? 'bg-[#2563EB]/18 border-[#3B82F6] text-white'
                      : 'bg-[#0C1220] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Properties */}
          <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
              <SendToBack className="w-4 h-4 text-[#3B82F6]" />
              Animation Properties
            </h2>

            <label className="block space-y-1 text-xs">
              <span className="text-[#9FB0C9]">Headline Text</span>
              <input
                type="text"
                value={config.text}
                onChange={(e) => setConfig({ ...config, text: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-[#9FB0C9]">Subtitle</span>
              <input
                type="text"
                value={config.subtext}
                onChange={(e) => setConfig({ ...config, subtext: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="text-[#9FB0C9]">Text Color</span>
                <input
                  type="color"
                  value={config.color}
                  onChange={(e) => setConfig({ ...config, color: e.target.value })}
                  className="w-full h-9 rounded bg-[#060A12] border border-[#1C2A45] p-1 cursor-pointer"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-[#9FB0C9]">Accent Color</span>
                <input
                  type="color"
                  value={config.accentColor}
                  onChange={(e) => setConfig({ ...config, accentColor: e.target.value })}
                  className="w-full h-9 rounded bg-[#060A12] border border-[#1C2A45] p-1 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="text-[#9FB0C9]">Position</span>
                <select
                  value={config.position}
                  onChange={(e) => setConfig({ ...config, position: e.target.value as MotionTitleConfig['position'] })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
                >
                  <option value="center">Center</option>
                  <option value="top">Top</option>
                  <option value="bottom">Bottom</option>
                  <option value="bottom_left">Lower Left</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-[#9FB0C9]">Easing</span>
                <select
                  value={config.easing}
                  onChange={(e) => setConfig({ ...config, easing: e.target.value as MotionTitleConfig['easing'] })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
                >
                  <option value="ease-out">Ease Out</option>
                  <option value="spring">Spring</option>
                  <option value="ease-in-out">Ease In Out</option>
                  <option value="linear">Linear</option>
                </select>
              </label>
            </div>

            <div className="space-y-3 pt-1">
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9FB0C9]">Font Size</span>
                  <span className="font-mono-tabular text-[#E2E8F0]">{config.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={24}
                  max={108}
                  value={config.fontSize}
                  onChange={(e) => setConfig({ ...config, fontSize: Number(e.target.value) })}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9FB0C9]">Perspective Tilt</span>
                  <span className="font-mono-tabular text-[#E2E8F0]">{config.rotationY}°</span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  value={config.rotationY}
                  onChange={(e) => setConfig({ ...config, rotationY: Number(e.target.value) })}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9FB0C9]">Duration</span>
                  <span className="font-mono-tabular text-[#E2E8F0]">{(config.endTime - config.startTime).toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={12}
                  step={0.5}
                  value={Math.max(2, config.endTime - config.startTime)}
                  onChange={(e) => setConfig({ ...config, endTime: config.startTime + Number(e.target.value) })}
                  className="w-full studio-slider"
                />
              </label>
            </div>

            <label className="flex items-center justify-between pt-2 border-t border-[#1C2A45] text-xs cursor-pointer">
              <span className="text-[#E2E8F0]">Particle Drift Field</span>
              <input
                type="checkbox"
                checked={config.particles}
                onChange={(e) => setConfig({ ...config, particles: e.target.checked })}
                className="accent-[#2563EB] w-4 h-4"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
