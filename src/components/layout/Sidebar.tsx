import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  FolderKanban,
  FolderOpen,
  Home,
  Image,
  LayoutGrid,
  Palette,
  Settings,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { NavSection, UserProfile } from '../../types/studio';
import { SafeImage } from '../common/SafeImage';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  profile: UserProfile;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: NavSection; label: string; icon: typeof Home }>;
}> = [
  {
    label: 'Studio',
    items: [
      { id: 'dashboard', label: 'Home Dashboard', icon: Home },
      { id: 'workspace', label: 'AI Workspace', icon: Sparkles },
      { id: 'video', label: 'AI Video Editor', icon: Film },
      { id: 'image', label: 'AI Image Editor', icon: Image },
      { id: 'audio', label: 'AI Audio Editor', icon: AudioLines },
      { id: 'motion', label: 'Motion Graphics', icon: Wand2 },
      { id: 'design', label: 'AI Design Studio', icon: Palette },
    ],
  },
  {
    label: 'Library',
    items: [
      { id: 'projects', label: 'My Projects', icon: FolderKanban },
      { id: 'media', label: 'Media Library', icon: FolderOpen },
      { id: 'templates', label: 'Templates', icon: LayoutGrid },
      { id: 'export', label: 'Export Centre', icon: Download },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  profile,
}: SidebarProps) {
  const handleSelect = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const renderContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#0C1220] border-r border-[#1C2A45]">
      {/* Brand Lockup */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#1C2A45] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
        >
          <div className="w-7 h-7 rounded-md bg-[#2563EB] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M5 19V5l14 14V5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          {(!collapsed || isMobile) && (
            <span className="font-display font-bold text-sm tracking-tight text-[#F8FAFC] whitespace-nowrap truncate">
              NUBLIX AI
            </span>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="p-1.5 rounded-lg text-[#9FB0C9] hover:text-white hover:bg-[#16223A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1 rounded-md text-[#7F92B0] hover:text-white hover:bg-[#16223A] transition-colors cursor-pointer"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Nav Sections */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-5" aria-label="Primary">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {(!collapsed || isMobile) && (
              <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#7F92B0]">{group.label}</p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={`w-full flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    collapsed && !isMobile ? 'justify-center px-0 py-2.5' : 'px-2.5 py-2'
                  } ${
                    isActive
                      ? 'bg-[#2563EB]/16 text-[#60A5FA]'
                      : 'text-[#9FB0C9] hover:text-[#F8FAFC] hover:bg-[#111A2D]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#3B82F6]' : 'text-[#7F92B0]'}`}
                    strokeWidth={isActive ? 2.1 : 1.8}
                  />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-[#1C2A45] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('settings')}
          className={`w-full flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-[#111A2D] transition-colors cursor-pointer ${
            collapsed && !isMobile ? 'justify-center' : ''
          }`}
        >
          <div className="w-7 h-7 rounded-full overflow-hidden border border-[#273A5E] shrink-0">
            <SafeImage src={profile.avatarUrl} alt={profile.displayName} className="w-full h-full object-cover" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 text-left">
              <p className="text-xs font-medium text-[#F8FAFC] truncate">{profile.displayName}</p>
              <p className="text-[11px] text-[#7F92B0] truncate">Local prototype · Free</p>
            </div>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className={`hidden lg:block shrink-0 h-full transition-[width] duration-200 ${collapsed ? 'w-[64px]' : 'w-[236px]'}`}>
        {renderContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] max-w-[82vw] h-full">{renderContent(true)}</div>
          <div className="flex-1 bg-black/65" onClick={onCloseMobile} />
        </div>
      )}
    </>
  );
}
