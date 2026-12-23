import { useState } from 'react';
import { Film, ImageIcon, Music } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackKind?: 'image' | 'video' | 'audio';
  fallbackTitle?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackKind = 'image',
  fallbackTitle,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const Icon = fallbackKind === 'video' ? Film : fallbackKind === 'audio' ? Music : ImageIcon;
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#0C1526] via-[#0F1E3A] to-[#080E1A] flex flex-col items-center justify-center gap-2 p-4 text-[#7F92B0] select-none">
        <Icon className="w-6 h-6 text-[#3B82F6]/70" strokeWidth={1.6} />
        {fallbackTitle && (
          <span className="text-xs font-medium text-center text-[#9FB0C9] line-clamp-2 max-w-[180px]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
