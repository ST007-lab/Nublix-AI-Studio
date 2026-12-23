import { useState } from 'react';
import { Eye, Search, Trash2 } from 'lucide-react';
import type { MediaAsset, MediaType } from '../../types/studio';
import { MediaUploader } from '../media/MediaUploader';
import { SafeImage } from '../common/SafeImage';
import { Modal } from '../common/Modal';
import { formatBytes, formatRelativeDate } from '../../utils/id';

interface MediaLibraryPageProps {
  assets: MediaAsset[];
  onUploadMedia: (items: Array<{ asset: MediaAsset; blob: Blob }>) => Promise<unknown>;
  onDeleteAsset: (id: string) => Promise<void>;
  onOpenAssetInEditor: (asset: MediaAsset) => void;
}

export function MediaLibraryPage({
  assets,
  onUploadMedia,
  onDeleteAsset,
  onOpenAssetInEditor,
}: MediaLibraryPageProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaType>('all');
  const [preview, setPreview] = useState<MediaAsset | null>(null);

  const filtered = assets.filter((a) => {
    const matchType = typeFilter === 'all' || a.type === typeFilter;
    const matchQ = !search.trim() || a.name.toLowerCase().includes(search.toLowerCase());
    return matchType && matchQ;
  });

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">Media Library</h1>
          <p className="text-sm text-[#9FB0C9] mt-1">
            Original uploaded images, videos, and audio files stored locally in IndexedDB and preserved during non-destructive editing.
          </p>
        </div>

        <MediaUploader onFilesReady={onUploadMedia} />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative max-w-xs w-full">
            <Search className="w-3.5 h-3.5 text-[#7F92B0] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search assets..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0C1220] border border-[#1C2A45] text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C1220] border border-[#1C2A45]">
            {(['all', 'image', 'video', 'audio'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                  typeFilter === t ? 'bg-[#2563EB] text-white' : 'text-[#9FB0C9] hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filtered.map((asset) => (
            <div
              key={asset.id}
              className="rounded-xl border border-[#1C2A45] bg-[#0C1220] overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setPreview(asset)}
                className="aspect-[4/3] w-full overflow-hidden bg-[#060A12] cursor-pointer"
              >
                <SafeImage
                  src={asset.type === 'image' ? asset.url : asset.thumbnailUrl}
                  alt={asset.name}
                  fallbackKind={asset.type}
                  fallbackTitle={asset.name}
                  className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                />
              </button>
              <div className="p-3.5 space-y-2 flex-1 flex flex-col">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#F8FAFC] truncate">{asset.name}</p>
                  <p className="text-[11px] text-[#7F92B0] font-mono-tabular mt-0.5 capitalize">
                    {asset.type} · {formatBytes(asset.size)}
                    {asset.isDemo ? ' · Demo' : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#1C2A45]">
                  <button
                    type="button"
                    onClick={() => onOpenAssetInEditor(asset)}
                    className="text-[11px] font-semibold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
                  >
                    Open in Editor
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreview(asset)}
                      title="Preview"
                      className="p-1 text-[#9FB0C9] hover:text-white cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {!asset.isDemo && (
                      <button
                        type="button"
                        onClick={() => onDeleteAsset(asset.id)}
                        title="Remove asset"
                        className="p-1 text-[#9FB0C9] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.name || 'Media Preview'}
        subtitle={
          preview
            ? `${preview.type.toUpperCase()} · ${formatBytes(preview.size)} · Added ${formatRelativeDate(preview.createdAt)}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {preview && (
          <div className="space-y-4">
            <div className="rounded-lg overflow-hidden bg-black border border-[#1C2A45] flex items-center justify-center max-h-[60vh]">
              {preview.type === 'video' ? (
                <video src={preview.url} controls className="max-h-[58vh] w-full" />
              ) : preview.type === 'audio' ? (
                <div className="w-full p-8">
                  <audio src={preview.url} controls className="w-full" />
                </div>
              ) : (
                <img src={preview.url} alt={preview.name} className="max-h-[58vh] w-auto object-contain" />
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-[#9FB0C9]">
              <span>
                {preview.width && preview.height ? `${preview.width}×${preview.height} px` : ''}
                {preview.duration ? ` · ${preview.duration.toFixed(1)}s` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  onOpenAssetInEditor(preview);
                  setPreview(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
              >
                Open in Editor
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
