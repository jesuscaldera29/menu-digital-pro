import { Download, Edit3, FileSpreadsheet, Layers, Plus, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP } from '../../lib/format';
import type { Category, ExtraGroup, Product } from '../../types';

interface VariantDraft {
  id?: string;
  name: string;
  price: string;
  isDefault: boolean;
}

interface ExtraDraft {
  id?: string;
  name: string;
  price: string;
}

export function AdminCatalogPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [extraGroups, setExtraGroups] = useState<ExtraGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'products' | 'extras'>('products');

  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🍽️');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  // Producto (Crear / Editar)
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    categoryId: '',
    basePrice: '',
    compareAtPrice: '',
    description: '',
    imageUrl: '',
    r2Key: '',
    variants: [] as VariantDraft[],
    extraGroupIds: [] as string[],
  });
  const [uploading, setUploading] = useState(false);

  // Grupo de acompañantes / extras (Crear / Editar)
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState({
    name: '',
    minSelect: '0',
    maxSelect: '',
    isRequired: false,
    extras: [{ name: '', price: '0' }] as ExtraDraft[],
  });

  const loadCatalog = useCallback(() => {
    apiFetch<{ categories: Category[]; products: Product[]; extraGroups: ExtraGroup[] }>(
      '/api/admin/catalog',
    )
      .then((res) => {
        setCategories(res.categories);
        setProducts(res.products);
        setExtraGroups(res.extraGroups);
        if (res.categories.length && !prodForm.categoryId) {
          setProdForm((f) => ({ ...f, categoryId: res.categories[0].id }));
        }
      })
      .finally(() => setLoading(false));
  }, [prodForm.categoryId]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  function resetProdForm() {
    setEditingProdId(null);
    setProdForm({
      name: '',
      categoryId: categories[0]?.id || '',
      basePrice: '',
      compareAtPrice: '',
      description: '',
      imageUrl: '',
      r2Key: '',
      variants: [],
      extraGroupIds: [],
    });
  }

  function startEditProduct(p: Product) {
    setEditingProdId(p.id);
    setTab('products');
    setProdForm({
      name: p.name,
      categoryId: p.categoryId,
      basePrice: String(p.basePrice),
      compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '',
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      r2Key: p.r2Key || '',
      variants: p.variants.map((v) => ({
        id: v.id,
        name: v.name,
        price: String(v.price),
        isDefault: v.isDefault,
      })),
      extraGroupIds: p.extraGroupIds || [],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    if (editingCatId) {
      await apiFetch(`/api/admin/categories/${editingCatId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: newCatName.trim(), icon: newCatIcon.trim() || '🍽️' }),
      });
      setEditingCatId(null);
    } else {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newCatName.trim(),
          icon: newCatIcon.trim() || '🍽️',
          sortOrder: categories.length,
        }),
      });
    }
    setNewCatName('');
    setNewCatIcon('🍽️');
    loadCatalog();
  }

  async function deleteCategory(id: string) {
    if (!confirm('¿Eliminar esta categoría y sus productos?')) return;
    await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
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

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!prodForm.name.trim() || !prodForm.categoryId) return;

    const payload = {
      name: prodForm.name.trim(),
      categoryId: prodForm.categoryId,
      basePrice: Number(prodForm.basePrice) || 0,
      compareAtPrice: prodForm.compareAtPrice ? Number(prodForm.compareAtPrice) : null,
      description: prodForm.description.trim(),
      imageUrl: prodForm.imageUrl.trim(),
      r2Key: prodForm.r2Key || null,
      variants: prodForm.variants
        .filter((v) => v.name.trim())
        .map((v, idx) => ({
          id: v.id,
          name: v.name.trim(),
          price: Number(v.price) || 0,
          isDefault: idx === 0 ? true : v.isDefault,
          isAvailable: true,
        })),
      extraGroupIds: prodForm.extraGroupIds,
    };

    if (editingProdId) {
      await apiFetch(`/api/admin/products/${editingProdId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    resetProdForm();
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

  function resetGroupForm() {
    setEditingGroupId(null);
    setGroupForm({
      name: '',
      minSelect: '0',
      maxSelect: '',
      isRequired: false,
      extras: [{ name: '', price: '0' }],
    });
  }

  function startEditGroup(g: ExtraGroup) {
    setEditingGroupId(g.id);
    setGroupForm({
      name: g.name,
      minSelect: String(g.minSelect),
      maxSelect: g.maxSelect !== null ? String(g.maxSelect) : '',
      isRequired: g.isRequired,
      extras: g.extras.length
        ? g.extras.map((ex) => ({ id: ex.id, name: ex.name, price: String(ex.price) }))
        : [{ name: '', price: '0' }],
    });
  }

  async function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupForm.name.trim()) return;
    const payload = {
      name: groupForm.name.trim(),
      minSelect: Number(groupForm.minSelect) || 0,
      maxSelect: groupForm.maxSelect ? Number(groupForm.maxSelect) : null,
      isRequired: groupForm.isRequired,
      extras: groupForm.extras
        .filter((ex) => ex.name.trim())
        .map((ex) => ({
          id: ex.id,
          name: ex.name.trim(),
          price: Number(ex.price) || 0,
          isAvailable: true,
        })),
    };

    if (editingGroupId) {
      await apiFetch(`/api/admin/extra-groups/${editingGroupId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch('/api/admin/extra-groups', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    resetGroupForm();
    loadCatalog();
  }

  async function deleteGroup(id: string) {
    if (!confirm('¿Eliminar este grupo de acompañantes?')) return;
    await apiFetch(`/api/admin/extra-groups/${id}`, { method: 'DELETE' });
    loadCatalog();
  }

  function exportCsv() {
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const header = 'Nombre,Categoria,Precio,Descripcion,Imagen\n';
    const rows = products
      .map((p) => {
        const vals = [
          p.name,
          catMap.get(p.categoryId) || 'General',
          String(p.basePrice),
          p.description || '',
          p.imageUrl || '',
        ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
        return vals.join(',');
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catalogo-productos.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return;
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
      return {
        name: cols[0] || '',
        category: cols[1] || 'General',
        price: Number(cols[2]) || 0,
        description: cols[3] || '',
        imageUrl: cols[4] || '',
      };
    });
    await apiFetch('/api/admin/products/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    loadCatalog();
    e.target.value = '';
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-stone-500">Cargando catálogo...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Tabs Productos / Acompañantes + CSV */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'products'
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200'
            }`}
          >
            Categorías y Productos ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('extras')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'extras'
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Acompañantes y Límites ({extraGroups.length})
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"
          >
            <Download className="h-3.5 w-3.5" /> Exportar CSV
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Importar CSV
            <input type="file" accept=".csv,text/csv" onChange={importCsv} className="hidden" />
          </label>
        </div>
      </div>

      {tab === 'products' ? (
        <>
          {/* Categorías */}
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
            <h2 className="text-sm font-extrabold text-stone-900">Categorías</h2>
            <form onSubmit={handleAddCategory} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newCatIcon}
                onChange={(e) => setNewCatIcon(e.target.value)}
                placeholder="🍔"
                className="w-14 rounded-xl border border-stone-200 px-2 py-2 text-center text-sm"
                title="Ícono o emoji"
              />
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
                <Plus className="h-4 w-4" /> {editingCatId ? 'Guardar' : 'Crear'}
              </button>
              {editingCatId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(null);
                    setNewCatName('');
                    setNewCatIcon('🍽️');
                  }}
                  className="rounded-xl bg-stone-100 px-3 py-2 text-xs font-bold text-stone-600"
                >
                  Cancelar
                </button>
              )}
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              {categories.map((cat) => (
                <span
                  key={cat.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(cat.id);
                      setNewCatName(cat.name);
                      setNewCatIcon(cat.icon || '🍽️');
                    }}
                    className="inline-flex items-center gap-1 hover:text-orange-600"
                    title="Editar categoría"
                  >
                    <span>{cat.icon || '🍽️'}</span>
                    <span>{cat.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCategory(cat.id)}
                    className="ml-0.5 text-stone-400 hover:text-red-600"
                    title="Eliminar categoría"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </section>

          {/* Crear / Editar Producto */}
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-stone-900">
                {editingProdId ? 'Editar Producto' : 'Agregar Producto'}
              </h2>
              {editingProdId && (
                <button
                  type="button"
                  onClick={resetProdForm}
                  className="text-xs font-bold text-stone-500 hover:text-stone-900"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <form onSubmit={handleSaveProduct} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                placeholder="Precio base COP (ej. 22000)"
                className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                value={prodForm.compareAtPrice}
                onChange={(e) => setProdForm({ ...prodForm, compareAtPrice: e.target.value })}
                placeholder="Precio antes (tachado, opcional)"
                className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />

              <div className="flex gap-2 sm:col-span-2">
                <input
                  type="text"
                  value={prodForm.imageUrl}
                  onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                  placeholder="URL de imagen o sube una foto a R2 →"
                  className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100">
                  <Upload className="h-4 w-4" />
                  {uploading ? 'Subiendo...' : 'Subir R2'}
                  <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
                </label>
              </div>

              <textarea
                rows={2}
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                placeholder="Descripción breve del plato"
                className="rounded-xl border border-stone-200 px-3 py-2 text-sm sm:col-span-2"
              />

              {/* Variaciones / Tamaños */}
              <div className="rounded-xl bg-stone-50 p-3 sm:col-span-2">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">
                    Variaciones / Tamaños (opcional)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setProdForm((f) => ({
                        ...f,
                        variants: [
                          ...f.variants,
                          { name: '', price: f.basePrice || '0', isDefault: f.variants.length === 0 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-orange-600"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar variación
                  </button>
                </div>
                <div className="space-y-2">
                  {prodForm.variants.map((v, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={v.name}
                        onChange={(e) => {
                          const next = [...prodForm.variants];
                          next[idx].name = e.target.value;
                          setProdForm({ ...prodForm, variants: next });
                        }}
                        placeholder="Ej. Doble Carne"
                        className="flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        value={v.price}
                        onChange={(e) => {
                          const next = [...prodForm.variants];
                          next[idx].price = e.target.value;
                          setProdForm({ ...prodForm, variants: next });
                        }}
                        placeholder="Precio COP"
                        className="w-28 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setProdForm((f) => ({
                            ...f,
                            variants: f.variants.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-stone-400 hover:text-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Grupos de acompañantes asignados */}
              {extraGroups.length > 0 && (
                <div className="rounded-xl bg-stone-50 p-3 sm:col-span-2">
                  <span className="mb-2 block text-xs font-bold text-stone-700">
                    Acompañantes / Extras asignados a este plato
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {extraGroups.map((g) => {
                      const checked = prodForm.extraGroupIds.includes(g.id);
                      return (
                        <label
                          key={g.id}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                            checked
                              ? 'border-orange-500 bg-orange-50 text-orange-800'
                              : 'border-stone-200 bg-white text-stone-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setProdForm((f) => ({
                                ...f,
                                extraGroupIds: e.target.checked
                                  ? [...f.extraGroupIds, g.id]
                                  : f.extraGroupIds.filter((id) => id !== g.id),
                              }));
                            }}
                            className="accent-orange-600"
                          />
                          {g.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white sm:col-span-2"
              >
                {editingProdId ? 'Actualizar producto' : 'Guardar producto'}
              </button>
            </form>
          </section>

          {/* Lista de Productos */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                    {prod.variants.length > 0 && ` • ${prod.variants.length} var.`}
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
                      onClick={() => startEditProduct(prod)}
                      className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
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
          </section>
        </>
      ) : (
        /* TAB ACOMPAÑANTES / EXTRAS Y LÍMITES */
        <div className="space-y-5">
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-stone-900">
                {editingGroupId ? 'Editar Grupo' : 'Crear Grupo de Acompañantes / Extras'}
              </h2>
              {editingGroupId && (
                <button
                  type="button"
                  onClick={resetGroupForm}
                  className="text-xs font-bold text-stone-500"
                >
                  Cancelar
                </button>
              )}
            </div>

            <form onSubmit={handleSaveGroup} className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  value={groupForm.name}
                  onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                  placeholder="Nombre (ej. Acompañantes)"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="number"
                  min={0}
                  value={groupForm.minSelect}
                  onChange={(e) => setGroupForm({ ...groupForm, minSelect: e.target.value })}
                  placeholder="Mín. selección"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  value={groupForm.maxSelect}
                  onChange={(e) => setGroupForm({ ...groupForm, maxSelect: e.target.value })}
                  placeholder="Máx. selección"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={groupForm.isRequired}
                  onChange={(e) => setGroupForm({ ...groupForm, isRequired: e.target.checked })}
                  className="accent-orange-600"
                />
                Selección obligatoria para el cliente
              </label>

              <div className="space-y-2 rounded-xl bg-stone-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">Opciones del grupo</span>
                  <button
                    type="button"
                    onClick={() =>
                      setGroupForm((f) => ({
                        ...f,
                        extras: [...f.extras, { name: '', price: '0' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-orange-600"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar opción
                  </button>
                </div>
                {groupForm.extras.map((ex, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={ex.name}
                      onChange={(e) => {
                        const next = [...groupForm.extras];
                        next[idx].name = e.target.value;
                        setGroupForm({ ...groupForm, extras: next });
                      }}
                      placeholder="Ej. Papas a la francesa"
                      className="flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={ex.price}
                      onChange={(e) => {
                        const next = [...groupForm.extras];
                        next[idx].price = e.target.value;
                        setGroupForm({ ...groupForm, extras: next });
                      }}
                      placeholder="Precio (0 = Incluido)"
                      className="w-32 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setGroupForm((f) => ({
                          ...f,
                          extras: f.extras.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-stone-400 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white"
              >
                {editingGroupId ? 'Actualizar grupo' : 'Guardar grupo de acompañantes'}
              </button>
            </form>
          </section>

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {extraGroups.map((g) => (
              <div
                key={g.id}
                className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-stone-900">{g.name}</h3>
                    <p className="text-xs text-stone-500">
                      {g.isRequired ? 'Obligatorio' : 'Opcional'} • Mín {g.minSelect} / Máx{' '}
                      {g.maxSelect ?? 'Sin límite'}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => startEditGroup(g)}
                      className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGroup(g.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {g.extras.map((ex) => (
                    <span
                      key={ex.id}
                      className="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700"
                    >
                      {ex.name} {ex.price > 0 ? `(+${formatCOP(ex.price)})` : '(Incluido)'}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
