import { useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Download,
  Film,
  Image,
  Layers,
  Palette,
  Plus,
  Search,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  CreativeProject,
  CreativeTemplate,
  ExportRecord,
  MediaAsset,
  NavSection,
  ProjectType,
} from '../../types/studio';
import { CREATIVE_TEMPLATES } from '../../data/demoProjects';
import { SafeImage } from '../common/SafeImage';
import { MediaUploader } from '../media/MediaUploader';
import { formatBytes, formatRelativeDate } from '../../utils/id';

interface DashboardPageProps {
  projects: CreativeProject[];
  mediaAssets: MediaAsset[];
  exportsList: ExportRecord[];
  storageInfo: { usedBytes: number; quotaBytes: number; blobCount: number };
  onOpenProject: (id: string, targetSection?: NavSection) => void;
  onCreateProject: (type: ProjectType) => void;
  onUseTemplate: (tpl: CreativeTemplate) => void;
  onUploadMedia: (items: Array<{ asset: MediaAsset; blob: Blob }>) => Promise<unknown>;
  onNavigate: (section: NavSection) => void;
}

const QUICK_STARTS: Array<{
  type: ProjectType;
  label: string;
  desc: string;
  icon: typeof Film;
}> = [
  { type: 'video', label: 'Video Project', desc: 'Trim, grade & sequence clips', icon: Film },
  { type: 'image', label: 'Image Project', desc: 'Retouch, LUTs & layers', icon: Image },
  { type: 'audio', label: 'Audio Project', desc: 'Waveform, EQ & mastering', icon: AudioLines },
  { type: 'motion', label: 'Motion Graphics', desc: 'Titles, reveals & kinetics', icon: Wand2 },
  { type: 'design', label: 'Social Design', desc: 'Posters, ads & thumbnails', icon: Palette },
  { type: 'mixed', label: 'Mixed Media', desc: 'Combine video, photo & audio', icon: Layers },
];

export function DashboardPage({
  projects,
  mediaAssets,
  exportsList,
  storageInfo,
  onOpenProject,
  onCreateProject,
  onUseTemplate,
  onUploadMedia,
  onNavigate,
}: DashboardPageProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ProjectType>('all');
  const [showUploader, setShowUploader] = useState(false);

  const filteredProjects = projects.filter((p) => {
    const matchType = typeFilter === 'all' || p.type === typeFilter;
    const matchQ =
      !search.trim() ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());
    return matchType && matchQ;
  });

  const usedPct = Math.min(100, Math.round((storageInfo.usedBytes / Math.max(1, storageInfo.quotaBytes)) * 100));

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-7 space-y-8">
        {/* Welcome Banner */}
        <section className="rounded-xl border border-[#1C2A45] bg-gradient-to-br from-[#0C1528] via-[#0A1221] to-[#060A12] p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-[#F8FAFC] text-balance">
              NUBLIX AI STUDIO
            </h1>
            <p className="text-sm lg:text-[15px] text-[#9FB0C9] leading-relaxed">
              Your Imagination. One Prompt. Unlimited Creativity. Upload images, video, or audio and describe the edit — Gemini generates the structured plan and the studio executes supported operations live.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onCreateProject('mixed')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
            <button
              type="button"
              onClick={() => setShowUploader((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111A2D] hover:bg-[#16223A] border border-[#273A5E] text-[#F8FAFC] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#3B82F6]" />
              Upload Media
            </button>
          </div>
        </section>

        {showUploader && (
          <section>
            <MediaUploader
              onFilesReady={async (items) => {
                await onUploadMedia(items);
                setShowUploader(false);
                onNavigate('workspace');
              }}
            />
          </section>
        )}

        {/* Quick-Start Project Types */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Start a Project</h2>
            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="text-xs font-medium text-[#60A5FA] hover:text-[#93C5FD] inline-flex items-center gap-1 cursor-pointer"
            >
              Open AI Workspace <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {QUICK_STARTS.map((qs) => {
              const Icon = qs.icon;
              return (
                <button
                  key={qs.type}
                  type="button"
                  onClick={() => onCreateProject(qs.type)}
                  className="text-left rounded-xl border border-[#1C2A45] bg-[#0C1220] hover:bg-[#111A2D] hover:border-[#3B82F6]/60 p-4 transition-colors cursor-pointer group"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#111A2D] group-hover:bg-[#2563EB]/20 border border-[#1C2A45] flex items-center justify-center text-[#3B82F6] mb-3 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">{qs.label}</p>
                  <p className="text-[11px] text-[#7F92B0] mt-0.5 leading-snug">{qs.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Projects with Search & Filter */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Recent Projects</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7F92B0] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0C1220] border border-[#1C2A45] text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#3B82F6] w-48"
                />
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C1220] border border-[#1C2A45] overflow-x-auto">
                {(['all', 'video', 'image', 'motion', 'design', 'mixed'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      typeFilter === t ? 'bg-[#2563EB] text-white' : 'text-[#9FB0C9] hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => {
                  const target: NavSection =
                    proj.type === 'image'
                      ? 'image'
                      : proj.type === 'video'
                        ? 'video'
                        : proj.type === 'audio'
                          ? 'audio'
                          : proj.type === 'motion'
                            ? 'motion'
                            : proj.type === 'design'
                              ? 'design'
                              : 'workspace';
                  onOpenProject(proj.id, target);
                }}
                className="group text-left rounded-xl border border-[#1C2A45] bg-[#0C1220] hover:border-[#3B82F6]/60 overflow-hidden transition-colors cursor-pointer"
              >
                <div className="aspect-video w-full overflow-hidden bg-[#060A12] relative">
                  <SafeImage
                    src={proj.thumbnailUrl}
                    alt={proj.title}
                    fallbackKind={proj.type === 'audio' ? 'audio' : proj.type === 'video' ? 'video' : 'image'}
                    fallbackTitle={proj.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#7F92B0]">
                    <span className="capitalize">
                      {proj.type}
                      {proj.isDemo ? ' · Demo' : ''}
                    </span>
                    <span className="tabular-nums">{formatRelativeDate(proj.updatedAt)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F8FAFC] truncate">{proj.title}</h3>
                  <p className="text-xs text-[#9FB0C9] line-clamp-1">{proj.description}</p>
                  <p className="text-[11px] text-[#7F92B0] pt-1">
                    {proj.editingStatus === 'ready'
                      ? 'Ready to export'
                      : proj.editingStatus === 'in_progress'
                        ? 'Editing in progress'
                        : 'Draft'}
                    {' · '}
                    {proj.exportStatus === 'exported' ? 'Exported' : 'Not exported'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Bottom Summary Split: Templates + Usage & Exports */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Templates preview */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Creative Templates</h2>
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="text-xs font-medium text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                Browse all
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CREATIVE_TEMPLATES.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="flex items-center gap-3 rounded-xl border border-[#1C2A45] bg-[#0C1220] hover:bg-[#111A2D] p-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-20 h-14 rounded-lg overflow-hidden shrink-0 bg-[#060A12]">
                    <SafeImage src={tpl.thumbnailUrl} alt={tpl.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F8FAFC] truncate">{tpl.title}</p>
                    <p className="text-[11px] text-[#7F92B0] mt-0.5 capitalize">
                      {tpl.category} · {tpl.aspectRatio}
                      {tpl.duration ? ` · ${tpl.duration}` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Local Storage & Recent Exports */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">Workspace Storage</h2>
                <span className="font-mono-tabular text-[11px] text-[#9FB0C9]">
                  {formatBytes(storageInfo.usedBytes)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#16223A] overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all"
                  style={{ width: `${Math.max(4, usedPct)}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div>
                  <p className="font-mono-tabular text-base font-semibold text-[#F8FAFC]">{projects.length}</p>
                  <p className="text-[11px] text-[#7F92B0]">Projects</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-base font-semibold text-[#F8FAFC]">{mediaAssets.length}</p>
                  <p className="text-[11px] text-[#7F92B0]">Assets</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-base font-semibold text-[#F8FAFC]">{exportsList.length}</p>
                  <p className="text-[11px] text-[#7F92B0]">Exports</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#1C2A45]">
                <button
                  type="button"
                  onClick={() => onNavigate('media')}
                  className="flex-1 py-1.5 rounded-lg bg-[#111A2D] hover:bg-[#16223A] text-xs font-medium text-[#E2E8F0] cursor-pointer"
                >
                  Media Library
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('export')}
                  className="flex-1 py-1.5 rounded-lg bg-[#111A2D] hover:bg-[#16223A] text-xs font-medium text-[#E2E8F0] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-[#3B82F6]" /> Exports
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" /> Recent Exports
                </span>
              </div>
              {exportsList.length === 0 ? (
                <p className="text-xs text-[#7F92B0]">No exports completed yet. Open any project to render PNG, JPG, WebP, WAV, or WebM files.</p>
              ) : (
                <div className="space-y-1.5">
                  {exportsList.slice(0, 3).map((rec) => (
                    <div key={rec.id} className="flex items-center justify-between gap-2 text-xs py-1">
                      <span className="text-[#CBD5E1] truncate">{rec.filename}</span>
                      <span className="font-mono-tabular text-[11px] text-[#7F92B0] shrink-0">
                        {rec.format} · {formatBytes(rec.fileSize)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
