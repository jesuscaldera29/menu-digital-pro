import { Film, Pause, Play, RotateCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaEffect, ProductMediaItem } from '../types';

interface Props {
  media?: ProductMediaItem[];
  fallbackImage?: string;
  alt: string;
  effect?: MediaEffect;
  compact?: boolean;
  className?: string;
}

function getYoutubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v') || u.pathname.split('/shorts/')[1]?.split('/')[0];
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}` : null;
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      return id ? `https://player.vimeo.com/video/${id}?autoplay=1&muted=1&loop=1` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function ProductMediaViewer({
  media,
  fallbackImage,
  alt,
  effect = 'orbital',
  compact = false,
  className = '',
}: Props) {
  const items = useMemo<ProductMediaItem[]>(() => {
    const list = Array.isArray(media) && media.length > 0 ? media : [];
    if (list.length > 0) return list;
    if (fallbackImage) return [{ type: 'image', url: fallbackImage }];
    return [];
  }, [media, fallbackImage]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [autoSpin, setAutoSpin] = useState(effect !== 'none');
  const [dragAngle, setDragAngle] = useState(0);
  const dragStartX = useRef<number | null>(null);
  const dragBaseAngle = useRef(0);

  useEffect(() => {
    setActiveIdx(0);
    setDragAngle(0);
    setAutoSpin(effect !== 'none');
  }, [items, effect]);

  // En modo 360° con varias imágenes y autoSpin activo, alterna ángulos suavemente en modal
  const imageIndices = useMemo(
    () => items.map((m, i) => (m.type === 'image' ? i : -1)).filter((i) => i >= 0),
    [items],
  );

  if (items.length === 0) {
    return (
      <div className={`flex items-center justify-center bg-stone-100 text-2xl ${className}`}>
        🍽️
      </div>
    );
  }

  const current = items[activeIdx] || items[0];
  const hasVideo = items.some((i) => i.type === 'video');

  if (compact) {
    const firstImg = items.find((i) => i.type === 'image') || items[0];
    const animClass =
      effect === 'spin360'
        ? 'md-cam-spin360'
        : effect === 'orbital'
          ? 'md-cam-orbital'
          : '';

    return (
      <div className={`relative overflow-hidden bg-stone-100 ${className}`}>
        {firstImg.type === 'image' ? (
          <img
            src={firstImg.url}
            alt={alt}
            loading="lazy"
            className={`h-full w-full object-cover will-change-transform ${animClass}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-stone-900 text-white">
            <Film className="h-6 w-6 text-orange-400" />
          </div>
        )}

        {(effect === 'spin360' || items.length > 1 || hasVideo) && (
          <div className="pointer-events-none absolute top-1.5 right-1.5 flex items-center gap-1">
            {effect === 'spin360' && (
              <span className="rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] font-extrabold text-white backdrop-blur-xs">
                360°
              </span>
            )}
            {hasVideo && (
              <span className="rounded-full bg-orange-600/90 p-1 text-white shadow-xs">
                <Film className="h-2.5 w-2.5" />
              </span>
            )}
            {items.length > 1 && !hasVideo && (
              <span className="rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white">
                {items.length}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Modo completo (modal de detalle del producto)
  const ytUrl = current.type === 'video' ? getYoutubeEmbedUrl(current.url) : null;

  function handlePointerDown(e: React.PointerEvent) {
    if (current.type !== 'image') return;
    dragStartX.current = e.clientX;
    dragBaseAngle.current = dragAngle;
    setAutoSpin(false);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (dragStartX.current === null || current.type !== 'image') return;
    const dx = e.clientX - dragStartX.current;
    if (imageIndices.length > 1) {
      const step = Math.floor(dx / 35);
      const currImgPos = Math.max(0, imageIndices.indexOf(activeIdx));
      const nextPos =
        (((currImgPos + step) % imageIndices.length) + imageIndices.length) % imageIndices.length;
      if (step !== 0) {
        dragStartX.current = e.clientX;
        setActiveIdx(imageIndices[nextPos]);
      }
    } else {
      const clamped = Math.max(-24, Math.min(24, dragBaseAngle.current + dx * 0.18));
      setDragAngle(clamped);
    }
  }

  function handlePointerUp() {
    dragStartX.current = null;
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative h-56 w-full touch-pan-y overflow-hidden rounded-2xl bg-stone-900 select-none sm:h-64"
      >
        {current.type === 'video' ? (
          ytUrl ? (
            <iframe
              src={ytUrl}
              title={alt}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <video
              src={current.url}
              controls
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover"
            />
          )
        ) : (
          <img
            src={current.url}
            alt={alt}
            draggable={false}
            style={
              !autoSpin
                ? {
                    transform: `perspective(900px) rotateY(${dragAngle}deg) scale(1.06)`,
                    transition: dragStartX.current !== null ? 'none' : 'transform 0.35s ease',
                  }
                : undefined
            }
            className={`h-full w-full cursor-grab object-cover active:cursor-grabbing ${
              autoSpin
                ? effect === 'spin360'
                  ? 'md-cam-spin360'
                  : 'md-cam-orbital'
                : ''
            }`}
          />
        )}

        {current.type === 'image' && effect !== 'none' && (
          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
            <span className="rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs">
              <RotateCw className="mr-1 inline h-3 w-3" />
              {imageIndices.length > 1 ? 'Desliza 360°' : 'Cámara 3D'}
            </span>
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
              title={autoSpin ? 'Pausar rotación' : 'Activar rotación'}
            >
              {autoSpin ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}
      </div>

      {items.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {items.map((item, idx) => (
            <button
              key={`${item.url}-${idx}`}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                activeIdx === idx
                  ? 'border-orange-500 ring-1 ring-orange-400'
                  : 'border-transparent opacity-70 hover:opacity-100'
              }`}
            >
              {item.type === 'video' ? (
                <div className="flex h-full w-full items-center justify-center bg-stone-900 text-white">
                  <Film className="h-4 w-4 text-orange-400" />
                </div>
              ) : (
                <img src={item.url} alt="" className="h-full w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
