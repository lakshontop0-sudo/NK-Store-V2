import { useState } from 'react';
import { Shield } from 'lucide-react';

interface StoreImageProps {
  src?: string;
  alt: string;
  className?: string;
  label?: string;
}

export function StoreImage({ src, alt, className = 'w-full h-full object-cover', label }: StoreImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#191a22] via-[#111218] to-[#0a0b0e] text-[#d9a94e]/75 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shield className="w-9 h-9 mb-2 opacity-70" />
        {label ? <span className="text-xs font-medium tracking-wider text-[#b4b0a7]">{label}</span> : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
