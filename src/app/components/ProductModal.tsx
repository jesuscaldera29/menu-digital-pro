import { Minus, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatCOP } from '../lib/format';
import type { ExtraOption, Product, ProductVariant } from '../types';

interface Props {
  product: Product;
  themeColor: string;
  onClose: () => void;
  onAdd: (
    product: Product,
    variant: ProductVariant | null,
    extras: ExtraOption[],
    quantity: number,
    notes: string,
  ) => void;
}

export function ProductModal({ product, themeColor, onClose, onAdd }: Props) {
  const availableVariants = product.variants.filter((v) => v.isAvailable);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    () => availableVariants.find((v) => v.isDefault) || availableVariants[0] || null,
  );
  const [selectedExtras, setSelectedExtras] = useState<Record<string, ExtraOption>>({});
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  const extrasList = useMemo(() => Object.values(selectedExtras), [selectedExtras]);
  const unitPrice = useMemo(() => {
    const base = selectedVariant ? selectedVariant.price : product.basePrice;
    return base + extrasList.reduce((acc, e) => acc + e.price, 0);
  }, [selectedVariant, product.basePrice, extrasList]);

  const missingRequired = useMemo(() => {
    return product.extraGroups.some((grp) => {
      if (!grp.isRequired && grp.minSelect === 0) return false;
      const count = grp.extras.filter((ex) => Boolean(selectedExtras[ex.id])).length;
      const min = Math.max(grp.minSelect, grp.isRequired ? 1 : 0);
      return count < min;
    });
  }, [product.extraGroups, selectedExtras]);

  function toggleExtra(groupId: string, extra: ExtraOption, maxSelect: number | null) {
    setSelectedExtras((prev) => {
      const next = { ...prev };
      if (next[extra.id]) {
        delete next[extra.id];
        return next;
      }
      if (maxSelect === 1) {
        const group = product.extraGroups.find((g) => g.id === groupId);
        group?.extras.forEach((e) => delete next[e.id]);
      } else if (maxSelect && maxSelect > 1) {
        const group = product.extraGroups.find((g) => g.id === groupId);
        const currentCount = group?.extras.filter((e) => Boolean(next[e.id])).length ?? 0;
        if (currentCount >= maxSelect) return prev;
      }
      next[extra.id] = extra;
      return next;
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow-md hover:bg-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="overflow-y-auto">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-56 w-full object-cover"
            />
          ) : (
            <div className="flex h-36 w-full items-center justify-center bg-stone-100 text-stone-400">
              Sin imagen
            </div>
          )}

          <div className="space-y-5 p-5">
            <div>
              <h2 className="text-xl font-bold text-stone-900">{product.name}</h2>
              {product.description && (
                <p className="mt-1 text-sm text-stone-600">{product.description}</p>
              )}
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-lg font-bold text-stone-900">
                  {formatCOP(selectedVariant ? selectedVariant.price : product.basePrice)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > product.basePrice && (
                  <span className="text-sm text-stone-400 line-through">
                    {formatCOP(product.compareAtPrice)}
                  </span>
                )}
              </div>
            </div>

            {availableVariants.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-800">Elige una opción</span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                    Obligatorio
                  </span>
                </div>
                <div className="space-y-2">
                  {availableVariants.map((variant) => {
                    const active = selectedVariant?.id === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                          active
                            ? 'border-orange-500 bg-orange-50/70 font-semibold text-stone-900'
                            : 'border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        <span>{variant.name}</span>
                        <span>{formatCOP(variant.price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {product.extraGroups.map((group) => {
              const selectedCount = group.extras.filter((ex) =>
                Boolean(selectedExtras[ex.id]),
              ).length;
              const minReq = Math.max(group.minSelect, group.isRequired ? 1 : 0);
              const limitReached =
                group.maxSelect !== null && group.maxSelect > 1 && selectedCount >= group.maxSelect;

              return (
                <div key={group.id}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-stone-800">{group.name}</span>
                    <div className="flex items-center gap-1.5">
                      {group.maxSelect !== null && (
                        <span className="text-[11px] font-medium text-stone-500">
                          {selectedCount}/{group.maxSelect}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          minReq > 0 && selectedCount < minReq
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {minReq > 0
                          ? group.maxSelect === 1
                            ? 'Obligatorio (1)'
                            : group.maxSelect
                              ? `Obligatorio (${minReq}-${group.maxSelect})`
                              : `Mín. ${minReq}`
                          : group.maxSelect
                            ? `Opcional (máx. ${group.maxSelect})`
                            : 'Opcional'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {group.extras
                      .filter((e) => e.isAvailable)
                      .map((extra) => {
                        const checked = Boolean(selectedExtras[extra.id]);
                        const disabled = !checked && limitReached;
                        return (
                          <button
                            key={extra.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => toggleExtra(group.id, extra, group.maxSelect)}
                            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                              checked
                                ? 'border-orange-500 bg-orange-50/70 font-medium text-stone-900'
                                : disabled
                                  ? 'cursor-not-allowed border-stone-100 bg-stone-50 text-stone-400'
                                  : 'border-stone-200 hover:border-stone-300'
                            }`}
                          >
                            <span>{extra.name}</span>
                            <span className={disabled ? 'text-stone-400' : 'text-stone-600'}>
                              {extra.price > 0 ? `+${formatCOP(extra.price)}` : 'Incluido'}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              );
            })}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-stone-800">
                Notas para este producto
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Sin cebolla, salsa aparte..."
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-stone-100 bg-white p-4">
          <div className="flex items-center rounded-xl border border-stone-200 bg-stone-50">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="p-2.5 text-stone-600 hover:text-stone-900"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-8 text-center text-sm font-bold">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
              className="p-2.5 text-stone-600 hover:text-stone-900"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!product.isAvailable || missingRequired}
            onClick={() => {
              onAdd(product, selectedVariant, extrasList, quantity, notes);
              onClose();
            }}
            style={{ backgroundColor: product.isAvailable && !missingRequired ? themeColor : undefined }}
            className="flex-1 rounded-xl bg-stone-300 py-3 text-center text-sm font-bold text-white shadow-sm transition active:scale-[0.99] disabled:cursor-not-allowed"
          >
            {!product.isAvailable
              ? 'Producto agotado'
              : missingRequired
                ? 'Selecciona opciones obligatorias'
                : `Agregar • ${formatCOP(unitPrice * quantity)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
