import { useState } from 'react';
import { Search } from 'lucide-react';
import { EFFECTS_LIBRARY } from '../../data/demoProjects';
import type {
  CameraMotionPreset,
  ColorGradePreset,
  CreativeProject,
  EffectLibraryItem,
  TransitionStyle,
} from '../../types/studio';
import { COLOR_GRADE_PRESETS } from '../../utils/imageEngine';

interface EffectsLibraryPanelProps {
  project: CreativeProject;
  onApplyEffect: (item: EffectLibraryItem) => void;
}

export function EffectsLibraryPanel({ project, onApplyEffect }: EffectsLibraryPanelProps) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | 'cinematic' | 'dynamic' | 'creative' | 'transition'>('all');

  const filtered = EFFECTS_LIBRARY.filter((fx) => {
    const matchCat = cat === 'all' || fx.category === cat;
    const matchQ =
      !query.trim() ||
      fx.name.toLowerCase().includes(query.toLowerCase()) ||
      fx.description.toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQ;
  });

  const isActive = (fx: EffectLibraryItem) => {
    if (fx.applyKey === 'preset') return project.adjustments.preset === (fx.applyValue as ColorGradePreset);
    if (fx.applyKey === 'transition') return project.clips.some((c) => c.transitionIn === (fx.applyValue as TransitionStyle));
    if (fx.applyKey === 'cameraMotion') return project.clips.some((c) => c.cameraMotion === (fx.applyValue as CameraMotionPreset));
    return false;
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#7F92B0] absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search effects & transitions..."
          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#060A12] border border-[#1C2A45] text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#3B82F6]"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        {(['all', 'cinematic', 'dynamic', 'creative', 'transition'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-2 py-1 rounded text-[10px] font-medium capitalize cursor-pointer transition-colors ${
              cat === c ? 'bg-[#2563EB] text-white' : 'bg-[#060A12] text-[#9FB0C9] hover:text-white border border-[#1C2A45]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        {filtered.map((fx) => {
          const active = isActive(fx);
          return (
            <button
              key={fx.id}
              type="button"
              onClick={() => onApplyEffect(fx)}
              className={`w-full text-left rounded-lg p-2.5 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2563EB]/15 border-[#3B82F6]'
                  : 'bg-[#060A12] border-[#1C2A45] hover:border-[#273A5E] hover:bg-[#111A2D]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#F8FAFC]">{fx.name}</span>
                <span className="text-[10px] text-[#7F92B0] capitalize">{fx.category}</span>
              </div>
              <p className="text-[11px] text-[#9FB0C9] mt-0.5 leading-snug">{fx.description}</p>
            </button>
          );
        })}
      </div>

      <div className="pt-2 border-t border-[#1C2A45]">
        <p className="text-[10px] text-[#7F92B0]">
          Active preset: <span className="text-[#CBD5E1]">{COLOR_GRADE_PRESETS[project.adjustments.preset]?.label}</span>
        </p>
      </div>
    </div>
  );
}
