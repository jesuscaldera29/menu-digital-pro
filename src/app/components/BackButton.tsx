import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface BackButtonProps {
  fallbackTo?: string;
  variant?: 'light' | 'dark' | 'glass';
  label?: string;
  className?: string;
}

export function BackButton({
  fallbackTo = '/',
  variant = 'light',
  label,
  className = '',
}: BackButtonProps) {
  const navigate = useNavigate();

  function handleBack() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  }

  const variantClasses =
    variant === 'dark'
      ? 'bg-stone-700/80 text-stone-100 hover:bg-stone-600 ring-1 ring-white/10'
      : variant === 'glass'
        ? 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm ring-1 ring-white/20'
        : 'bg-stone-100 text-stone-700 hover:bg-stone-200 ring-1 ring-stone-200/70';

  return (
    <button
      type="button"
      onClick={handleBack}
      title="Volver atrás"
      aria-label="Volver atrás"
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl transition active:scale-95 ${
        label ? 'h-9 px-3 text-xs font-bold' : 'h-9 w-9'
      } ${variantClasses} ${className}`}
    >
      <ArrowLeft className="h-4 w-4" />
      {label && <span>{label}</span>}
    </button>
  );
}
