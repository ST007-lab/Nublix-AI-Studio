import { useState } from 'react';
import { CREATIVE_TEMPLATES } from '../../data/demoProjects';
import type { CreativeTemplate, ProjectType } from '../../types/studio';
import { SafeImage } from '../common/SafeImage';

interface TemplatesPageProps {
  onUseTemplate: (tpl: CreativeTemplate) => void;
}

export function TemplatesPage({ onUseTemplate }: TemplatesPageProps) {
  const [cat, setCat] = useState<'all' | ProjectType>('all');
  const filtered = CREATIVE_TEMPLATES.filter((t) => cat === 'all' || t.category === cat);

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">Creative Templates</h1>
            <p className="text-sm text-[#9FB0C9] mt-1">
              Clone a pre-graded demonstration layout directly into a fully editable project.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C1220] border border-[#1C2A45] overflow-x-auto">
            {(['all', 'video', 'image', 'motion', 'design', 'mixed'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCat(t)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                  cat === t ? 'bg-[#2563EB] text-white' : 'text-[#9FB0C9] hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-xl border border-[#1C2A45] bg-[#0C1220] overflow-hidden flex flex-col"
            >
              <div className="aspect-video w-full overflow-hidden bg-[#060A12]">
                <SafeImage src={tpl.thumbnailUrl} alt={tpl.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <p className="text-[11px] text-[#7F92B0] capitalize">
                  {tpl.category} · {tpl.aspectRatio}
                  {tpl.duration ? ` · ${tpl.duration}` : ''}
                </p>
                <h3 className="text-sm font-semibold text-[#F8FAFC]">{tpl.title}</h3>
                <p className="text-xs text-[#9FB0C9] leading-relaxed flex-1">{tpl.description}</p>
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="mt-3 w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
