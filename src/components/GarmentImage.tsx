import { useState } from 'react';
import { Shirt } from 'lucide-react';

interface GarmentImageProps {
  src?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export function GarmentImage({ src, alt, className = '', aspectClass = 'aspect-[4/3]' }: GarmentImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F2EFE9] text-[#5A625B] px-4 text-center ${aspectClass} ${className}`}
      >
        <Shirt className="w-8 h-8 stroke-[1.3] mb-2 text-[#1F4A38]/50" aria-hidden="true" />
        <span className="text-xs font-medium line-clamp-2 max-w-[180px]">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#F2EFE9] ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );
}
