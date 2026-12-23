import { useCallback, useRef, useState } from 'react';
import { Upload, AlertCircle, CheckCircle2, FileAudio, FileVideo, Image as ImageIcon } from 'lucide-react';
import type { MediaAsset } from '../../types/studio';
import {
  classifyMediaFile,
  isSafeSvgFile,
  readAudioMetadata,
  readImageMetadata,
  readVideoMetadata,
} from '../../utils/mediaValidation';
import { createId, formatBytes } from '../../utils/id';

interface MediaUploaderProps {
  onFilesReady: (items: Array<{ asset: MediaAsset; blob: Blob }>) => Promise<unknown>;
  compact?: boolean;
  accept?: string;
  label?: string;
}

interface UploadQueueItem {
  name: string;
  progress: number;
  status: 'reading' | 'done' | 'error';
  error?: string;
}

export function MediaUploader({
  onFilesReady,
  compact = false,
  accept = 'image/*,video/*,audio/*,.mov,.mkv,.svg,.webp,.aac,.flac,.wav,.mp3,.mp4,.webm',
  label = 'Upload images, videos, or audio',
}: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const processFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setValidationError(null);
      const files = Array.from(fileList);
      const items: Array<{ asset: MediaAsset; blob: Blob }> = [];
      const nextQueue: UploadQueueItem[] = files.map((f) => ({
        name: f.name,
        progress: 12,
        status: 'reading',
      }));
      setQueue(nextQueue);

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const check = classifyMediaFile(file);
        if (!check.valid || !check.mediaType) {
          nextQueue[i] = { name: file.name, progress: 100, status: 'error', error: check.error };
          setValidationError(check.error || 'Unsupported file.');
          setQueue([...nextQueue]);
          continue;
        }

        if (check.mediaType === 'image' && !(await isSafeSvgFile(file))) {
          const msg = `SVG file "${file.name}" was blocked because it contains embedded scripts or unsafe markup.`;
          nextQueue[i] = { name: file.name, progress: 100, status: 'error', error: msg };
          setValidationError(msg);
          setQueue([...nextQueue]);
          continue;
        }

        const url = URL.createObjectURL(file);
        nextQueue[i] = { name: file.name, progress: 55, status: 'reading' };
        setQueue([...nextQueue]);

        let width: number | undefined;
        let height: number | undefined;
        let duration: number | undefined;
        let thumbnailUrl: string | undefined;

        if (check.mediaType === 'image') {
          const meta = await readImageMetadata(url);
          width = meta.width;
          height = meta.height;
          thumbnailUrl = url;
        } else if (check.mediaType === 'video') {
          const meta = await readVideoMetadata(url);
          width = meta.width;
          height = meta.height;
          duration = meta.duration;
          thumbnailUrl = meta.thumbnailUrl;
        } else {
          const meta = await readAudioMetadata(url);
          duration = meta.duration;
        }

        const asset: MediaAsset = {
          id: createId('asset'),
          name: file.name,
          type: check.mediaType,
          mimeType: file.type || `${check.mediaType}/*`,
          size: file.size,
          url,
          thumbnailUrl,
          width,
          height,
          duration,
          isOriginal: true,
          isDemo: false,
          folder: 'Uploads',
          createdAt: new Date().toISOString(),
        };

        items.push({ asset, blob: file });
        nextQueue[i] = { name: file.name, progress: 100, status: 'done' };
        setQueue([...nextQueue]);
      }

      if (items.length > 0) {
        await onFilesReady(items);
      }

      setTimeout(() => setQueue([]), 3200);
      if (inputRef.current) inputRef.current.value = '';
    },
    [onFilesReady],
  );

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          processFiles(e.dataTransfer.files);
        }}
        className={`w-full rounded-xl border border-dashed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
          dragActive
            ? 'border-[#3B82F6] bg-[#2563EB]/10'
            : 'border-[#273A5E] bg-[#0C1220] hover:border-[#3B82F6]/60 hover:bg-[#111A2D]'
        } ${compact ? 'px-4 py-4' : 'px-6 py-8'}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          className="hidden"
          onChange={(e) => processFiles(e.target.files)}
        />
        <div className={`flex flex-col items-center text-center ${compact ? 'gap-1.5' : 'gap-2.5'}`}>
          <div className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} rounded-lg bg-[#111A2D] border border-[#1C2A45] flex items-center justify-center text-[#3B82F6]`}>
            <Upload className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>
          <div>
            <p className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-[#F8FAFC]`}>{label}</p>
            <p className="text-[11px] text-[#7F92B0] mt-0.5">
              Drag and drop or browse · Originals are preserved
            </p>
          </div>
          {!compact && (
            <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[11px] text-[#9FB0C9]">
              <span className="inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#3B82F6]" /> JPG, PNG, WebP, SVG
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileVideo className="w-3.5 h-3.5 text-[#3B82F6]" /> MP4, MOV, WebM
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileAudio className="w-3.5 h-3.5 text-[#3B82F6]" /> MP3, WAV, AAC
              </span>
            </div>
          )}
        </div>
      </div>

      {validationError && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{validationError}</span>
        </div>
      )}

      {queue.length > 0 && (
        <div className="space-y-1.5">
          {queue.map((item, idx) => (
            <div
              key={`${item.name}_${idx}`}
              className="flex items-center justify-between gap-3 rounded-lg bg-[#0C1220] border border-[#1C2A45] px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {item.status === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : item.status === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                ) : (
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-[#3B82F6] border-t-transparent animate-spin shrink-0" />
                )}
                <span className="truncate text-[#F8FAFC]">{item.name}</span>
              </div>
              <span className="font-mono-tabular text-[11px] text-[#9FB0C9] shrink-0">
                {item.status === 'error' ? 'Failed' : `${item.progress}%`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MediaTypeHint({ size, duration }: { size: number; duration?: number }) {
  return (
    <span className="font-mono-tabular text-[11px] text-[#7F92B0]">
      {formatBytes(size)}
      {typeof duration === 'number' && duration > 0 ? ` · ${duration.toFixed(1)}s` : ''}
    </span>
  );
}
