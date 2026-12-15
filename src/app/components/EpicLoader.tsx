import { UtensilsCrossed } from 'lucide-react';

interface EpicLoaderProps {
  variant?: 'splash' | 'menu' | 'panel';
  title?: string;
  subtitle?: string;
  dark?: boolean;
}

export function EpicLoader({
  variant = 'splash',
  title = 'Preparando tu Menú Digital...',
  subtitle = 'Sincronizando en tiempo real',
  dark = false,
}: EpicLoaderProps) {
  if (variant === 'menu') {
    return (
      <div className="min-h-screen bg-stone-50 pb-16">
        {/* Banner shimmer */}
        <div className="relative h-44 w-full overflow-hidden bg-stone-200 sm:h-52">
          <div className="animate-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
        </div>

        <div className="mx-auto max-w-4xl px-4">
          {/* Tarjeta cabecera + plato 3D */}
          <div className="-mt-12 rounded-3xl bg-white p-5 shadow-md ring-1 ring-stone-200/70">
            <div className="flex items-center gap-4">
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/30">
                <div className="animate-cloche-3d">
                  <UtensilsCrossed className="h-7 w-7" />
                </div>
              </div>
              <div className="flex-1 space-y-2">
                <p className="text-sm font-black text-stone-900">{title}</p>
                <div className="h-2.5 w-40 overflow-hidden rounded-full bg-stone-200">
                  <div className="animate-shimmer h-full w-1/2 rounded-full bg-orange-500" />
                </div>
                <p className="text-xs text-stone-400">{subtitle}</p>
              </div>
            </div>

            {/* Píldoras de categorías */}
            <div className="mt-4 flex gap-2 overflow-hidden">
              {[72, 92, 84, 96].map((w, idx) => (
                <div
                  key={idx}
                  style={{ width: `${w}px` }}
                  className="h-8 shrink-0 animate-pulse rounded-full bg-stone-100"
                />
              ))}
            </div>
          </div>

          {/* Grilla de productos skeleton 3D */}
          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="flex gap-3 overflow-hidden rounded-2xl bg-white p-3 shadow-xs ring-1 ring-stone-100"
              >
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-stone-200">
                  <div className="animate-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
                </div>
                <div className="flex flex-1 flex-col justify-between py-1">
                  <div className="space-y-2">
                    <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-stone-200" />
                    <div className="h-2.5 w-full animate-pulse rounded-full bg-stone-100" />
                    <div className="h-2.5 w-2/3 animate-pulse rounded-full bg-stone-100" />
                  </div>
                  <div className="h-4 w-20 animate-pulse rounded-full bg-orange-100" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'panel') {
    return (
      <div
        className={`flex min-h-[260px] flex-col items-center justify-center rounded-3xl p-8 text-center ${
          dark ? 'bg-stone-800/80 text-white' : 'bg-white text-stone-900 shadow-xs ring-1 ring-stone-100'
        }`}
      >
        <div className="animate-menu-3d relative mb-4 flex h-14 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-600/30">
          <div className="absolute top-1.5 right-1 bottom-1.5 left-2 rounded-r-lg bg-white/95" />
          <div className="animate-page-3d absolute top-1.5 right-1 bottom-1.5 left-2 rounded-r-lg bg-orange-100/90 shadow-xs" />
          <UtensilsCrossed className="relative z-10 h-5 w-5 text-orange-600" />
        </div>
        <p className="text-sm font-extrabold">{title}</p>
        <p className={`mt-1 text-xs ${dark ? 'text-stone-400' : 'text-stone-500'}`}>{subtitle}</p>
      </div>
    );
  }

  // variant === 'splash'
  return (
    <div
      className={`flex min-h-screen flex-col items-center justify-center px-6 text-center ${
        dark
          ? 'bg-gradient-to-br from-stone-950 via-stone-900 to-orange-950 text-white'
          : 'bg-gradient-to-b from-stone-50 to-orange-50/50 text-stone-900'
      }`}
    >
      {/* Libro de Menú Digital 3D */}
      <div className="relative flex flex-col items-center">
        <div className="animate-menu-3d relative flex h-24 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 via-orange-600 to-amber-600 p-2 shadow-2xl shadow-orange-600/35">
          {/* Anillos laterales */}
          <div className="absolute top-4 -left-1.5 flex flex-col gap-3">
            <span className="h-2.5 w-3.5 rounded-full bg-amber-300 shadow-xs" />
            <span className="h-2.5 w-3.5 rounded-full bg-amber-300 shadow-xs" />
            <span className="h-2.5 w-3.5 rounded-full bg-amber-300 shadow-xs" />
          </div>
          {/* Página base */}
          <div className="h-full w-full rounded-xl bg-white/95 p-2.5 shadow-inner">
            <div className="mx-auto mt-1 h-4 w-4 rounded-full bg-orange-500/20 p-0.5 text-orange-600">
              <UtensilsCrossed className="h-3 w-3" />
            </div>
            <div className="mt-2 space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-orange-200" />
              <div className="h-1.5 w-4/5 rounded-full bg-stone-200" />
              <div className="h-1.5 w-3/5 rounded-full bg-stone-200" />
            </div>
          </div>
          {/* Página pasando en 3D */}
          <div className="animate-page-3d pointer-events-none absolute inset-2 rounded-xl bg-gradient-to-r from-amber-50 to-white/90 shadow-md" />
        </div>
        {/* Sombra 3D dinámica */}
        <div className="animate-shadow-3d mt-3 h-2.5 w-16 rounded-full bg-stone-900/25 blur-[2px]" />
      </div>

      <h2 className="mt-6 text-base font-black tracking-tight sm:text-lg">{title}</h2>
      <p className={`mt-1 text-xs ${dark ? 'text-stone-400' : 'text-stone-500'}`}>{subtitle}</p>

      <div className="mt-5 h-1.5 w-44 overflow-hidden rounded-full bg-stone-200/80">
        <div className="animate-shimmer h-full w-1/2 rounded-full bg-gradient-to-r from-orange-500 to-amber-500" />
      </div>
    </div>
  );
}
