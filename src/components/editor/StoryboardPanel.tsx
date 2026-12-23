import { useState } from 'react';
import { Clapperboard, PlaySquare, Sparkles } from 'lucide-react';
import type { CreativeProject, MediaAsset, Storyboard } from '../../types/studio';
import { generateStoryboard } from '../../services/aiClient';

interface StoryboardPanelProps {
  project: CreativeProject;
  assets: MediaAsset[];
  onApplyStoryboard: (sb: Storyboard) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function StoryboardPanel({ project, assets, onApplyStoryboard, onNotify }: StoryboardPanelProps) {
  const [prompt, setPrompt] = useState('Create a cinematic 20-second product advertisement with dramatic opening text, smooth transitions, and a clean end card.');
  const [duration, setDuration] = useState(20);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<Storyboard | null>(project.storyboard || null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const sb = await generateStoryboard({
        prompt,
        durationSeconds: duration,
        aspectRatio: project.adjustments.aspectRatio === 'original' ? '16:9' : project.adjustments.aspectRatio,
        mediaNames: assets.map((a) => a.name),
      });
      setDraft(sb);
      onNotify(`Generated ${sb.scenes.length}-scene storyboard`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Storyboard generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
        <Clapperboard className="w-4 h-4 text-[#3B82F6]" />
        <span>AI Storyboard Planner</span>
      </div>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        rows={3}
        className="w-full rounded-lg bg-[#060A12] border border-[#1C2A45] p-2.5 text-xs text-white focus:outline-none focus:border-[#3B82F6] resize-none"
        placeholder="Describe your video concept..."
      />

      <div className="flex items-center gap-2">
        <label className="text-[11px] text-[#9FB0C9] flex items-center gap-2">
          <span>Target:</span>
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="px-2 py-1 rounded bg-[#060A12] border border-[#1C2A45] text-xs text-white font-mono-tabular"
          >
            <option value={10}>10s</option>
            <option value={15}>15s</option>
            <option value={20}>20s</option>
            <option value={30}>30s</option>
            <option value={45}>45s</option>
          </select>
        </label>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{loading ? 'Planning...' : 'Plan Scenes'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
          {error}
        </div>
      )}

      {draft && (
        <div className="space-y-2.5 pt-2 border-t border-[#1C2A45]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F8FAFC]">{draft.title}</p>
              <p className="text-[11px] text-[#7F92B0]">
                {draft.visual_style} · <span className="font-mono-tabular">{draft.total_duration}s</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyStoryboard(draft)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium cursor-pointer shrink-0 whitespace-nowrap"
            >
              <PlaySquare className="w-3.5 h-3.5" />
              Apply to Timeline
            </button>
          </div>

          <div className="space-y-2">
            {draft.scenes.map((scene) => (
              <div key={scene.id} className="rounded-lg bg-[#060A12] border border-[#1C2A45] p-2.5 space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#F8FAFC]">
                    {scene.order}. {scene.title}
                  </span>
                  <span className="font-mono-tabular text-[#60A5FA]">{scene.duration}s</span>
                </div>
                <p className="text-[#9FB0C9] leading-snug">{scene.description}</p>
                <p className="text-[10px] text-[#7F92B0]">
                  Overlay: {scene.text_overlay} · {scene.transition} · {scene.camera_motion.replace('_', ' ')}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#7F92B0]">Audio cue: {draft.audio_direction}</p>
        </div>
      )}
    </div>
  );
}
