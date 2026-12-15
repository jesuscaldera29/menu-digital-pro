import {
  Check,
  Download,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Palette,
  Printer,
  QrCode,
  Redo2,
  RotateCcw,
  Sparkles,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackButton } from '../../components/BackButton';
import { EpicLoader } from '../../components/EpicLoader';
import { apiFetch } from '../../lib/api';
import {
  buildMenuTargetUrl,
  CARD_SIZES,
  createInitialEditorState,
  QR_TEMPLATES,
  type CardSizeId,
  type FontFamilyId,
  type QrBusinessData,
  type QrCardEditorState,
  type TemplateId,
} from '../../lib/qrCardConfig';
import {
  canvasToBlob,
  downloadAllTablesA4Pdf,
  downloadAllTablesZip,
  downloadCardPdf,
  renderQrCardCanvas,
  renderQrOnlyCanvas,
  triggerBlobDownload,
} from '../../lib/qrCardRenderer';

interface QrCardApiResponse {
  business: QrBusinessData;
  settings: {
    templateId: TemplateId;
    cardSize: CardSizeId;
    customColors?: {
      primaryColor?: string;
      secondaryColor?: string;
      backgroundColor?: string;
      textColor?: string;
      useBusinessColors?: boolean;
    };
    customContent?: {
      title?: string;
      instructions?: string;
      tableLabel?: string;
      footer?: string;
      showBusinessName?: boolean;
      showBusinessLogo?: boolean;
      showTableNumber?: boolean;
      showCommercialImage?: boolean;
      commercialImageUrl?: string;
      backgroundImageUrl?: string;
    };
    layoutSettings?: {
      qrWidthPercent?: number;
      fontFamily?: FontFamilyId;
    };
  } | null;
}

export function AdminQrDesignerPage() {
  const [business, setBusiness] = useState<QrBusinessData | null>(null);
  const [state, setState] = useState<QrCardEditorState | null>(null);
  const [history, setHistory] = useState<QrCardEditorState[]>([]);
  const [future, setFuture] = useState<QrCardEditorState[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('1');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'templates' | 'design' | 'content' | 'export'>('templates');
  const autosaveTimer = useRef<number | null>(null);
  const skipFirstAutosave = useRef(true);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    apiFetch<QrCardApiResponse>('/api/admin/qr-card')
      .then((res) => {
        setBusiness(res.business);
        const base = createInitialEditorState(
          res.business,
          res.settings?.templateId || 'gastronomic',
        );
        if (res.settings) {
          const s = res.settings;
          const merged: QrCardEditorState = {
            ...base,
            templateId: s.templateId || base.templateId,
            cardSize: s.cardSize || base.cardSize,
            useBusinessColors: s.customColors?.useBusinessColors ?? base.useBusinessColors,
            primaryColor: s.customColors?.primaryColor || base.primaryColor,
            secondaryColor: s.customColors?.secondaryColor || base.secondaryColor,
            backgroundColor: s.customColors?.backgroundColor || base.backgroundColor,
            textColor: s.customColors?.textColor || base.textColor,
            title: s.customContent?.title ?? base.title,
            instructions: s.customContent?.instructions ?? base.instructions,
            tableLabel: s.customContent?.tableLabel ?? base.tableLabel,
            footer: s.customContent?.footer ?? base.footer,
            showBusinessName: s.customContent?.showBusinessName ?? base.showBusinessName,
            showBusinessLogo: s.customContent?.showBusinessLogo ?? base.showBusinessLogo,
            showTableNumber: s.customContent?.showTableNumber ?? base.showTableNumber,
            showCommercialImage: s.customContent?.showCommercialImage ?? base.showCommercialImage,
            commercialImageUrl: s.customContent?.commercialImageUrl ?? base.commercialImageUrl,
            backgroundImageUrl: s.customContent?.backgroundImageUrl ?? base.backgroundImageUrl,
            qrWidthPercent: s.layoutSettings?.qrWidthPercent ?? base.qrWidthPercent,
            fontFamily: s.layoutSettings?.fontFamily ?? base.fontFamily,
          };
          setState(merged);
        } else {
          setState(base);
        }
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'No pudimos cargar el diseñador QR');
      })
      .finally(() => setLoading(false));
  }, []);

  const updateState = useCallback((updater: (prev: QrCardEditorState) => QrCardEditorState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  function undo() {
    if (history.length === 0 || !state) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [state, ...f]);
    setState(prev);
  }

  function redo() {
    if (future.length === 0 || !state) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, state]);
    setState(next);
  }

  // Autosave
  useEffect(() => {
    if (!state || !business) return;
    if (skipFirstAutosave.current) {
      skipFirstAutosave.current = false;
      return;
    }

    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    setSaveStatus('saving');
    autosaveTimer.current = window.setTimeout(async () => {
      try {
        await apiFetch('/api/admin/qr-card', {
          method: 'PUT',
          body: JSON.stringify({
            templateId: state.templateId,
            cardSize: state.cardSize,
            customColors: {
              primaryColor: state.primaryColor,
              secondaryColor: state.secondaryColor,
              backgroundColor: state.backgroundColor,
              textColor: state.textColor,
              useBusinessColors: state.useBusinessColors,
            },
            customContent: {
              title: state.title,
              instructions: state.instructions,
              tableLabel: state.tableLabel,
              footer: state.footer,
              showBusinessName: state.showBusinessName,
              showBusinessLogo: state.showBusinessLogo,
              showTableNumber: state.showTableNumber,
              showCommercialImage: state.showCommercialImage,
              commercialImageUrl: state.commercialImageUrl,
              backgroundImageUrl: state.backgroundImageUrl,
            },
            layoutSettings: {
              qrWidthPercent: state.qrWidthPercent,
              fontFamily: state.fontFamily,
            },
          }),
        });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 850);

    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [state, business]);

  // Live Preview Canvas Render
  useEffect(() => {
    if (!business || !state) return;
    let cancelled = false;
    setRendering(true);

    const timer = window.setTimeout(async () => {
      try {
        await document.fonts?.ready?.catch(() => {});
        const canvas = await renderQrCardCanvas(
          business,
          state,
          selectedTable || null,
        );
        if (cancelled) return;
        setPreviewUrl(canvas.toDataURL('image/png', 0.92));
      } catch {
        // ignore transient render errors
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [business, state, selectedTable]);

  const tableOptions = useMemo(() => {
    const count = Math.max(1, business?.tableCount || 10);
    return Array.from({ length: count }, (_, i) => String(i + 1));
  }, [business?.tableCount]);

  function applyTemplate(templateId: TemplateId) {
    if (!business) return;
    const tpl = QR_TEMPLATES[templateId];
    updateState((prev) => ({
      ...prev,
      templateId,
      backgroundColor: tpl.background,
      textColor: tpl.textColor,
      secondaryColor: tpl.secondary,
      primaryColor: prev.useBusinessColors ? business.themeColor || tpl.accent : tpl.accent,
      fontFamily: tpl.fontFamily,
      qrWidthPercent: tpl.qrWidthPercent,
      showCommercialImage: tpl.imageEnabled && Boolean(prev.commercialImageUrl || business.bannerUrl),
    }));
  }

  function resetDefaults() {
    if (!business || !state) return;
    updateState((prev) => createInitialEditorState(business, prev.templateId));
    showToast('ok', 'Diseño restaurado a los valores por defecto');
  }

  async function handleImageUpload(file: File, target: 'commercialImageUrl' | 'backgroundImageUrl') {
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await apiFetch<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        body: form,
      });
      updateState((prev) => ({
        ...prev,
        [target]: res.url,
        ...(target === 'commercialImageUrl' ? { showCommercialImage: true } : {}),
      }));
      showToast('ok', 'Imagen subida correctamente');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error subiendo imagen');
    }
  }

  async function handleDownloadPng() {
    if (!business || !state) return;
    setExportBusy('png');
    try {
      const canvas = await renderQrCardCanvas(business, state, selectedTable || null);
      const blob = await canvasToBlob(canvas);
      const suffix = selectedTable ? `mesa-${selectedTable}` : 'general';
      await triggerBlobDownload(blob, `${business.slug}-${suffix}.png`);
      showToast('ok', 'Tarjeta PNG (300 DPI) guardada en Descargas');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'No pudimos generar el PNG');
    } finally {
      setExportBusy(null);
    }
  }

  async function handleDownloadPdf() {
    if (!business || !state) return;
    setExportBusy('pdf');
    try {
      await downloadCardPdf(business, state, selectedTable || null);
      showToast('ok', 'Tarjeta PDF lista para imprimir');
    } catch {
      showToast('err', 'No pudimos generar el PDF');
    } finally {
      setExportBusy(null);
    }
  }

  async function handleDownloadQrOnly() {
    if (!business) return;
    setExportBusy('qronly');
    try {
      const canvas = await renderQrOnlyCanvas(business, selectedTable || null);
      const blob = await canvasToBlob(canvas);
      const suffix = selectedTable ? `mesa-${selectedTable}` : 'general';
      await triggerBlobDownload(blob, `${business.slug}-qr-${suffix}.png`);
      showToast('ok', 'Código QR guardado en Descargas');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'No pudimos exportar el QR');
    } finally {
      setExportBusy(null);
    }
  }

  async function handleDownloadAllZip() {
    if (!business || !state) return;
    setExportBusy('zip');
    try {
      await downloadAllTablesZip(business, state, tableOptions);
      showToast('ok', `ZIP con ${tableOptions.length} mesas descargado`);
    } catch {
      showToast('err', 'No pudimos generar el archivo ZIP');
    } finally {
      setExportBusy(null);
    }
  }

  async function handleDownloadA4Pdf() {
    if (!business || !state) return;
    setExportBusy('a4');
    try {
      await downloadAllTablesA4Pdf(business, state, tableOptions);
      showToast('ok', 'Hoja A4 con guías de corte lista');
    } catch {
      showToast('err', 'No pudimos generar el PDF A4');
    } finally {
      setExportBusy(null);
    }
  }

  if (loading) {
    return (
      <EpicLoader
        variant="panel"
        title="Abriendo Diseñador de Tarjetas QR..."
        subtitle="Cargando plantillas y branding del negocio"
      />
    );
  }

  if (loadError || !business || !state) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-bold text-rose-700">{loadError || 'No disponible'}</p>
      </div>
    );
  }

  const targetUrl = buildMenuTargetUrl(business, selectedTable || null);
  const currentSize = CARD_SIZES[state.cardSize] || CARD_SIZES.standard;

  return (
    <div className="space-y-4 overflow-x-hidden pb-16">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #qr-print-area, #qr-print-area * { visibility: visible !important; }
          #qr-print-area {
            position: fixed !important;
            inset: 0 !important;
            margin: auto !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200/80">
        <div className="flex items-center gap-3">
          <BackButton fallbackTo="/admin/ajustes" />
          <div>
            <h1 className="flex items-center gap-2 text-base font-black text-stone-900 sm:text-lg">
              <Sparkles className="h-4 w-4 text-orange-600" /> Diseñador de Tarjetas QR
            </h1>
            <p className="text-xs text-stone-500">
              {business.name} • {currentSize.label}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-stone-500">
            {saveStatus === 'saving' && 'Guardando...'}
            {saveStatus === 'saved' && (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <Check className="h-3.5 w-3.5" /> Guardado
              </span>
            )}
            {saveStatus === 'error' && <span className="text-rose-600">Error al guardar</span>}
          </span>

          <button
            type="button"
            onClick={undo}
            disabled={history.length === 0}
            title="Deshacer"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title="Rehacer"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-bold text-stone-700 hover:bg-stone-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restaurar
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs ${
            toast.type === 'ok'
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Main Responsive Split: Preview + Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Preview Column */}
        <div className="flex flex-col items-center rounded-3xl bg-stone-900/95 p-4 text-white shadow-sm lg:col-span-5">
          <div className="mb-3 flex w-full items-center justify-between gap-2">
            <span className="text-xs font-bold text-stone-300">Vista previa en vivo</span>
            <select
              value={selectedTable}
              onChange={(e) => setSelectedTable(e.target.value)}
              className="h-11 rounded-xl border border-stone-700 bg-stone-800 px-3 text-xs font-bold text-white"
            >
              <option value="">QR General (Sin mesa)</option>
              {tableOptions.map((n) => (
                <option key={n} value={n}>
                  Mesa {n}
                </option>
              ))}
            </select>
          </div>

          <div
            id="qr-print-area"
            className="relative flex w-full max-w-[330px] items-center justify-center rounded-2xl bg-stone-800/60 p-2"
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Vista previa tarjeta QR"
                className="max-h-[470px] w-auto rounded-xl object-contain shadow-2xl"
              />
            ) : (
              <div className="flex h-80 w-full items-center justify-center text-xs text-stone-400">
                Generando vista previa...
              </div>
            )}
            {rendering && (
              <span className="absolute top-4 right-4 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold text-white">
                Actualizando...
              </span>
            )}
          </div>

          <p className="mt-3 max-w-full truncate px-2 text-center text-[11px] text-stone-400">
            Enlace QR: {targetUrl}
          </p>
        </div>

        {/* Editor Controls Column */}
        <div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-stone-200/80 sm:p-5 lg:col-span-7">
          {/* Sub-navigation Tabs */}
          <div className="mb-4 grid grid-cols-4 gap-1.5 rounded-2xl bg-stone-100 p-1">
            {[
              { id: 'templates', label: 'Plantillas', icon: QrCode },
              { id: 'design', label: 'Diseño', icon: Palette },
              { id: 'content', label: 'Textos', icon: Type },
              { id: 'export', label: 'Exportar', icon: Download },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-extrabold transition sm:flex-row sm:gap-1.5 sm:text-xs ${
                    active ? 'bg-white text-orange-600 shadow-xs' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'templates' && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-extrabold text-stone-800">
                  Elige una plantilla profesional
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {Object.values(QR_TEMPLATES).map((tpl) => {
                    const selected = state.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={`flex min-h-[110px] flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-500'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-6 w-6 rounded-full border border-black/10"
                            style={{ backgroundColor: tpl.background }}
                          />
                          {selected && (
                            <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              Activa
                            </span>
                          )}
                        </div>
                        <div className="mt-2">
                          <p className="text-sm font-black text-stone-900">{tpl.name}</p>
                          <p className="text-[11px] text-stone-500">{tpl.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-extrabold text-stone-800">Tamaño de impresión</p>
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(CARD_SIZES).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => updateState((p) => ({ ...p, cardSize: sz.id }))}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                        state.cardSize === sz.id
                          ? 'border-orange-500 bg-orange-50 text-orange-800'
                          : 'border-stone-200 text-stone-700'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'design' && (
            <div className="space-y-4 text-xs">
              <label className="flex min-h-[44px] items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 font-bold text-stone-800">
                <span>Usar color principal del negocio ({business.themeColor})</span>
                <input
                  type="checkbox"
                  checked={state.useBusinessColors}
                  onChange={(e) =>
                    updateState((p) => ({ ...p, useBusinessColors: e.target.checked }))
                  }
                  className="h-5 w-5 accent-orange-600"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { key: 'primaryColor', label: 'Acento' },
                  { key: 'secondaryColor', label: 'Secundario' },
                  { key: 'backgroundColor', label: 'Fondo' },
                  { key: 'textColor', label: 'Texto' },
                ].map((c) => (
                  <label
                    key={c.key}
                    className="flex flex-col gap-1.5 rounded-xl border border-stone-200 p-2.5 font-bold text-stone-700"
                  >
                    <span>{c.label}</span>
                    <input
                      type="color"
                      value={String(state[c.key as keyof QrCardEditorState])}
                      onChange={(e) =>
                        updateState((p) => ({
                          ...p,
                          ...(c.key === 'primaryColor' ? { useBusinessColors: false } : {}),
                          [c.key]: e.target.value,
                        }))
                      }
                      className="h-9 w-full cursor-pointer rounded-lg border-0 bg-transparent"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 font-bold text-stone-700">
                  <span>Tipografía</span>
                  <select
                    value={state.fontFamily}
                    onChange={(e) =>
                      updateState((p) => ({ ...p, fontFamily: e.target.value as FontFamilyId }))
                    }
                    className="h-11 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-semibold"
                  >
                    <option value="Montserrat">Montserrat (Dinámica)</option>
                    <option value="Playfair Display">Playfair Display (Elegante)</option>
                    <option value="Inter">Inter (Moderna)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 font-bold text-stone-700">
                  <span>Tamaño del código QR ({state.qrWidthPercent}%)</span>
                  <input
                    type="range"
                    min={45}
                    max={76}
                    value={state.qrWidthPercent}
                    onChange={(e) =>
                      updateState((p) => ({ ...p, qrWidthPercent: Number(e.target.value) }))
                    }
                    className="mt-2 h-6 w-full accent-orange-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex min-h-[44px] items-center justify-between rounded-xl border border-stone-200 px-3 py-2 font-bold">
                  <span>Mostrar logo</span>
                  <input
                    type="checkbox"
                    checked={state.showBusinessLogo}
                    onChange={(e) =>
                      updateState((p) => ({ ...p, showBusinessLogo: e.target.checked }))
                    }
                    className="h-5 w-5 accent-orange-600"
                  />
                </label>
                <label className="flex min-h-[44px] items-center justify-between rounded-xl border border-stone-200 px-3 py-2 font-bold">
                  <span>Mostrar nombre</span>
                  <input
                    type="checkbox"
                    checked={state.showBusinessName}
                    onChange={(e) =>
                      updateState((p) => ({ ...p, showBusinessName: e.target.checked }))
                    }
                    className="h-5 w-5 accent-orange-600"
                  />
                </label>
                <label className="flex min-h-[44px] items-center justify-between rounded-xl border border-stone-200 px-3 py-2 font-bold">
                  <span>Mostrar número de mesa</span>
                  <input
                    type="checkbox"
                    checked={state.showTableNumber}
                    onChange={(e) =>
                      updateState((p) => ({ ...p, showTableNumber: e.target.checked }))
                    }
                    className="h-5 w-5 accent-orange-600"
                  />
                </label>
                <label className="flex min-h-[44px] items-center justify-between rounded-xl border border-stone-200 px-3 py-2 font-bold">
                  <span>Imagen inferior</span>
                  <input
                    type="checkbox"
                    checked={state.showCommercialImage}
                    onChange={(e) =>
                      updateState((p) => ({ ...p, showCommercialImage: e.target.checked }))
                    }
                    className="h-5 w-5 accent-orange-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-2 font-bold text-stone-700 hover:bg-stone-100">
                  <ImageIcon className="h-4 w-4 text-orange-600" />
                  <span>Subir foto inferior</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f, 'commercialImageUrl');
                    }}
                  />
                </label>
                <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-2 font-bold text-stone-700 hover:bg-stone-100">
                  <Upload className="h-4 w-4 text-orange-600" />
                  <span>Subir imagen de fondo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f, 'backgroundImageUrl');
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'content' && (
            <div className="space-y-3 text-xs">
              <label className="block font-bold text-stone-700">
                Título principal
                <input
                  type="text"
                  maxLength={80}
                  value={state.title}
                  onChange={(e) => updateState((p) => ({ ...p, title: e.target.value }))}
                  className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-sm font-semibold"
                />
              </label>

              <label className="block font-bold text-stone-700">
                Instrucciones para el cliente
                <textarea
                  rows={2}
                  maxLength={160}
                  value={state.instructions}
                  onChange={(e) => updateState((p) => ({ ...p, instructions: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-stone-200 p-3 text-sm font-medium"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block font-bold text-stone-700">
                  Etiqueta de mesa
                  <input
                    type="text"
                    maxLength={30}
                    value={state.tableLabel}
                    onChange={(e) => updateState((p) => ({ ...p, tableLabel: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-sm font-semibold"
                  />
                </label>

                <label className="block font-bold text-stone-700">
                  Pie de tarjeta
                  <input
                    type="text"
                    maxLength={80}
                    value={state.footer}
                    onChange={(e) => updateState((p) => ({ ...p, footer: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-sm font-semibold"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-3">
              <p className="text-xs font-extrabold text-stone-800">
                Tarjeta actual ({selectedTable ? `Mesa ${selectedTable}` : 'QR General'})
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={handleDownloadPng}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-xs font-extrabold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  {exportBusy === 'png' ? 'Generando PNG...' : 'Descargar Tarjeta PNG (300 DPI)'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={handleDownloadPdf}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 text-xs font-extrabold text-white hover:bg-stone-800 disabled:opacity-60"
                >
                  <FileText className="h-4 w-4" />
                  {exportBusy === 'pdf' ? 'Generando PDF...' : 'Descargar Tarjeta PDF'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={handleDownloadQrOnly}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-4 text-xs font-extrabold text-stone-800 hover:bg-stone-100 disabled:opacity-60"
                >
                  <QrCode className="h-4 w-4" />
                  {exportBusy === 'qronly' ? 'Exportando...' : 'Descargar Solo QR (PNG)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.AndroidDownloads?.printCurrentPage) {
                      window.AndroidDownloads.printCurrentPage();
                    } else {
                      window.print();
                    }
                  }}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-4 text-xs font-extrabold text-stone-800 hover:bg-stone-100"
                >
                  <Printer className="h-4 w-4" /> Imprimir Tarjeta
                </button>
              </div>

              <div className="border-t border-stone-100 pt-3">
                <p className="mb-2 text-xs font-extrabold text-stone-800">
                  Producción en lote ({tableOptions.length} mesas configuradas)
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={Boolean(exportBusy)}
                    onClick={handleDownloadAllZip}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <FileArchive className="h-4 w-4" />
                    {exportBusy === 'zip' ? 'Empaquetando ZIP...' : 'Descargar todas las mesas (ZIP)'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(exportBusy)}
                    onClick={handleDownloadA4Pdf}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Printer className="h-4 w-4" />
                    {exportBusy === 'a4' ? 'Armando A4...' : 'Hoja A4 todas las mesas (PDF)'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
