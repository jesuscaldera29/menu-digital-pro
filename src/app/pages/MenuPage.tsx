import { Bell, Clock, Home, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CartDrawer } from '../components/CartDrawer';
import { CustomerPushPrompt } from '../components/CustomerPushPrompt';
import { DemoSalesBar } from '../components/DemoSalesBar';
import { EpicLoader } from '../components/EpicLoader';
import { ProductModal } from '../components/ProductModal';
import { WelcomeHub } from '../components/WelcomeHub';
import { useCart } from '../hooks/useCart';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { apiFetch, getTenantSlugFromLocation } from '../lib/api';
import { formatCOP } from '../lib/format';
import { playAddSound } from '../lib/sounds';
import type { Category, Product, PublicTenant } from '../types';

export function MenuPage() {
  const { slug: paramSlug } = useParams<{ slug?: string }>();
  const slug = paramSlug || getTenantSlugFromLocation();
  const tableNumber = new URLSearchParams(window.location.search).get('mesa') || undefined;

  const [tenant, setTenant] = useState<PublicTenant | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [hubDismissed, setHubDismissed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const cart = useCart(tenant?.slug || slug || 'default');
  const push = usePushNotifications();

  useEffect(() => {
    setLoading(true);
    setError(null);
    const query = slug ? `?tenant=${encodeURIComponent(slug)}` : '';
    apiFetch<{ tenant: PublicTenant; categories: Category[]; products: Product[] }>(
      `/api/public/menu${query}`,
    )
      .then((data) => {
        setTenant(data.tenant);
        setCategories(data.categories);
        setProducts(data.products);
        document.title = data.tenant.name;
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'No pudimos cargar el menú');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'all' && p.categoryId !== activeCategory) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, activeCategory, search]);

  if (loading) {
    return (
      <EpicLoader
        variant="menu"
        title="Cargando carta y productos..."
        subtitle="Preparando fotos, variaciones y precios en vivo"
      />
    );
  }

  if (error || !tenant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 p-6 text-center">
        <h1 className="text-xl font-bold text-stone-900">Menú no disponible</h1>
        <p className="mt-2 text-sm text-stone-500">{error || 'Negocio no encontrado'}</p>
      </div>
    );
  }

  const themeColor = tenant.themeColor || '#ea580c';
  const showHub =
    !hubDismissed &&
    tenant.features?.welcomeHub &&
    (tenant.welcomeConfig?.mode !== 'table_only' || Boolean(tableNumber));

  if (showHub) {
    return (
      <>
        <DemoSalesBar />
        <WelcomeHub
          tenant={tenant}
          tableNumber={tableNumber}
          onEnterMenu={() => setHubDismissed(true)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-28">
      <DemoSalesBar />
      {/* Header / Banner */}
      <header className="relative bg-white shadow-xs">
        <div
          className="h-36 w-full bg-cover bg-center sm:h-48"
          style={{
            backgroundColor: themeColor,
            backgroundImage: tenant.bannerUrl ? `url(${tenant.bannerUrl})` : undefined,
          }}
        >
          <div className="h-full w-full bg-gradient-to-t from-black/55 to-transparent" />
        </div>

        <div className="mx-auto max-w-3xl px-4 pb-4">
          <div className="-mt-10 flex items-end gap-3.5">
            {tenant.logoUrl ? (
              <img
                src={tenant.logoUrl}
                alt={tenant.name}
                className="h-20 w-20 rounded-2xl border-4 border-white bg-white object-cover shadow-md"
              />
            ) : (
              <div
                style={{ backgroundColor: themeColor }}
                className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-white text-2xl font-black text-white shadow-md"
              >
                {tenant.name.slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 flex-1 pt-10">
              <h1 className="truncate text-xl font-extrabold text-stone-900 sm:text-2xl">
                {tenant.name}
              </h1>
              {tenant.tagline && (
                <p className="truncate text-xs text-stone-500 sm:text-sm">{tenant.tagline}</p>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
                tenant.openStatus.isOpen
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  tenant.openStatus.isOpen ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              {tenant.openStatus.isOpen ? 'Abierto ahora' : 'Cerrado'}
            </span>

            {tenant.openStatus.todayOpen && tenant.openStatus.todayClose && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">
                <Clock className="h-3.5 w-3.5" />
                {tenant.openStatus.todayOpen} - {tenant.openStatus.todayClose}
              </span>
            )}

            {tenant.deliveryFee > 0 && !tableNumber && (
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">
                Domicilio: {formatCOP(tenant.deliveryFee)}
              </span>
            )}
            {tableNumber && (
              <span
                style={{ backgroundColor: `${themeColor}18`, color: themeColor }}
                className="rounded-full px-3 py-1 font-extrabold"
              >
                🍽️ Mesa {tableNumber}
              </span>
            )}
            {push.supported && !push.subscribed && (
              <button
                type="button"
                onClick={() => push.subscribe({ role: 'customer', tenantSlug: tenant.slug })}
                className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 font-bold text-orange-700 ring-1 ring-orange-200 hover:bg-orange-100"
              >
                <Bell className="h-3 w-3" /> Recibir promos y alertas
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Buscador y Categorías */}
      <div className="sticky top-0 z-30 border-b border-stone-200/80 bg-stone-50/95 backdrop-blur-md">
        <div className="mx-auto max-w-3xl space-y-2.5 px-4 py-3">
          <div className="relative">
            <Search className="absolute top-2.5 left-3.5 h-4 w-4 text-stone-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar productos..."
              className="w-full rounded-xl border border-stone-200 bg-white py-2 pr-4 pl-10 text-sm focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              style={
                activeCategory === 'all' ? { backgroundColor: themeColor, color: '#fff' } : undefined
              }
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeCategory === 'all'
                  ? 'shadow-xs'
                  : 'bg-white text-stone-600 ring-1 ring-stone-200'
              }`}
            >
              Todos
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                style={
                  activeCategory === cat.id
                    ? { backgroundColor: themeColor, color: '#fff' }
                    : undefined
                }
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeCategory === cat.id
                    ? 'shadow-xs'
                    : 'bg-white text-stone-600 ring-1 ring-stone-200'
                }`}
              >
                {cat.icon ? `${cat.icon} ` : ''}
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lista de Productos */}
      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-4">
        {activeCategory === 'all' && !search.trim() && products.some((p) => p.isFeatured) && (
          <section>
            <h2 className="mb-2.5 flex items-center gap-1.5 text-sm font-extrabold text-stone-900">
              <Sparkles className="h-4 w-4 text-orange-500" /> Destacados
            </h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
              {products
                .filter((p) => p.isFeatured && p.isAvailable)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProduct(p)}
                    className="w-40 shrink-0 overflow-hidden rounded-2xl bg-white text-left shadow-xs ring-1 ring-stone-100 transition hover:shadow-md"
                  >
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.name} className="h-24 w-full object-cover" />
                    ) : (
                      <div className="flex h-24 w-full items-center justify-center bg-stone-100 text-xs text-stone-400">
                        Sin foto
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="truncate text-xs font-bold text-stone-900">{p.name}</p>
                      <p style={{ color: themeColor }} className="mt-0.5 text-xs font-extrabold">
                        {formatCOP(p.variants.length ? Math.min(...p.variants.map((v) => v.price)) : p.basePrice)}
                      </p>
                    </div>
                  </button>
                ))}
            </div>
          </section>
        )}

        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-500 shadow-xs">
            No encontramos productos con ese filtro.
          </div>
        ) : (
          <div className="space-y-6">
            {categories
              .filter((cat) => activeCategory === 'all' || cat.id === activeCategory)
              .map((cat) => {
                const catProducts = filteredProducts.filter((p) => p.categoryId === cat.id);
                if (catProducts.length === 0) return null;

                return (
                  <section key={cat.id} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b border-stone-200/80 pb-1.5">
                      <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
                        <span>{cat.icon || '🍽️'}</span>
                        <span>{cat.name}</span>
                      </h2>
                      <span className="text-xs font-semibold text-stone-400">
                        {catProducts.length} {catProducts.length === 1 ? 'opción' : 'opciones'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {catProducts.map((product) => {
                        const displayPrice =
                          product.variants.length > 0
                            ? Math.min(...product.variants.map((v) => v.price))
                            : product.basePrice;

                        return (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => setSelectedProduct(product)}
                            className={`flex gap-3 rounded-2xl bg-white p-3 text-left shadow-xs ring-1 ring-stone-100 transition hover:shadow-md active:scale-[0.99] ${
                              !product.isAvailable ? 'opacity-60' : ''
                            }`}
                          >
                            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                              {product.imageUrl ? (
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-xs text-stone-400">
                                  Sin foto
                                </div>
                              )}
                              {!product.isAvailable && (
                                <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[10px] font-bold uppercase text-white">
                                  Agotado
                                </span>
                              )}
                            </div>

                            <div className="flex min-w-0 flex-1 flex-col justify-between">
                              <div>
                                <h3 className="line-clamp-1 text-sm font-bold text-stone-900">
                                  {product.name}
                                </h3>
                                {product.description && (
                                  <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">
                                    {product.description}
                                  </p>
                                )}
                              </div>

                              <div className="mt-2 flex items-baseline justify-between">
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-sm font-extrabold text-stone-900">
                                    {product.variants.length > 0
                                      ? `Desde ${formatCOP(displayPrice)}`
                                      : formatCOP(displayPrice)}
                                  </span>
                                  {product.compareAtPrice &&
                                    product.compareAtPrice > displayPrice && (
                                      <span className="text-xs text-stone-400 line-through">
                                        {formatCOP(product.compareAtPrice)}
                                      </span>
                                    )}
                                </div>
                                <span style={{ color: themeColor }} className="text-xs font-bold">
                                  + Agregar
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
          </div>
        )}
      </main>

      {/* Barra inferior fija estilo app nativa */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-around px-2 py-2">
          <button
            type="button"
            onClick={() => {
              if (
                tenant.features?.welcomeHub &&
                (tenant.welcomeConfig?.mode !== 'table_only' || Boolean(tableNumber))
              ) {
                setHubDismissed(false);
              } else {
                setActiveCategory('all');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-stone-600 hover:text-stone-900"
          >
            <Home className="h-5 w-5" />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              setTimeout(() => searchInputRef.current?.focus(), 200);
            }}
            className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-stone-600 hover:text-stone-900"
          >
            <Search className="h-5 w-5" />
            <span>Buscar</span>
          </button>

          {(() => {
            let lastToken: string | null = null;
            try {
              lastToken = localStorage.getItem(`mdp_last_tracking_${tenant.slug}`);
            } catch {
              lastToken = null;
            }
            return lastToken ? (
              <a
                href={`/pedido/${lastToken}`}
                className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-stone-600 hover:text-stone-900"
              >
                <Clock className="h-5 w-5" />
                <span>Mi pedido</span>
              </a>
            ) : null;
          })()}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            style={cart.totalCount > 0 ? { backgroundColor: themeColor, color: '#fff' } : undefined}
            className={`relative flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold transition ${
              cart.totalCount > 0
                ? 'shadow-sm'
                : 'flex-col gap-0.5 px-3 py-1 text-[11px] font-bold text-stone-600'
            }`}
          >
            <ShoppingBag className="h-5 w-5" />
            {cart.totalCount > 0 ? (
              <span>
                {cart.totalCount} • {formatCOP(cart.subtotal)}
              </span>
            ) : (
              <span>Carrito</span>
            )}
          </button>
        </div>
      </nav>

      {selectedProduct && (
        <ProductModal
          product={selectedProduct}
          themeColor={themeColor}
          onClose={() => setSelectedProduct(null)}
          onAdd={(prod, variant, extras, qty, notes) => {
            playAddSound();
            cart.addItem(prod, variant, extras, qty, notes);
          }}
        />
      )}

      {cartOpen && (
        <CartDrawer
          tenant={tenant}
          tableNumber={tableNumber}
          items={cart.items}
          subtotal={cart.subtotal}
          onUpdateQty={cart.updateQuantity}
          onClearCart={cart.clearCart}
          onClose={() => setCartOpen(false)}
        />
      )}
      <CustomerPushPrompt tenant={tenant} />
    </div>
  );
}
