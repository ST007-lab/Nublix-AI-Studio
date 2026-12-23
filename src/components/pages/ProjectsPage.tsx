import { useState } from 'react';
import { Copy, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import type { CreativeProject, NavSection, ProjectType } from '../../types/studio';
import { SafeImage } from '../common/SafeImage';
import { Modal } from '../common/Modal';
import { formatRelativeDate } from '../../utils/id';

interface ProjectsPageProps {
  projects: CreativeProject[];
  onOpenProject: (id: string, target?: NavSection) => void;
  onCreateProject: () => void;
  onDuplicate: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function ProjectsPage({
  projects,
  onOpenProject,
  onCreateProject,
  onDuplicate,
  onRename,
  onDelete,
}: ProjectsPageProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | ProjectType>('all');
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [deleting, setDeleting] = useState<CreativeProject | null>(null);

  const filtered = projects.filter((p) => {
    const matchType = filter === 'all' || p.type === filter;
    const matchQ =
      !search.trim() ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());
    return matchType && matchQ;
  });

  const targetSection = (t: ProjectType): NavSection =>
    t === 'image' ? 'image' : t === 'video' ? 'video' : t === 'audio' ? 'audio' : t === 'motion' ? 'motion' : t === 'design' ? 'design' : 'workspace';

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">My Projects</h1>
            <p className="text-sm text-[#9FB0C9] mt-1">
              Manage all your editable projects, duplicates, and clearly labelled demonstration templates.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> New Project
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative max-w-xs w-full">
            <Search className="w-3.5 h-3.5 text-[#7F92B0] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0C1220] border border-[#1C2A45] text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C1220] border border-[#1C2A45] overflow-x-auto">
            {(['all', 'video', 'image', 'audio', 'motion', 'design', 'mixed'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                  filter === t ? 'bg-[#2563EB] text-white' : 'text-[#9FB0C9] hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-12 text-center space-y-3">
            <p className="text-sm font-medium text-[#F8FAFC]">No projects match your filter</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
              className="text-xs text-[#60A5FA] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((proj) => (
              <div
                key={proj.id}
                className="rounded-xl border border-[#1C2A45] bg-[#0C1220] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(proj.id, targetSection(proj.type))}
                  className="aspect-video w-full overflow-hidden bg-[#060A12] cursor-pointer text-left"
                >
                  <SafeImage
                    src={proj.thumbnailUrl}
                    alt={proj.title}
                    fallbackKind={proj.type === 'audio' ? 'audio' : proj.type === 'video' ? 'video' : 'image'}
                    fallbackTitle={proj.title}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                  />
                </button>
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] text-[#7F92B0]">
                    <span className="capitalize">
                      {proj.type}
                      {proj.isDemo ? ' · Demo' : ''}
                    </span>
                    <span className="tabular-nums">{formatRelativeDate(proj.updatedAt)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F8FAFC] truncate">{proj.title}</h3>
                  <p className="text-xs text-[#9FB0C9] line-clamp-2 flex-1">{proj.description}</p>
                  <div className="flex items-center justify-between pt-3 mt-1 border-t border-[#1C2A45]">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id, targetSection(proj.type))}
                      className="text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
                    >
                      Open Editor
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setRenaming({ id: proj.id, value: proj.title })}
                        title="Rename"
                        className="p-1.5 rounded hover:bg-[#16223A] text-[#9FB0C9] hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(proj.id)}
                        title="Duplicate"
                        className="p-1.5 rounded hover:bg-[#16223A] text-[#9FB0C9] hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(proj)}
                        title="Delete"
                        className="p-1.5 rounded hover:bg-[#16223A] text-[#9FB0C9] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(renaming)}
        onClose={() => setRenaming(null)}
        title="Rename Project"
      >
        {renaming && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRename(renaming.id, renaming.value);
              setRenaming(null);
            }}
            className="space-y-4"
          >
            <input
              type="text"
              value={renaming.value}
              onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
              autoFocus
              className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#273A5E] text-sm text-white focus:outline-none focus:border-[#3B82F6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenaming(null)}
                className="px-4 py-2 rounded-lg bg-[#111A2D] text-xs font-medium text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-xs font-semibold text-white cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete Project?"
        subtitle="Uploaded original assets remain safe in your Media Library."
      >
        {deleting && (
          <div className="space-y-4">
            <p className="text-xs text-[#CBD5E1]">
              Are you sure you want to delete <span className="font-semibold text-white">{deleting.title}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="px-4 py-2 rounded-lg bg-[#111A2D] text-xs font-medium text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(deleting.id);
                  setDeleting(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                Delete Project
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
