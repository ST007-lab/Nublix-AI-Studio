import { Download, Menu, Plus, Redo2, Undo2 } from 'lucide-react';
import type { CreativeProject, EditingMode, NavSection } from '../../types/studio';

interface TopBarProps {
  navSection: NavSection;
  activeProject: CreativeProject;
  saveState: 'saved' | 'saving';
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenMobileNav: () => void;
  onChangeMode: (mode: EditingMode) => void;
  onNewProject: () => void;
  onExport: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Home Dashboard',
  workspace: 'AI Creative Workspace',
  video: 'AI Video Editor',
  image: 'AI Image Editor',
  audio: 'AI Audio Editor',
  motion: 'Motion Graphics Studio',
  design: 'AI Design Studio',
  projects: 'My Projects',
  media: 'Media Library',
  templates: 'Templates',
  export: 'Export Centre',
  settings: 'Settings',
};

export function TopBar({
  navSection,
  activeProject,
  saveState,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenMobileNav,
  onChangeMode,
  onNewProject,
  onExport,
}: TopBarProps) {
  const inEditor = ['workspace', 'video', 'image', 'audio', 'motion', 'design'].includes(navSection);

  return (
    <header className="h-14 shrink-0 bg-[#0C1220] border-b border-[#1C2A45] px-4 lg:px-5 flex items-center justify-between gap-4">
      {/* Left: Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open menu"
          className="lg:hidden p-1.5 rounded-lg text-[#9FB0C9] hover:text-white hover:bg-[#16223A] cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="text-[#7F92B0] whitespace-nowrap hidden sm:inline">
            {SECTION_TITLES[navSection]}
          </span>
          {inEditor && (
            <>
              <span className="text-[#4B5E7D] hidden sm:inline">/</span>
              <span className="font-display font-semibold text-[#F8FAFC] truncate max-w-[180px] sm:max-w-[280px]">
                {activeProject.title}
              </span>
              {activeProject.isDemo && (
                <span className="text-[11px] text-[#7F92B0] whitespace-nowrap hidden md:inline">
                  · Demo
                </span>
              )}
            </>
          )}
          {!inEditor && (
            <span className="font-display font-semibold text-[#F8FAFC] sm:hidden whitespace-nowrap">
              {SECTION_TITLES[navSection]}
            </span>
          )}
        </div>
      </div>

      {/* Center: Mode switcher (editor views only) */}
      {inEditor && (
        <div className="hidden xl:flex items-center gap-1 p-1 rounded-lg bg-[#060A12] border border-[#1C2A45]">
          {(['video', 'image', 'audio', 'mixed'] as EditingMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChangeMode(m)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeProject.mode === m
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#9FB0C9] hover:text-[#F8FAFC]'
              }`}
            >
              {m === 'mixed' ? 'Mixed Media' : m}
            </button>
          ))}
        </div>
      )}

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {inEditor && (
          <>
            <span className="hidden md:inline text-[11px] text-[#7F92B0] mr-1 whitespace-nowrap">
              {saveState === 'saving' ? 'Saving...' : 'Saved locally'}
            </span>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo"
              aria-label="Undo"
              className="p-2 rounded-lg text-[#9FB0C9] hover:text-white hover:bg-[#16223A] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo"
              aria-label="Redo"
              className="p-2 rounded-lg text-[#9FB0C9] hover:text-white hover:bg-[#16223A] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </>
        )}

        {!inEditor && (
          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        )}
      </div>
    </header>
  );
}
