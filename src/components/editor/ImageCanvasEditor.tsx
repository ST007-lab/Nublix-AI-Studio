import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Info,
  Layers,
  Plus,
  RotateCw,
  SlidersHorizontal,
  SplitSquareHorizontal,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  CanvasOverlayLayer,
  ColorGradePreset,
  CreativeProject,
  ImageAdjustments,
  MediaAsset,
} from '../../types/studio';
import {
  COLOR_GRADE_PRESETS,
  DEFAULT_ADJUSTMENTS,
  exportImageBlob,
  renderImageToCanvas,
} from '../../utils/imageEngine';
import { checkGenerativeAdapter } from '../../services/aiClient';
import { createId, sanitizeFilename } from '../../utils/id';
import { MediaUploader } from '../media/MediaUploader';

interface ImageCanvasEditorProps {
  project: CreativeProject;
  assets: MediaAsset[];
  onChangeAdjustments: (adj: ImageAdjustments) => void;
  onChangeLayers: (layers: CanvasOverlayLayer[]) => void;
  onUploadMedia: (items: Array<{ asset: MediaAsset; blob: Blob }>) => Promise<unknown>;
  onSelectPrimaryAsset: (assetId: string) => void;
  onExportSuccess: (info: { format: string; width: number; height: number; fileSize: number; filename: string; url: string }) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ImageCanvasEditor({
  project,
  assets,
  onChangeAdjustments,
  onChangeLayers,
  onUploadMedia,
  onSelectPrimaryAsset,
  onExportSuccess,
  onNotify,
}: ImageCanvasEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [activeTab, setActiveTab] = useState<'adjust' | 'layers' | 'generative'>('adjust');
  const [adapterNotice, setAdapterNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);

  const imageAssets = assets.filter((a) => a.type === 'image');
  const activeAsset =
    imageAssets.find((a) => a.id === project.primaryAssetId) ||
    imageAssets[0] ||
    assets.find((a) => a.thumbnailUrl);

  const sourceUrl = activeAsset?.type === 'image' ? activeAsset.url : activeAsset?.thumbnailUrl;

  useEffect(() => {
    if (!sourceUrl) {
      setImgEl(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setImgEl(img);
    img.onerror = () => setImgEl(null);
    img.src = sourceUrl;
  }, [sourceUrl]);

  useEffect(() => {
    if (!imgEl || !canvasRef.current) return;
    renderImageToCanvas(canvasRef.current, imgEl, project.adjustments, project.layers, 1280);
  }, [imgEl, project.adjustments, project.layers]);

  const setAdj = <K extends keyof ImageAdjustments>(key: K, val: ImageAdjustments[K]) => {
    onChangeAdjustments({ ...project.adjustments, [key]: val });
  };

  const addTextLayer = () => {
    const newLayer: CanvasOverlayLayer = {
      id: createId('lyr'),
      kind: 'text',
      text: 'HEADLINE',
      subtext: 'Subheading',
      color: '#F8FAFC',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 48,
      fontWeight: 700,
      xPct: 50,
      yPct: 82,
      opacity: 1,
      align: 'center',
      visible: true,
    };
    onChangeLayers([...project.layers, newLayer]);
    setActiveTab('layers');
  };

  const handleQuickDownload = async (format: 'png' | 'jpeg' | 'webp') => {
    if (!sourceUrl) return;
    setExporting(true);
    try {
      const res = await exportImageBlob(sourceUrl, project.adjustments, project.layers, format, 0.92, 2048);
      const url = URL.createObjectURL(res.blob);
      const ext = format === 'jpeg' ? 'jpg' : format;
      const filename = `${sanitizeFilename(project.title)}.${ext}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      onExportSuccess({
        format: ext.toUpperCase(),
        width: res.width,
        height: res.height,
        fileSize: res.blob.size,
        filename,
        url,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const checkGenFeature = async () => {
    const msg = await checkGenerativeAdapter('generative-image');
    setAdapterNotice(msg);
  };

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-0 gap-0">
      {/* Main Canvas Stage */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#060A12]">
        {/* Stage Toolbar */}
        <div className="px-4 py-2.5 border-b border-[#1C2A45] bg-[#0C1220] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              disabled={!sourceUrl}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                compareMode
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-[#93C5FD]'
                  : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              <span>Before / After</span>
            </button>

            <button
              type="button"
              onClick={() => setAdj('rotation', (project.adjustments.rotation + 90) % 360)}
              disabled={!sourceUrl}
              title="Rotate 90°"
              className="p-1.5 rounded-lg bg-[#060A12] border border-[#1C2A45] text-[#9FB0C9] hover:text-white cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAdj('flipH', !project.adjustments.flipH)}
              disabled={!sourceUrl}
              title="Flip horizontal"
              className={`p-1.5 rounded-lg border cursor-pointer ${
                project.adjustments.flipH
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-[#93C5FD]'
                  : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
              }`}
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAdj('flipV', !project.adjustments.flipV)}
              disabled={!sourceUrl}
              title="Flip vertical"
              className={`p-1.5 rounded-lg border cursor-pointer ${
                project.adjustments.flipV
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-[#93C5FD]'
                  : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
              }`}
            >
              <FlipVertical className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={addTextLayer}
              disabled={!sourceUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#060A12] border border-[#1C2A45] text-xs text-[#9FB0C9] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Type className="w-3.5 h-3.5" />
              <span>Add Text</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleQuickDownload(fmt)}
                disabled={!sourceUrl || exporting}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111A2D] hover:bg-[#16223A] border border-[#1C2A45] text-[11px] font-medium text-[#E2E8F0] disabled:opacity-40 cursor-pointer uppercase"
              >
                <Download className="w-3 h-3 text-[#3B82F6]" />
                {fmt === 'jpeg' ? 'JPG' : fmt}
              </button>
            ))}
          </div>
        </div>

        {/* Canvas Viewport */}
        <div className="flex-1 flex items-center justify-center p-4 lg:p-6 overflow-hidden checkerboard-bg relative min-h-[300px]">
          {!sourceUrl ? (
            <div className="w-full max-w-md">
              <MediaUploader
                accept="image/*,.svg,.webp"
                label="Upload an image to start editing"
                onFilesReady={onUploadMedia}
              />
            </div>
          ) : (
            <div className="relative max-w-full max-h-full flex items-center justify-center rounded-lg overflow-hidden border border-[#1C2A45] shadow-2xl">
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[58vh] w-auto h-auto block"
              />

              {compareMode && (
                <>
                  <div
                    className="absolute inset-0 overflow-hidden pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={sourceUrl}
                      alt="Original before edits"
                      className="w-full h-full object-contain bg-[#060A12]"
                    />
                  </div>
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#3B82F6] pointer-events-none"
                    style={{ left: `${splitPct}%` }}
                  />
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/75 text-[10px] font-medium text-white pointer-events-none">
                    Original
                  </span>
                  <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-[#2563EB]/90 text-[10px] font-medium text-white pointer-events-none">
                    Edited
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    aria-label="Before and after split position"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                  />
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom Asset Filmstrip if multiple images */}
        {imageAssets.length > 0 && (
          <div className="px-4 py-2.5 border-t border-[#1C2A45] bg-[#0C1220] flex items-center gap-2 overflow-x-auto shrink-0">
            {imageAssets.map((asset) => {
              const selected = asset.id === activeAsset?.id;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onSelectPrimaryAsset(asset.id)}
                  className={`relative w-14 h-10 rounded-md overflow-hidden border shrink-0 cursor-pointer transition-all ${
                    selected ? 'border-[#3B82F6] ring-1 ring-[#3B82F6]' : 'border-[#1C2A45] opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                </button>
              );
            })}
            <label className="w-14 h-10 rounded-md border border-dashed border-[#273A5E] hover:border-[#3B82F6] flex items-center justify-center text-[#7F92B0] hover:text-white cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = e.target.files;
                  if (!files) return;
                  const items: Array<{ asset: MediaAsset; blob: Blob }> = [];
                  for (const file of Array.from(files)) {
                    const url = URL.createObjectURL(file);
                    items.push({
                      asset: {
                        id: createId('asset'),
                        name: file.name,
                        type: 'image',
                        mimeType: file.type || 'image/jpeg',
                        size: file.size,
                        url,
                        thumbnailUrl: url,
                        isOriginal: true,
                        createdAt: new Date().toISOString(),
                      },
                      blob: file,
                    });
                  }
                  if (items.length > 0) await onUploadMedia(items);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
      </div>

      {/* Adjustment / Layers / Generative Drawer */}
      <div className="w-full lg:w-[272px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#1C2A45] bg-[#0C1220] flex flex-col min-h-0">
        <div className="grid grid-cols-3 border-b border-[#1C2A45] p-1 gap-1 shrink-0">
          {[
            { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
            { id: 'layers', label: 'Layers', icon: Layers },
            { id: 'generative', label: 'AI Edit', icon: Info },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as 'adjust' | 'layers' | 'generative')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                activeTab === t.id ? 'bg-[#16223A] text-white' : 'text-[#7F92B0] hover:text-[#F8FAFC]'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'adjust' && (
            <>
              {/* Aspect Ratio */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#9FB0C9]">Aspect Ratio</p>
                <div className="grid grid-cols-3 gap-1">
                  {(['original', '16:9', '9:16', '1:1', '4:5', '4:3'] as AspectRatioPreset[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAdj('aspectRatio', r)}
                      className={`py-1 rounded text-[11px] font-mono-tabular border cursor-pointer transition-colors ${
                        project.adjustments.aspectRatio === r
                          ? 'bg-[#2563EB]/20 border-[#3B82F6] text-[#93C5FD]'
                          : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
                      }`}
                    >
                      {r === 'original' ? 'Orig' : r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Grade Presets */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-[#9FB0C9]">Colour Grade LUT</p>
                  <button
                    type="button"
                    onClick={() => onChangeAdjustments({ ...DEFAULT_ADJUSTMENTS })}
                    className="text-[10px] text-[#3B82F6] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(Object.keys(COLOR_GRADE_PRESETS) as ColorGradePreset[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        const d = COLOR_GRADE_PRESETS[key].defaults || {};
                        onChangeAdjustments({
                          ...project.adjustments,
                          ...d,
                          preset: key,
                        });
                      }}
                      className={`px-2 py-1.5 rounded text-left text-[11px] border truncate cursor-pointer transition-colors ${
                        project.adjustments.preset === key
                          ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                          : 'bg-[#060A12] border-[#1C2A45] text-[#9FB0C9] hover:text-white'
                      }`}
                    >
                      {COLOR_GRADE_PRESETS[key].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sliders */}
              <div className="space-y-3 pt-1">
                {[
                  { key: 'exposure', label: 'Exposure', min: -40, max: 40 },
                  { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
                  { key: 'contrast', label: 'Contrast', min: -50, max: 80 },
                  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
                  { key: 'temperature', label: 'Warmth / Cool', min: -60, max: 60 },
                  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
                  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
                  { key: 'grain', label: 'Film Grain', min: 0, max: 100 },
                  { key: 'glow', label: 'Glow', min: 0, max: 100 },
                  { key: 'lightLeak', label: 'Light Leak', min: 0, max: 100 },
                  { key: 'blur', label: 'Blur', min: 0, max: 20 },
                  { key: 'glitch', label: 'Glitch', min: 0, max: 100 },
                ].map((s) => {
                  const val = project.adjustments[s.key as keyof ImageAdjustments] as number;
                  return (
                    <div key={s.key} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#9FB0C9]">{s.label}</span>
                        <span className="font-mono-tabular text-[#E2E8F0]">{val}</span>
                      </div>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        value={val}
                        onChange={(e) => setAdj(s.key as keyof ImageAdjustments, Number(e.target.value))}
                        className="w-full studio-slider"
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'layers' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#F8FAFC]">Overlay Layers</p>
                <button
                  type="button"
                  onClick={addTextLayer}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Text
                </button>
              </div>

              {project.layers.length === 0 ? (
                <p className="text-xs text-[#7F92B0] leading-relaxed">
                  No layers added yet. Add a text layer or ask the AI assistant to place a headline.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {project.layers.map((layer) => (
                    <div
                      key={layer.id}
                      className="rounded-lg bg-[#060A12] border border-[#1C2A45] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#F8FAFC] truncate">
                          {layer.text || layer.shape || 'Layer'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onChangeLayers(
                                project.layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)),
                              )
                            }
                            className="p-1 text-[#7F92B0] hover:text-white cursor-pointer"
                          >
                            {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeLayers(project.layers.filter((l) => l.id !== layer.id))}
                            className="p-1 text-[#7F92B0] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {layer.kind === 'text' && (
                        <>
                          <input
                            type="text"
                            value={layer.text || ''}
                            onChange={(e) =>
                              onChangeLayers(
                                project.layers.map((l) => (l.id === layer.id ? { ...l, text: e.target.value } : l)),
                              )
                            }
                            className="w-full px-2 py-1 rounded bg-[#0C1220] border border-[#1C2A45] text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-[10px] text-[#7F92B0] space-y-0.5">
                              <span>Size ({layer.fontSize}px)</span>
                              <input
                                type="range"
                                min={16}
                                max={120}
                                value={layer.fontSize}
                                onChange={(e) =>
                                  onChangeLayers(
                                    project.layers.map((l) =>
                                      l.id === layer.id ? { ...l, fontSize: Number(e.target.value) } : l,
                                    ),
                                  )
                                }
                                className="w-full studio-slider"
                              />
                            </label>
                            <label className="text-[10px] text-[#7F92B0] space-y-0.5">
                              <span>Y Pos ({Math.round(layer.yPct)}%)</span>
                              <input
                                type="range"
                                min={8}
                                max={92}
                                value={layer.yPct}
                                onChange={(e) =>
                                  onChangeLayers(
                                    project.layers.map((l) =>
                                      l.id === layer.id ? { ...l, yPct: Number(e.target.value) } : l,
                                    ),
                                  )
                                }
                                className="w-full studio-slider"
                              />
                            </label>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'generative' && (
            <div className="space-y-3 text-xs">
              <p className="text-[#CBD5E1] leading-relaxed">
                Pixel-generative edits (AI background replacement, object removal, and outpainting) use an external image model adapter.
              </p>
              <div className="space-y-1.5">
                {[
                  'Background Replacement',
                  'Background Removal',
                  'Object Removal & Addition',
                  '16:9 Image Expansion',
                ].map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={checkGenFeature}
                    className="w-full text-left px-3 py-2 rounded-lg bg-[#060A12] hover:bg-[#111A2D] border border-[#1C2A45] text-[#9FB0C9] hover:text-white transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {adapterNotice && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-100 leading-relaxed">
                  {adapterNotice}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
