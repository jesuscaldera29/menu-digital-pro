export function formatCOP(amount: number): string {
  return `$${Math.round(amount).toLocaleString('es-CO')}`;
}

export function formatDateTime(iso: string): string {
  try {
    const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(normalized));
  } catch {
    return iso;
  }
}
