import { Plus, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP } from '../../lib/format';
import type { Category, Product } from '../../types';

export function AdminCatalogPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [newCatName, setNewCatName] = useState('');
  const [prodForm, setProdForm] = useState({
    name: '',
    categoryId: '',
    basePrice: '',
    description: '',
    imageUrl: '',
    r2Key: '',
  });
  const [uploading, setUploading] = useState(false);

  const loadCatalog = useCallback(() => {
    apiFetch<{ categories: Category[]; products: Product[] }>('/api/admin/catalog')
      .then((res) => {
        setCategories(res.categories);
        setProducts(res.products);
        if (res.categories.length && !prodForm.categoryId) {
          setProdForm((f) => ({ ...f, categoryId: res.categories[0].id }));
        }
      })
      .finally(() => setLoading(false));
  }, [prodForm.categoryId]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    setNewCatName('');
    loadCatalog();
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ url: string; key: string }>('/api/admin/upload', {
        method: 'POST',
        body: fd,
      });
      setProdForm((f) => ({ ...f, imageUrl: res.url, r2Key: res.key }));
    } finally {
      setUploading(false);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!prodForm.name.trim() || !prodForm.categoryId) return;
    await apiFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: prodForm.name.trim(),
        categoryId: prodForm.categoryId,
        basePrice: Number(prodForm.basePrice) || 0,
        description: prodForm.description.trim(),
        imageUrl: prodForm.imageUrl,
        r2Key: prodForm.r2Key || null,
      }),
    });
    setProdForm((f) => ({
      ...f,
      name: '',
      basePrice: '',
      description: '',
      imageUrl: '',
      r2Key: '',
    }));
    loadCatalog();
  }

  async function toggleAvailability(prod: Product) {
    await apiFetch(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !prod.isAvailable }),
    });
    setProducts((prev) =>
      prev.map((p) => (p.id === prod.id ? { ...p, isAvailable: !p.isAvailable } : p)),
    );
  }

  async function deleteProduct(id: string) {
    if (!confirm('¿Eliminar este producto?')) return;
    await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-stone-500">Cargando catálogo...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Categorías */}
      <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
        <h2 className="text-sm font-extrabold text-stone-900">Categorías</h2>
        <form onSubmit={handleAddCategory} className="mt-3 flex gap-2">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nueva categoría (ej. Hamburguesas)"
            className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" /> Crear
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700"
            >
              {cat.name}
            </span>
          ))}
        </div>
      </section>

      {/* Nuevo Producto */}
      <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
        <h2 className="text-sm font-extrabold text-stone-900">Agregar Producto</h2>
        <form onSubmit={handleAddProduct} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={prodForm.name}
            onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
            placeholder="Nombre del producto"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <select
            value={prodForm.categoryId}
            onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            min={0}
            value={prodForm.basePrice}
            onChange={(e) => setProdForm({ ...prodForm, basePrice: e.target.value })}
            placeholder="Precio COP (ej. 18000)"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100">
            <Upload className="h-4 w-4" />
            {uploading ? 'Subiendo a R2...' : prodForm.imageUrl ? 'Foto lista ✓' : 'Subir foto (R2)'}
            <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
          </label>
          <textarea
            rows={2}
            value={prodForm.description}
            onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
            placeholder="Descripción breve del producto"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm sm:col-span-2"
          />
          <button
            type="submit"
            className="rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white sm:col-span-2"
          >
            Guardar producto
          </button>
        </form>
      </section>

      {/* Lista de Productos */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-extrabold text-stone-900">
          Productos ({products.length})
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {products.map((prod) => (
            <div
              key={prod.id}
              className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-xs ring-1 ring-stone-100"
            >
              {prod.imageUrl ? (
                <img
                  src={prod.imageUrl}
                  alt={prod.name}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-[10px] text-stone-400">
                  Sin foto
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-stone-900">{prod.name}</p>
                <p className="text-xs font-semibold text-stone-600">
                  {formatCOP(prod.basePrice)} COP
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAvailability(prod)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                      prod.isAvailable
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {prod.isAvailable ? 'Disponible' : 'Agotado'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProduct(prod.id)}
                    className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
