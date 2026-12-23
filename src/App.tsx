/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AudioLines, CheckCircle2, Film, Image, Layers, Palette, Wand2, X } from 'lucide-react';
import { useStudioState } from './hooks/useStudioState';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { Modal } from './components/common/Modal';
import { DashboardPage } from './components/pages/DashboardPage';
import { WorkspacePage } from './components/pages/WorkspacePage';
import { AudioEditorPage } from './components/pages/AudioEditorPage';
import { MotionGraphicsPage } from './components/pages/MotionGraphicsPage';
import { DesignStudioPage } from './components/pages/DesignStudioPage';
import { ProjectsPage } from './components/pages/ProjectsPage';
import { MediaLibraryPage } from './components/pages/MediaLibraryPage';
import { TemplatesPage } from './components/pages/TemplatesPage';
import { ExportCentrePage } from './components/pages/ExportCentrePage';
import { SettingsPage } from './components/pages/SettingsPage';
import type { MediaAsset, MotionTitleConfig, ProjectType } from './types/studio';
import { createId } from './utils/id';

const NEW_PROJECT_TYPES: Array<{ type: ProjectType; title: string; desc: string; icon: typeof Film }> = [
  { type: 'video', title: 'Video Project', desc: 'Multitrack timeline, transitions & grading', icon: Film },
  { type: 'image', title: 'Image Project', desc: 'Canvas editor, LUTs, before/after & layers', icon: Image },
  { type: 'audio', title: 'Audio Project', desc: 'Waveform, denoising, EQ & WAV export', icon: AudioLines },
  { type: 'motion', title: 'Motion Graphics', desc: '3D-style titles, reveals & lower thirds', icon: Wand2 },
  { type: 'design', title: 'Social Media Design', desc: 'Posters, thumbnails & AI layouts', icon: Palette },
  { type: 'mixed', title: 'Mixed-Media Project', desc: 'Combine video, images, text & audio', icon: Layers },
];

export default function App() {
  const studio = useStudioState();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [newProjectModal, setNewProjectModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');

  const handleCreateTyped = (type: ProjectType) => {
    studio.createProject(type, newTitle || undefined, true);
    setNewTitle('');
    setNewProjectModal(false);
  };

  const handleAddMotionTitle = (title: MotionTitleConfig) => {
    studio.updateActiveProject((p) => ({
      ...p,
      titles: [...p.titles, title],
      clips: [
        ...p.clips,
        {
          id: createId('clp'),
          trackId: 'trk_motion',
          label: `Title: ${title.text}`,
          kind: 'motion',
          startTime: title.startTime,
          duration: Math.max(1.5, title.endTime - title.startTime),
          trimIn: 0,
          speed: 1,
          volume: 1,
          opacity: 1,
          transitionIn: 'none',
          transitionDuration: 0,
          cameraMotion: 'none',
          motionConfigId: title.id,
          keyframes: [],
        },
      ],
    }));
    studio.showToast(`Added "${title.text}" to timeline`, 'success');
  };

  const handleOpenAssetInEditor = (asset: MediaAsset) => {
    const mode = asset.type === 'image' ? 'image' : asset.type === 'audio' ? 'audio' : 'video';
    studio.updateActiveProject((p) => {
      const nextIds = Array.from(new Set([...p.assetIds, asset.id]));
      return {
        ...p,
        assetIds: nextIds,
        primaryAssetId: asset.id,
        mode,
        thumbnailUrl: p.thumbnailUrl || asset.thumbnailUrl || (asset.type === 'image' ? asset.url : ''),
      };
    });
    if (asset.type === 'image') studio.setNavSection('image');
    else if (asset.type === 'audio') studio.setNavSection('audio');
    else studio.setNavSection('video');
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#060A12] text-[#F8FAFC]">
      <Sidebar
        active={studio.navSection}
        onSelect={studio.setNavSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        profile={studio.profile}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <TopBar
          navSection={studio.navSection}
          activeProject={studio.activeProject}
          saveState={studio.saveState}
          canUndo={studio.canUndo}
          canRedo={studio.canRedo}
          onUndo={studio.undo}
          onRedo={studio.redo}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onChangeMode={(mode) => studio.updateActiveProject((p) => ({ ...p, mode }), false)}
          onNewProject={() => setNewProjectModal(true)}
          onExport={() => studio.setNavSection('export')}
        />

        <main className="flex-1 min-h-0 overflow-hidden relative">
          {studio.navSection === 'dashboard' && (
            <DashboardPage
              projects={studio.projects}
              mediaAssets={studio.mediaAssets}
              exportsList={studio.exportsList}
              storageInfo={studio.storageInfo}
              onOpenProject={(id, target) => {
                studio.setActiveProjectId(id);
                studio.setNavSection(target || 'workspace');
              }}
              onCreateProject={(type) => studio.createProject(type)}
              onUseTemplate={studio.createProjectFromTemplate}
              onUploadMedia={(items) => studio.addUploadedAssets(items)}
              onNavigate={studio.setNavSection}
            />
          )}

          {(studio.navSection === 'workspace' ||
            studio.navSection === 'video' ||
            studio.navSection === 'image') && (
            <WorkspacePage
              project={studio.activeProject}
              assets={studio.projectAssets}
              forcedMode={
                studio.navSection === 'image'
                  ? 'image'
                  : studio.navSection === 'video'
                    ? 'video'
                    : undefined
              }
              onUpdateProject={studio.updateActiveProject}
              onUploadMedia={(items) => studio.addUploadedAssets(items)}
              onRemoveMedia={studio.removeMediaAsset}
              onExecutePlan={studio.applyEditingPlan}
              onRemoveHistoryOp={studio.removeHistoryOperation}
              onApplyStoryboard={studio.applyStoryboardToTimeline}
              onRestoreVersion={studio.restoreVersion}
              onRevertOriginal={studio.revertToOriginal}
              onRecordExport={studio.recordExport}
              onNotify={studio.showToast}
            />
          )}

          {studio.navSection === 'audio' && (
            <AudioEditorPage
              project={studio.activeProject}
              assets={studio.mediaAssets}
              onUpdateMix={(audioMix) => studio.updateActiveProject((p) => ({ ...p, audioMix }))}
              onUploadMedia={(items) => studio.addUploadedAssets(items)}
              onRecordExport={studio.recordExport}
              onNotify={studio.showToast}
            />
          )}

          {studio.navSection === 'motion' && (
            <MotionGraphicsPage
              project={studio.activeProject}
              onAddTitleToProject={handleAddMotionTitle}
              onNavigateToVideo={() => studio.setNavSection('video')}
            />
          )}

          {studio.navSection === 'design' && (
            <DesignStudioPage
              project={studio.activeProject}
              assets={studio.mediaAssets}
              onUpdateDesign={(design) => studio.updateActiveProject((p) => ({ ...p, design }))}
              onRecordExport={studio.recordExport}
              onNotify={studio.showToast}
            />
          )}

          {studio.navSection === 'projects' && (
            <ProjectsPage
              projects={studio.projects}
              onOpenProject={(id, target) => {
                studio.setActiveProjectId(id);
                studio.setNavSection(target || 'workspace');
              }}
              onCreateProject={() => setNewProjectModal(true)}
              onDuplicate={studio.duplicateProject}
              onRename={studio.renameProject}
              onDelete={studio.deleteProject}
            />
          )}

          {studio.navSection === 'media' && (
            <MediaLibraryPage
              assets={studio.mediaAssets}
              onUploadMedia={(items) => studio.addUploadedAssets(items)}
              onDeleteAsset={studio.removeMediaAsset}
              onOpenAssetInEditor={handleOpenAssetInEditor}
            />
          )}

          {studio.navSection === 'templates' && (
            <TemplatesPage onUseTemplate={studio.createProjectFromTemplate} />
          )}

          {studio.navSection === 'export' && (
            <ExportCentrePage
              projects={studio.projects}
              activeProject={studio.activeProject}
              assets={studio.mediaAssets}
              exportsList={studio.exportsList}
              onRecordExport={studio.recordExport}
              onSelectProject={studio.setActiveProjectId}
              onNotify={studio.showToast}
            />
          )}

          {studio.navSection === 'settings' && (
            <SettingsPage
              profile={studio.profile}
              providers={studio.providers}
              storageInfo={studio.storageInfo}
              onUpdateProfile={studio.updateProfile}
              onResetAllData={studio.resetAllData}
            />
          )}
        </main>
      </div>

      {/* New Project Modal */}
      <Modal
        open={newProjectModal}
        onClose={() => setNewProjectModal(false)}
        title="Create New Project"
        subtitle="Choose a starting workspace. You can switch modes or add mixed media anytime."
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <label className="block space-y-1 text-xs">
            <span className="text-[#9FB0C9]">Project Name (optional)</span>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Autumn Product Launch Cut"
              className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#273A5E] text-sm text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {NEW_PROJECT_TYPES.map((pt) => (
              <button
                key={pt.type}
                type="button"
                onClick={() => handleCreateTyped(pt.type)}
                className="flex items-start gap-3 rounded-lg border border-[#1C2A45] bg-[#060A12] hover:bg-[#111A2D] hover:border-[#3B82F6]/60 p-3.5 text-left transition-colors cursor-pointer"
              >
                <pt.icon className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">{pt.title}</p>
                  <p className="text-[11px] text-[#7F92B0] mt-0.5">{pt.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Subtle Toast Notification */}
      {studio.toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-2xl ${
            studio.toast.tone === 'error'
              ? 'bg-[#1D0F14] border-rose-500/40 text-rose-100'
              : studio.toast.tone === 'success'
                ? 'bg-[#0B1C19] border-emerald-500/40 text-emerald-100'
                : 'bg-[#0C1220] border-[#273A5E] text-[#F8FAFC]'
          }`}
        >
          {studio.toast.tone === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{studio.toast.text}</span>
          <button
            type="button"
            onClick={studio.dismissToast}
            aria-label="Dismiss notification"
            className="text-[#9FB0C9] hover:text-white ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
