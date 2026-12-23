import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import type {
  CanvasOverlayLayer,
  CreativeProject,
  DesignCanvasState,
  ExportRecord,
  MediaAsset,
} from '../../types/studio';
import { renderDesignToCanvas } from '../../utils/imageEngine';
import { generateDesignLayout } from '../../services/aiClient';
import { createId, sanitizeFilename } from '../../utils/id';

interface DesignStudioPageProps {
  project: CreativeProject;
  assets: MediaAsset[];
  onUpdateDesign: (design: DesignCanvasState) => void;
  onRecordExport: (rec: ExportRecord) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const FORMAT_PRESETS = [
  { label: 'Event Poster 4:5', width: 1080, height: 1350 },
  { label: 'YouTube Thumbnail 16:9', width: 1280, height: 720 },
  { label: 'Instagram Post 1:1', width: 1080, height: 1080 },
  { label: 'Instagram Story 9:16', width: 1080, height: 1920 },
  { label: 'Web Banner 16:6', width: 1600, height: 600 },
];

export function DesignStudioPage({
  project,
  assets,
  onUpdateDesign,
  onRecordExport,
  onNotify,
}: DesignStudioPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedElId, setSelectedElId] = useState<string | null>(
    project.design.elements[0]?.id || null,
  );

  const imageAssets = assets.filter((a) => a.type === 'image');
  const bgAsset = imageAssets.find((a) => a.id === project.design.backgroundImageId);

  useEffect(() => {
    if (!canvasRef.current) return;
    renderDesignToCanvas(canvasRef.current, project.design, bgAsset?.url);
  }, [project.design, bgAsset?.url]);

  const selectedEl = project.design.elements.find((e) => e.id === selectedElId) || null;

  const handleGenerateLayout = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await generateDesignLayout({
        prompt,
        format: project.design.format,
        width: project.design.width,
        height: project.design.height,
      });
      const elements: CanvasOverlayLayer[] = res.elements.map((el) => ({
        id: el.id || createId('el'),
        kind: el.kind === 'shape' ? 'shape' : 'text',
        text: el.text,
        color: el.color || '#F8FAFC',
        fontFamily: el.font_family || 'Plus Jakarta Sans',
        fontSize: el.font_size || 48,
        fontWeight: el.font_weight || 700,
        xPct: el.x_pct,
        yPct: el.y_pct,
        widthPct: el.width_pct || 30,
        heightPct: el.height_pct || 6,
        opacity: el.opacity ?? 1,
        align: (el.align as 'left' | 'center' | 'right') || 'center',
        shape: (el.shape as 'rect' | 'circle' | 'line') || 'rect',
        visible: true,
      }));
      onUpdateDesign({
        ...project.design,
        backgroundStart: res.background_start || '#060A12',
        backgroundEnd: res.background_end || '#0E1F3D',
        accentColor: res.accent_color || '#3B82F6',
        elements,
      });
      setSelectedElId(elements[0]?.id || null);
      onNotify(`Generated editable ${project.design.format} composition`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Design layout generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const addText = () => {
    const el: CanvasOverlayLayer = {
      id: createId('el'),
      kind: 'text',
      text: 'NEW HEADLINE',
      color: '#F8FAFC',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 62,
      fontWeight: 700,
      xPct: 50,
      yPct: 50,
      opacity: 1,
      align: 'center',
      visible: true,
    };
    onUpdateDesign({ ...project.design, elements: [...project.design.elements, el] });
    setSelectedElId(el.id);
  };

  const addShape = () => {
    const el: CanvasOverlayLayer = {
      id: createId('el'),
      kind: 'shape',
      shape: 'rect',
      color: project.design.accentColor || '#2563EB',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 16,
      fontWeight: 500,
      xPct: 50,
      yPct: 86,
      widthPct: 36,
      heightPct: 2,
      opacity: 0.9,
      align: 'center',
      visible: true,
    };
    onUpdateDesign({ ...project.design, elements: [...project.design.elements, el] });
    setSelectedElId(el.id);
  };

  const updateEl = (patch: Partial<CanvasOverlayLayer>) => {
    if (!selectedElId) return;
    onUpdateDesign({
      ...project.design,
      elements: project.design.elements.map((e) => (e.id === selectedElId ? { ...e, ...patch } : e)),
    });
  };

  const exportPng = async (format: 'png' | 'jpeg' = 'png') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    await renderDesignToCanvas(canvas, project.design, bgAsset?.url);
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.94));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const filename = `${sanitizeFilename(project.title)}_design.${format === 'jpeg' ? 'jpg' : 'png'}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    await onRecordExport({
      id: createId('exp'),
      projectId: project.id,
      projectTitle: project.title,
      kind: 'image',
      format: format === 'jpeg' ? 'JPG' : 'PNG',
      resolution: `${project.design.width}×${project.design.height}`,
      aspectRatio: project.design.format,
      fileSize: blob.size,
      status: 'completed',
      createdAt: new Date().toISOString(),
      downloadUrl: url,
      filename,
    });
  };

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">AI Design Studio</h1>
            <p className="text-sm text-[#9FB0C9] mt-1">
              Create editable posters, YouTube thumbnails, ads, and social graphics using Gemini layout generation and layered Canvas tools.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportPng('png')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export PNG
            </button>
            <button
              type="button"
              onClick={() => exportPng('jpeg')}
              className="px-3 py-2 rounded-lg bg-[#111A2D] hover:bg-[#16223A] border border-[#273A5E] text-xs font-medium text-[#E2E8F0] cursor-pointer"
            >
              JPG
            </button>
          </div>
        </div>

        {/* Prompt Bar */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Example: Create a premium black and electric-blue technology summit poster with bold typography..."
            className="flex-1 px-4 py-2.5 rounded-lg bg-[#0C1220] border border-[#273A5E] text-sm text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#3B82F6]"
          />
          <button
            type="button"
            onClick={handleGenerateLayout}
            disabled={!prompt.trim() || generating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? 'Generating...' : 'Generate Layout'}
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Canvas Viewport */}
          <div className="lg:col-span-8 flex flex-col items-center justify-center rounded-xl border border-[#1C2A45] bg-[#090F1B] p-6 min-h-[460px]">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[540px] w-auto h-auto rounded-md border border-[#1C2A45] shadow-2xl block"
            />
          </div>

          {/* Right Design Controls */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">Canvas Format</h2>
                <span className="font-mono-tabular text-[11px] text-[#7F92B0]">
                  {project.design.width}×{project.design.height}
                </span>
              </div>
              <select
                value={project.design.format}
                onChange={(e) => {
                  const found = FORMAT_PRESETS.find((f) => f.label === e.target.value);
                  if (found) {
                    onUpdateDesign({
                      ...project.design,
                      format: found.label,
                      width: found.width,
                      height: found.height,
                    });
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-xs text-white"
              >
                {FORMAT_PRESETS.map((f) => (
                  <option key={f.label} value={f.label}>
                    {f.label} ({f.width}×{f.height})
                  </option>
                ))}
              </select>

              <label className="block space-y-1 text-xs">
                <span className="text-[#9FB0C9]">Background Photo</span>
                <select
                  value={project.design.backgroundImageId || ''}
                  onChange={(e) =>
                    onUpdateDesign({ ...project.design, backgroundImageId: e.target.value || undefined })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-xs text-white"
                >
                  <option value="">Gradient only</option>
                  {imageAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-[#9FB0C9] space-y-1">
                  <span>Start Color</span>
                  <input
                    type="color"
                    value={project.design.backgroundStart}
                    onChange={(e) => onUpdateDesign({ ...project.design, backgroundStart: e.target.value })}
                    className="w-full h-8 rounded bg-[#060A12] border border-[#1C2A45] p-0.5 cursor-pointer"
                  />
                </label>
                <label className="text-[11px] text-[#9FB0C9] space-y-1">
                  <span>End Color</span>
                  <input
                    type="color"
                    value={project.design.backgroundEnd}
                    onChange={(e) => onUpdateDesign({ ...project.design, backgroundEnd: e.target.value })}
                    className="w-full h-8 rounded bg-[#060A12] border border-[#1C2A45] p-0.5 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">Layers ({project.design.elements.length})</h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={addText}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#111A2D] hover:bg-[#16223A] text-[11px] text-[#E2E8F0] cursor-pointer"
                  >
                    <Type className="w-3 h-3" /> Text
                  </button>
                  <button
                    type="button"
                    onClick={addShape}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#111A2D] hover:bg-[#16223A] text-[11px] text-[#E2E8F0] cursor-pointer"
                  >
                    <Square className="w-3 h-3" /> Shape
                  </button>
                </div>
              </div>

              <div className="space-y-1 max-h-40 overflow-y-auto">
                {project.design.elements.map((el) => (
                  <div
                    key={el.id}
                    onClick={() => setSelectedElId(el.id)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      el.id === selectedElId
                        ? 'bg-[#2563EB]/18 border-[#3B82F6] text-white'
                        : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9]'
                    }`}
                  >
                    <span className="truncate">{el.kind === 'text' ? el.text || 'Text' : `Shape (${el.shape})`}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateDesign({
                          ...project.design,
                          elements: project.design.elements.filter((item) => item.id !== el.id),
                        });
                      }}
                      className="p-0.5 text-[#7F92B0] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {project.design.elements.length === 0 && (
                  <button
                    type="button"
                    onClick={addText}
                    className="w-full py-2 rounded-lg border border-dashed border-[#273A5E] text-[11px] text-[#7F92B0] hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add first element
                  </button>
                )}
              </div>

              {selectedEl && (
                <div className="pt-3 border-t border-[#1C2A45] space-y-2.5 text-xs">
                  {selectedEl.kind === 'text' && (
                    <>
                      <input
                        type="text"
                        value={selectedEl.text || ''}
                        onChange={(e) => updateEl({ text: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded bg-[#060A12] border border-[#1C2A45] text-white"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={selectedEl.fontFamily}
                          onChange={(e) => updateEl({ fontFamily: e.target.value })}
                          className="px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-[11px] text-white"
                        >
                          <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                          <option value="DM Sans">DM Sans</option>
                          <option value="JetBrains Mono">JetBrains Mono</option>
                        </select>
                        <select
                          value={selectedEl.align}
                          onChange={(e) => updateEl({ align: e.target.value as 'left' | 'center' | 'right' })}
                          className="px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-[11px] text-white"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>
                      <label className="block space-y-0.5 text-[11px] text-[#9FB0C9]">
                        <span>Font Size ({selectedEl.fontSize}px)</span>
                        <input
                          type="range"
                          min={16}
                          max={160}
                          value={selectedEl.fontSize}
                          onChange={(e) => updateEl({ fontSize: Number(e.target.value) })}
                          className="w-full studio-slider"
                        />
                      </label>
                    </>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-0.5 text-[11px] text-[#9FB0C9]">
                      <span>X ({Math.round(selectedEl.xPct)}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={selectedEl.xPct}
                        onChange={(e) => updateEl({ xPct: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>
                    <label className="block space-y-0.5 text-[11px] text-[#9FB0C9]">
                      <span>Y ({Math.round(selectedEl.yPct)}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={selectedEl.yPct}
                        onChange={(e) => updateEl({ yPct: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selectedEl.color}
                      onChange={(e) => updateEl({ color: e.target.value })}
                      className="w-10 h-7 rounded bg-[#060A12] border border-[#1C2A45] p-0.5 cursor-pointer"
                    />
                    <label className="flex-1 text-[11px] text-[#9FB0C9] space-y-0.5">
                      <span>Opacity ({Math.round(selectedEl.opacity * 100)}%)</span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={selectedEl.opacity}
                        onChange={(e) => updateEl({ opacity: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
