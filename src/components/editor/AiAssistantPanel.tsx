import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  ScanEye,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  ChatMessage,
  CreativeProject,
  EditingOperation,
  EditingPlan,
  MediaAsset,
} from '../../types/studio';
import {
  analyzeMediaFrame,
  generateEditingPlan,
  imageUrlToCompactBase64,
  type MediaAnalysisResult,
} from '../../services/aiClient';
import { createId } from '../../utils/id';

interface AiAssistantPanelProps {
  project: CreativeProject;
  assets: MediaAsset[];
  onAddMessage: (msg: ChatMessage) => void;
  onExecutePlan: (plan: EditingPlan, prompt: string) => EditingOperation[];
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const STARTER_PROMPTS: Record<string, string[]> = {
  image: [
    'Make this photo look like dark luxury studio photography with sharp detail.',
    'Apply a warm film grade and subtle vignette.',
    'Crop to 4:5 and add an elegant centered headline.',
    'Replace the background with a futuristic city at night.',
  ],
  video: [
    'Make this video cinematic with a cool blue grade and slow zoom.',
    'Add animated blue 3D titles at the beginning.',
    'Make the transitions smoother and add subtle film grain.',
    'Move the closing title to the final five seconds.',
  ],
  audio: [
    'Remove background noise and make the voice clearer.',
    'Reduce the volume to 70% with smooth 1.5s fade in and fade out.',
  ],
  mixed: [
    'Create a dramatic commercial look with cinematic blue grade, animated titles, and flash transitions.',
    'Add a sleek lower third and smooth zoom movement.',
  ],
};

export function AiAssistantPanel({
  project,
  assets,
  onAddMessage,
  onExecutePlan,
  onNotify,
}: AiAssistantPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState<'idle' | 'planning' | 'executing' | 'analyzing'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [analysis, setAnalysis] = useState<MediaAnalysisResult | null>(null);

  const suggestions =
    STARTER_PROMPTS[project.mode] || STARTER_PROMPTS.mixed;

  const submitPrompt = async (customText?: string) => {
    const text = (customText ?? prompt).trim();
    if (!text || busy !== 'idle') return;
    setError(null);
    if (!customText) setPrompt('');

    onAddMessage({
      id: createId('msg'),
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
      status: 'complete',
    });

    setBusy('planning');
    try {
      // Optionally send compact preview of primary image for multimodal awareness
      let previewImageBase64: string | undefined;
      let previewImageMimeType: string | undefined;
      const primary =
        assets.find((a) => a.id === project.primaryAssetId) ||
        assets.find((a) => a.type === 'image') ||
        assets.find((a) => a.thumbnailUrl);
      const previewUrl = primary?.type === 'image' ? primary.url : primary?.thumbnailUrl;
      if (previewUrl) {
        const encoded = await imageUrlToCompactBase64(previewUrl, 440);
        if (encoded?.base64) {
          previewImageBase64 = encoded.base64;
          previewImageMimeType = encoded.mimeType;
        }
      }

      const plan = await generateEditingPlan({
        prompt: text,
        projectType: project.type,
        projectTitle: project.title,
        mediaAssets: assets,
        currentState: {
          mode: project.mode,
          adjustments: project.adjustments,
          titleCount: project.titles.length,
          titles: project.titles.map((t) => ({ id: t.id, text: t.text, startTime: t.startTime, endTime: t.endTime })),
          layerCount: project.layers.length,
          clipCount: project.clips.length,
          audioMix: project.audioMix,
        },
        history: project.messages
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-8)
          .map((m) => ({ role: m.role, text: m.text })),
        previewImageBase64,
        previewImageMimeType,
      });

      setBusy('executing');
      const executed = onExecutePlan(plan, text);
      const appliedCount = executed.filter((o) => o.status === 'applied').length;
      const skippedCount = executed.filter((o) => o.status === 'skipped').length;

      const msgId = createId('msg');
      onAddMessage({
        id: msgId,
        role: 'assistant',
        text: plan.assistant_message || plan.summary,
        timestamp: new Date().toISOString(),
        plan: { ...plan, operations: executed },
        status: skippedCount > 0 && appliedCount === 0 ? 'partial' : 'complete',
      });
      setExpandedPlans((prev) => ({ ...prev, [msgId]: true }));

      if (appliedCount > 0) {
        onNotify(`Applied ${appliedCount} editing operation${appliedCount > 1 ? 's' : ''}`, 'success');
      } else if (skippedCount > 0) {
        onNotify('Requested action requires an external provider setup', 'info');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach AI orchestration engine.';
      setError(message);
      onAddMessage({
        id: createId('msg'),
        role: 'assistant',
        text: message,
        timestamp: new Date().toISOString(),
        status: 'error',
      });
      onNotify(message, 'error');
    } finally {
      setBusy('idle');
    }
  };

  const handleAnalyzeActiveMedia = async () => {
    if (busy !== 'idle') return;
    const primary =
      assets.find((a) => a.id === project.primaryAssetId && (a.type === 'image' || a.thumbnailUrl)) ||
      assets.find((a) => a.type === 'image' || a.thumbnailUrl);
    const src = primary?.type === 'image' ? primary.url : primary?.thumbnailUrl;
    if (!src) {
      setError('Upload an image or video first to analyze lighting, subject, and composition.');
      return;
    }
    setError(null);
    setBusy('analyzing');
    try {
      const encoded = await imageUrlToCompactBase64(src, 560);
      if (!encoded?.base64) throw new Error('Could not read preview frame for analysis.');
      const result = await analyzeMediaFrame({
        imageBase64: encoded.base64,
        mimeType: encoded.mimeType,
        mediaName: primary?.name || project.title,
      });
      setAnalysis(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Media analysis failed.';
      setError(msg);
    } finally {
      setBusy('idle');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header actions */}
      <div className="px-4 py-3 border-b border-[#1C2A45] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#3B82F6] shrink-0" />
          <span className="text-xs font-semibold text-[#F8FAFC] truncate">AI Creative Assistant</span>
        </div>
        <button
          type="button"
          onClick={handleAnalyzeActiveMedia}
          disabled={busy !== 'idle' || assets.length === 0}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#111A2D] hover:bg-[#16223A] text-[#9FB0C9] hover:text-white border border-[#1C2A45] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ScanEye className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>{busy === 'analyzing' ? 'Analyzing...' : 'Analyze Media'}</span>
        </button>
      </div>

      {/* Message History */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-0">
        {analysis && (
          <div className="rounded-lg border border-[#273A5E] bg-[#060A12] p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#60A5FA]">Media Scene Analysis</span>
              <button
                type="button"
                onClick={() => setAnalysis(null)}
                className="text-[11px] text-[#7F92B0] hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <div className="space-y-1 text-[#CBD5E1] leading-relaxed">
              <p><span className="text-[#7F92B0]">Subject:</span> {analysis.main_subject}</p>
              <p><span className="text-[#7F92B0]">Lighting:</span> {analysis.lighting_assessment}</p>
              <p><span className="text-[#7F92B0]">Mood:</span> {analysis.scene_mood}</p>
              <p><span className="text-[#7F92B0]">Composition:</span> {analysis.composition_notes}</p>
            </div>
            <div className="space-y-1.5 pt-1 border-t border-[#1C2A45]">
              <p className="text-[11px] text-[#7F92B0]">Suggested edits</p>
              {analysis.editing_opportunities.slice(0, 3).map((opp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => submitPrompt(opp.suggested_prompt)}
                  className="w-full text-left rounded-md bg-[#0C1220] hover:bg-[#111A2D] border border-[#1C2A45] px-2.5 py-2 transition-colors cursor-pointer"
                >
                  <p className="font-medium text-[#F8FAFC] text-[11px]">{opp.title}</p>
                  <p className="text-[11px] text-[#9FB0C9] line-clamp-2 mt-0.5">{opp.suggested_prompt}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {project.messages.map((msg) => {
          const isUser = msg.role === 'user';
          const isSystem = msg.role === 'system';
          const isExpanded = Boolean(expandedPlans[msg.id]);

          return (
            <div key={msg.id} className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[96%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                  isUser
                    ? 'bg-[#2563EB] text-white'
                    : isSystem
                      ? 'bg-[#060A12] border border-[#1C2A45] text-[#9FB0C9]'
                      : msg.status === 'error'
                        ? 'bg-rose-500/10 border border-rose-500/30 text-rose-200'
                        : 'bg-[#111A2D] border border-[#1C2A45] text-[#E2E8F0]'
                }`}
              >
                <p>{msg.text}</p>
              </div>

              {msg.plan && (
                <div className="w-full rounded-lg border border-[#1C2A45] bg-[#060A12] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedPlans((prev) => ({ ...prev, [msg.id]: !isExpanded }))}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-[#9FB0C9] hover:text-white hover:bg-[#0C1220] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Code2 className="w-3.5 h-3.5 text-[#3B82F6]" />
                      Editing Plan · {msg.plan.operations.length} operation{msg.plan.operations.length === 1 ? '' : 's'}
                    </span>
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-1 space-y-2 border-t border-[#1C2A45]">
                      {msg.plan.operations.map((op) => (
                        <div key={op.id} className="flex items-start justify-between gap-2 text-[11px] py-1">
                          <div className="flex items-start gap-1.5 min-w-0">
                            {op.status === 'applied' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            ) : op.status === 'skipped' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p className="text-[#F8FAFC] font-medium">{op.label}</p>
                              <p className="text-[#7F92B0] text-[10px]">
                                {op.status === 'applied'
                                  ? `Executed via ${op.executor.replace('_', ' ')}`
                                  : op.error || 'Requires external integration'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-[10px] font-medium ${
                              op.status === 'applied' ? 'text-emerald-400' : op.status === 'skipped' ? 'text-amber-400' : 'text-rose-400'
                            }`}
                          >
                            {op.status === 'applied' ? 'Applied' : op.status === 'skipped' ? 'Needs setup' : 'Failed'}
                          </span>
                        </div>
                      ))}

                      {msg.plan.unsupported_requests?.length > 0 && (
                        <div className="rounded-md bg-amber-500/10 border border-amber-500/25 p-2 space-y-1 text-[11px] text-amber-100">
                          {msg.plan.unsupported_requests.map((u, i) => (
                            <div key={i}>
                              <p className="font-medium">{u.requested_feature} — External provider required</p>
                              <p className="text-amber-200/80 text-[10px] mt-0.5">
                                {u.reason} Alternative: {u.supported_alternative}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.plan.follow_up_suggestions?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.plan.follow_up_suggestions.slice(0, 3).map((sug, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => submitPrompt(sug)}
                              className="px-2 py-1 rounded-md bg-[#111A2D] hover:bg-[#16223A] border border-[#1C2A45] text-[10px] text-[#9FB0C9] hover:text-white transition-colors cursor-pointer text-left"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {busy !== 'idle' && (
          <div className="flex items-center gap-2 rounded-lg bg-[#111A2D] border border-[#1C2A45] px-3 py-2 text-xs text-[#9FB0C9]">
            <div className="w-3.5 h-3.5 rounded-full border-2 border-[#3B82F6] border-t-transparent animate-spin shrink-0" />
            <span>
              {busy === 'planning'
                ? 'Interpreting prompt and building editing plan...'
                : busy === 'analyzing'
                  ? 'Inspecting visual lighting and composition...'
                  : 'Executing supported editing operations...'}
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Starter Prompt Chips */}
      {project.messages.length <= 2 && (
        <div className="px-4 py-2 border-t border-[#1C2A45] space-y-1.5 shrink-0">
          <p className="text-[11px] text-[#7F92B0]">Try a prompt</p>
          <div className="grid grid-cols-1 gap-1">
            {suggestions.slice(0, 3).map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => submitPrompt(s)}
                disabled={busy !== 'idle'}
                className="text-left text-[11px] px-2.5 py-1.5 rounded-md bg-[#060A12] hover:bg-[#111A2D] border border-[#1C2A45] text-[#9FB0C9] hover:text-white transition-colors truncate cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Large Prompt Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitPrompt();
        }}
        className="p-3 border-t border-[#1C2A45] bg-[#060A12] shrink-0"
      >
        <div className="rounded-xl border border-[#273A5E] bg-[#0C1220] focus-within:border-[#3B82F6] transition-colors p-2.5">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitPrompt();
              }
            }}
            rows={3}
            placeholder="Describe what you want to create or edit..."
            className="w-full resize-none bg-transparent text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none leading-relaxed"
          />
          <div className="flex items-center justify-between pt-1.5">
            <span className="text-[10px] text-[#7F92B0]">Gemini Planner · Non-destructive</span>
            <button
              type="submit"
              disabled={!prompt.trim() || busy !== 'idle'}
              aria-label="Run AI prompt"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Apply</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
