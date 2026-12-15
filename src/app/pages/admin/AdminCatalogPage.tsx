import {
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileSpreadsheet,
  Film,
  ImagePlus,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP } from '../../lib/format';
import type { Category, ExtraGroup, MediaEffect, Product, ProductMediaItem } from '../../types';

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
    media: [] as ProductMediaItem[],
    mediaEffect: 'orbital' as MediaEffect,
    variants: [] as VariantDraft[],
    extraGroupIds: [] as string[],
  });
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaType, setNewMediaType] = useState<'image' | 'video'>('image');
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [showProductForm, setShowProductForm] = useState(false);
  const [showCategoriesPanel, setShowCategoriesPanel] = useState(false);

  // Mini modal para crear grupo de acompañantes sin salir de Agregar Producto
  const [showInlineExtraModal, setShowInlineExtraModal] = useState(false);
  const [savingInlineExtra, setSavingInlineExtra] = useState(false);
  const [inlineGroupForm, setInlineGroupForm] = useState({
    name: '',
    minSelect: '0',
    maxSelect: '',
    isRequired: false,
    extras: [{ name: '', price: '0' }] as ExtraDraft[],
  });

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
        if (res.categories.length) {
          setProdForm((f) => ({ ...f, categoryId: f.categoryId || res.categories[0].id }));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  function resetProdForm() {
    setEditingProdId(null);
    setShowProductForm(false);
    setProdForm({
      name: '',
      categoryId: categories[0]?.id || '',
      basePrice: '',
      compareAtPrice: '',
      description: '',
      imageUrl: '',
      r2Key: '',
      media: [],
      mediaEffect: 'orbital',
      variants: [],
      extraGroupIds: [],
    });
    setNewMediaUrl('');
  }

  function startEditProduct(p: Product) {
    setEditingProdId(p.id);
    setTab('products');
    setShowProductForm(true);
    const existingMedia: ProductMediaItem[] =
      p.media && p.media.length > 0
        ? p.media
        : p.imageUrl
          ? [{ type: 'image', url: p.imageUrl, ...(p.r2Key ? { r2Key: p.r2Key } : {}) }]
          : [];
    setProdForm({
      name: p.name,
      categoryId: p.categoryId,
      basePrice: String(p.basePrice),
      compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '',
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      r2Key: p.r2Key || '',
      media: existingMedia,
      mediaEffect: p.mediaEffect || 'orbital',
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

  function detectMediaType(url: string, fallback: 'image' | 'video'): 'image' | 'video' {
    const lower = url.toLowerCase();
    if (
      lower.includes('.mp4') ||
      lower.includes('.webm') ||
      lower.includes('youtube.com') ||
      lower.includes('youtu.be') ||
      lower.includes('vimeo.com')
    ) {
      return 'video';
    }
    return fallback;
  }

  function addMediaUrlToProduct() {
    const clean = newMediaUrl.trim();
    if (!clean) return;
    const type = detectMediaType(clean, newMediaType);
    setProdForm((f) => {
      const nextMedia = [...f.media, { type, url: clean }];
      return {
        ...f,
        media: nextMedia,
        imageUrl: !f.imageUrl && type === 'image' ? clean : f.imageUrl,
      };
    });
    setNewMediaUrl('');
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploadedItems: ProductMediaItem[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await apiFetch<{ url: string; key: string }>('/api/admin/upload', {
          method: 'POST',
          body: fd,
        });
        const isVideo = file.type.startsWith('video/') || /\.(mp4|webm)$/i.test(file.name);
        uploadedItems.push({
          type: isVideo ? 'video' : 'image',
          url: res.url,
          r2Key: res.key,
        });
      }
      setProdForm((f) => {
        const nextMedia = [...f.media, ...uploadedItems];
        const firstImage = uploadedItems.find((i) => i.type === 'image');
        return {
          ...f,
          media: nextMedia,
          imageUrl: !f.imageUrl && firstImage ? firstImage.url : f.imageUrl,
          r2Key: !f.r2Key && firstImage?.r2Key ? firstImage.r2Key : f.r2Key,
        };
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleCreateInlineExtraGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!inlineGroupForm.name.trim()) return;
    setSavingInlineExtra(true);
    try {
      const cleanExtras = inlineGroupForm.extras
        .filter((x) => x.name.trim())
        .map((x) => ({
          name: x.name.trim(),
          price: Number(x.price) || 0,
          isAvailable: true,
        }));
      const payload = {
        name: inlineGroupForm.name.trim(),
        minSelect: Number(inlineGroupForm.minSelect) || 0,
        maxSelect: inlineGroupForm.maxSelect ? Number(inlineGroupForm.maxSelect) : null,
        isRequired: inlineGroupForm.isRequired,
        extras: cleanExtras,
      };
      const res = await apiFetch<{ id: string }>('/api/admin/extra-groups', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const createdGroup: ExtraGroup = {
        id: res.id,
        name: payload.name,
        minSelect: payload.minSelect,
        maxSelect: payload.maxSelect,
        isRequired: payload.isRequired,
        extras: cleanExtras.map((ex, i) => ({
          id: `temp-${i}`,
          groupId: res.id,
          name: ex.name,
          price: ex.price,
          isAvailable: true,
        })),
      };
      setExtraGroups((prev) => [...prev, createdGroup]);
      setProdForm((f) => ({
        ...f,
        extraGroupIds: f.extraGroupIds.includes(res.id)
          ? f.extraGroupIds
          : [...f.extraGroupIds, res.id],
      }));
      setInlineGroupForm({
        name: '',
        minSelect: '0',
        maxSelect: '',
        isRequired: false,
        extras: [{ name: '', price: '0' }],
      });
      setShowInlineExtraModal(false);
    } finally {
      setSavingInlineExtra(false);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!prodForm.name.trim() || !prodForm.categoryId) return;

    const firstImg = prodForm.media.find((m) => m.type === 'image');
    const finalImageUrl = prodForm.imageUrl.trim() || firstImg?.url || '';
    const finalMedia =
      prodForm.media.length > 0
        ? prodForm.media
        : finalImageUrl
          ? [{ type: 'image' as const, url: finalImageUrl, ...(prodForm.r2Key ? { r2Key: prodForm.r2Key } : {}) }]
          : [];

    const payload = {
      name: prodForm.name.trim(),
      categoryId: prodForm.categoryId,
      basePrice: Number(prodForm.basePrice) || 0,
      compareAtPrice: prodForm.compareAtPrice ? Number(prodForm.compareAtPrice) : null,
      description: prodForm.description.trim(),
      imageUrl: finalImageUrl,
      r2Key: prodForm.r2Key || firstImg?.r2Key || null,
      media: finalMedia,
      mediaEffect: prodForm.mediaEffect,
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

  const groupedProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const groups = categories
      .map((cat) => ({
        category: cat,
        items: filtered.filter((p) => p.categoryId === cat.id),
      }))
      .filter((g) => g.items.length > 0);

    const catIds = new Set(categories.map((c) => c.id));
    const uncategorized = filtered.filter((p) => !catIds.has(p.categoryId));
    if (uncategorized.length > 0) {
      groups.push({
        category: {
          id: '__none',
          name: 'Otras categorías',
          slug: 'otras',
          icon: '📦',
          description: '',
          imageUrl: '',
          sortOrder: 999,
          isActive: true,
        },
        items: uncategorized,
      });
    }
    return groups;
  }, [products, categories, searchQuery, catFilter]);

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
          {/* Barra superior instintiva: Nuevo Producto + Categorías + Buscador */}
          <section className="space-y-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (showProductForm && !editingProdId) {
                    setShowProductForm(false);
                  } else {
                    resetProdForm();
                    setShowProductForm(true);
                  }
                }}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-orange-700 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                {showProductForm && !editingProdId ? 'Cerrar formulario' : 'Nuevo Producto'}
              </button>

              <button
                type="button"
                onClick={() => setShowCategoriesPanel((v) => !v)}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-stone-100 px-3.5 py-2 text-xs font-extrabold text-stone-800 hover:bg-stone-200"
              >
                <span>Categorías ({categories.length})</span>
                {showCategoriesPanel ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar plato por nombre..."
                  className="h-[42px] w-full rounded-xl border border-stone-200 bg-stone-50 pr-3 pl-9 text-xs font-semibold focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Filtro rápido por categoría */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  catFilter === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                Todas ({products.length})
              </button>
              {categories.map((cat) => {
                const count = products.filter((p) => p.categoryId === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCatFilter(cat.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      catFilter === cat.id
                        ? 'bg-orange-600 text-white'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {cat.icon || '🍽️'} {cat.name} ({count})
                  </button>
                );
              })}
            </div>
          </section>

          {/* Categorías (panel colapsable y 100% responsive en móvil) */}
          {showCategoriesPanel && (
            <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100 sm:p-5">
              <h2 className="text-sm font-extrabold text-stone-900">Gestionar Categorías</h2>
              <form onSubmit={handleAddCategory} className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newCatIcon}
                  onChange={(e) => setNewCatIcon(e.target.value)}
                  placeholder="🍔"
                  className="h-[42px] w-14 shrink-0 rounded-xl border border-stone-200 px-2 text-center text-sm"
                  title="Ícono o emoji"
                />
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Nueva categoría (ej. Hamburguesas)"
                  className="h-[42px] min-w-[160px] flex-1 rounded-xl border border-stone-200 px-3 text-sm focus:border-orange-500 focus:outline-none"
                />
                <div className="flex w-full gap-2 sm:w-auto">
                  <button
                    type="submit"
                    className="inline-flex h-[42px] flex-1 items-center justify-center gap-1 rounded-xl bg-stone-900 px-4 text-xs font-bold text-white sm:flex-none"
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
                      className="h-[42px] rounded-xl bg-stone-100 px-3 text-xs font-bold text-stone-600"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700"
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
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Crear / Editar Producto */}
          {showProductForm && (
            <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-orange-200 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-stone-900">
                  {editingProdId ? 'Editar Producto' : 'Agregar Producto'}
                </h2>
                <button
                  type="button"
                  onClick={resetProdForm}
                  className="text-xs font-bold text-stone-500 hover:text-stone-900"
                >
                  Cerrar
                </button>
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

              <div className="space-y-2.5 rounded-xl bg-stone-50 p-3 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
                    <ImagePlus className="h-3.5 w-3.5 text-orange-600" />
                    Galería multimedia (múltiples fotos y videos)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-orange-600" />
                    <select
                      value={prodForm.mediaEffect}
                      onChange={(e) =>
                        setProdForm((f) => ({ ...f, mediaEffect: e.target.value as MediaEffect }))
                      }
                      className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-bold text-stone-700"
                    >
                      <option value="orbital">Efecto Cámara Orbital 3D</option>
                      <option value="spin360">Efecto Rotativo 360°</option>
                      <option value="none">Imagen estática</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <div className="flex min-w-0 flex-1 gap-2">
                    <select
                      value={newMediaType}
                      onChange={(e) => setNewMediaType(e.target.value as 'image' | 'video')}
                      className="h-[42px] shrink-0 rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-semibold"
                    >
                      <option value="image">Foto</option>
                      <option value="video">Video</option>
                    </select>
                    <input
                      type="text"
                      value={newMediaUrl}
                      onChange={(e) => setNewMediaUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addMediaUrlToProduct();
                        }
                      }}
                      placeholder="URL de foto, MP4 o YouTube"
                      className="h-[42px] min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={addMediaUrlToProduct}
                      className="inline-flex h-[42px] flex-1 items-center justify-center gap-1 rounded-xl bg-stone-900 px-3 text-xs font-bold text-white hover:bg-stone-800 sm:flex-none"
                    >
                      <Plus className="h-3.5 w-3.5" /> Agregar URL
                    </button>
                    <label className="flex h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-100 sm:flex-none">
                      <Upload className="h-3.5 w-3.5 text-orange-600" />
                      {uploading ? 'Subiendo...' : 'Subir fotos/videos'}
                      <input
                        type="file"
                        multiple
                        accept="image/*,video/mp4,video/webm"
                        onChange={handleUploadImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {prodForm.media.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {prodForm.media.map((item, idx) => {
                      const isCover = prodForm.imageUrl === item.url && item.type === 'image';
                      return (
                        <div
                          key={`${item.url}-${idx}`}
                          className={`group relative h-16 w-16 overflow-hidden rounded-xl border bg-white ${
                            isCover ? 'border-orange-500 ring-2 ring-orange-400' : 'border-stone-200'
                          }`}
                        >
                          {item.type === 'video' ? (
                            <div className="flex h-full w-full flex-col items-center justify-center bg-stone-900 text-[9px] font-bold text-white">
                              <Film className="h-4 w-4 text-orange-400" />
                              Video
                            </div>
                          ) : (
                            <img src={item.url} alt="" className="h-full w-full object-cover" />
                          )}
                          {item.type === 'image' && !isCover && (
                            <button
                              type="button"
                              onClick={() =>
                                setProdForm((f) => ({
                                  ...f,
                                  imageUrl: item.url,
                                  r2Key: item.r2Key || '',
                                }))
                              }
                              title="Usar como portada"
                              className="absolute right-0 bottom-0 left-0 bg-black/70 py-0.5 text-[9px] font-bold text-white opacity-0 transition group-hover:opacity-100"
                            >
                              Portada
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setProdForm((f) => {
                                const next = f.media.filter((_, i) => i !== idx);
                                const nextCover =
                                  f.imageUrl === item.url
                                    ? next.find((m) => m.type === 'image')?.url || ''
                                    : f.imageUrl;
                                return { ...f, media: next, imageUrl: nextCover };
                              })
                            }
                            className="absolute top-0.5 right-0.5 rounded-full bg-black/75 p-0.5 text-white hover:bg-red-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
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

              {/* Grupos de acompañantes asignados + creación rápida inline */}
              <div className="rounded-xl bg-stone-50 p-3 sm:col-span-2">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-700">
                    Acompañantes / Extras asignados a este plato
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInlineExtraModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-orange-100 px-2.5 py-1 text-xs font-extrabold text-orange-700 hover:bg-orange-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Crear acompañante aquí
                  </button>
                </div>
                {extraGroups.length === 0 ? (
                  <p className="text-xs text-stone-400">
                    Aún no tienes grupos de acompañantes. Crea uno aquí mismo sin salir del producto.
                  </p>
                ) : (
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
                )}
              </div>

              <button
                type="submit"
                className="rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white sm:col-span-2"
              >
                {editingProdId ? 'Actualizar producto' : 'Guardar producto'}
              </button>
            </form>
          </section>
          )}

          {/* Lista de Productos Organizada por Categorías */}
          {groupedProducts.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-500 ring-1 ring-stone-100">
              {products.length === 0
                ? 'Aún no tienes platos creados. Pulsa "+ Nuevo Producto" para comenzar.'
                : 'No encontramos platos con ese filtro o búsqueda.'}
            </div>
          ) : (
            <div className="space-y-5">
              {groupedProducts.map(({ category, items }) => (
                <section key={category.id} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
                      <span>{category.icon || '🍽️'}</span>
                      <span>{category.name}</span>
                      <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-bold text-stone-600">
                        {items.length}
                      </span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {items.map((prod) => (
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
                              title="Editar producto"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProduct(prod.id)}
                              className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                              title="Eliminar producto"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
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

      {showInlineExtraModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-black text-stone-900">
                Crear grupo de acompañantes / extras
              </h3>
              <button
                type="button"
                onClick={() => setShowInlineExtraModal(false)}
                className="rounded-lg bg-stone-100 p-1.5 text-stone-500 hover:bg-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInlineExtraGroup} className="space-y-3">
              <input
                type="text"
                required
                value={inlineGroupForm.name}
                onChange={(e) => setInlineGroupForm({ ...inlineGroupForm, name: e.target.value })}
                placeholder="Nombre del grupo (ej. Elige tus salsas)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2 text-xs">
                <input
                  type="number"
                  min={0}
                  value={inlineGroupForm.minSelect}
                  onChange={(e) =>
                    setInlineGroupForm({ ...inlineGroupForm, minSelect: e.target.value })
                  }
                  placeholder="Mínimo"
                  className="rounded-xl border border-stone-200 px-2.5 py-2"
                />
                <input
                  type="number"
                  min={1}
                  value={inlineGroupForm.maxSelect}
                  onChange={(e) =>
                    setInlineGroupForm({ ...inlineGroupForm, maxSelect: e.target.value })
                  }
                  placeholder="Máximo (opcional)"
                  className="rounded-xl border border-stone-200 px-2.5 py-2"
                />
                <label className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-2 py-2 font-bold text-stone-700">
                  <input
                    type="checkbox"
                    checked={inlineGroupForm.isRequired}
                    onChange={(e) =>
                      setInlineGroupForm({ ...inlineGroupForm, isRequired: e.target.checked })
                    }
                    className="accent-orange-600"
                  />
                  Obligatorio
                </label>
              </div>

              <div className="space-y-2 rounded-xl bg-stone-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">Opciones</span>
                  <button
                    type="button"
                    onClick={() =>
                      setInlineGroupForm((g) => ({
                        ...g,
                        extras: [...g.extras, { name: '', price: '0' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-orange-600"
                  >
                    <Plus className="h-3.5 w-3.5" /> Opción
                  </button>
                </div>
                {inlineGroupForm.extras.map((ex, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={ex.name}
                      onChange={(e) => {
                        const next = [...inlineGroupForm.extras];
                        next[idx].name = e.target.value;
                        setInlineGroupForm({ ...inlineGroupForm, extras: next });
                      }}
                      placeholder="Nombre (ej. Salsa BBQ)"
                      className="flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={ex.price}
                      onChange={(e) => {
                        const next = [...inlineGroupForm.extras];
                        next[idx].price = e.target.value;
                        setInlineGroupForm({ ...inlineGroupForm, extras: next });
                      }}
                      placeholder="Precio"
                      className="w-24 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setInlineGroupForm((g) => ({
                          ...g,
                          extras: g.extras.filter((_, i) => i !== idx),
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
                disabled={savingInlineExtra}
                className="w-full rounded-xl bg-orange-600 py-2.5 text-xs font-extrabold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {savingInlineExtra ? 'Guardando...' : 'Guardar y asignar al producto'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
