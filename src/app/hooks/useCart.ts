import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CartItem, ExtraOption, Product, ProductVariant } from '../types';

export function useCart(tenantSlug: string) {
  const storageKey = `mdp_cart_${tenantSlug || 'default'}`;

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items, storageKey]);

  const addItem = useCallback(
    (
      product: Product,
      variant: ProductVariant | null,
      extras: ExtraOption[],
      quantity: number,
      itemNotes: string,
    ) => {
      const base = variant ? variant.price : product.basePrice;
      const extrasSum = extras.reduce((acc, e) => acc + e.price, 0);
      const unitPrice = base + extrasSum;
      const extraIdsKey = extras
        .map((e) => e.id)
        .sort()
        .join(',');
      const cartKey = `${product.id}|${variant?.id ?? 'base'}|${extraIdsKey}|${itemNotes.trim()}`;

      setItems((prev) => {
        const idx = prev.findIndex((i) => i.cartKey === cartKey);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
          return next;
        }
        return [
          ...prev,
          { cartKey, product, variant, extras, quantity, itemNotes: itemNotes.trim(), unitPrice },
        ];
      });
    },
    [],
  );

  const updateQuantity = useCallback((cartKey: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + delta } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const totalCount = useMemo(() => items.reduce((acc, i) => acc + i.quantity, 0), [items]);
  const subtotal = useMemo(
    () => items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0),
    [items],
  );

  return { items, addItem, updateQuantity, clearCart, totalCount, subtotal };
}
