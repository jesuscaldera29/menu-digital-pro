import { Check, Copy, Eye, EyeOff, KeyRound, Plus, Trash2, UserCheck, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'manager' | 'cashier' | 'cook' | 'waiter' | 'driver';
  isActive: boolean;
  staffAccessPass?: string | null;
}

const ROLE_LABELS: Record<StaffRow['role'], { label: string; emoji: string }> = {
  owner: { label: 'Dueño', emoji: '👑' },
  manager: { label: 'Administrador', emoji: '🛡️' },
  cashier: { label: 'Cajero', emoji: '💵' },
  cook: { label: 'Cocinero (KDS)', emoji: '🍳' },
  waiter: { label: 'Mesero', emoji: '📝' },
  driver: { label: 'Repartidor', emoji: '🛵' },
};

export function AdminStaffPage() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'waiter' as 'manager' | 'cashier' | 'cook' | 'waiter' | 'driver',
  });
  const [error, setError] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingPassId, setEditingPassId] = useState<string | null>(null);
  const [newPass, setNewPass] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const loadStaff = useCallback(() => {
    apiFetch<{ staff: StaffRow[] }>('/api/admin/staff')
      .then((res) => setStaff(res.staff))
      .finally(() => setLoading(false));
  }, []);

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function copyCredentials(s: StaffRow) {
    const text = s.staffAccessPass
      ? `Correo: ${s.email}\nContraseña: ${s.staffAccessPass}`
      : `Correo: ${s.email}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(s.id);
      setTimeout(() => setCopiedId((curr) => (curr === s.id ? null : curr)), 2000);
    } catch {
      setError('No se pudo copiar al portapapeles');
    }
  }

  async function handleUpdatePassword(id: string) {
    if (newPass.trim().length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres');
      return;
    }
    setError(null);
    setSavingPass(true);
    try {
      await apiFetch(`/api/admin/staff/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPass.trim() }),
      });
      setEditingPassId(null);
      setNewPass('');
      setRevealedIds((prev) => ({ ...prev, [id]: true }));
      loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar contraseña');
    } finally {
      setSavingPass(false);
    }
  }

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ name: '', email: '', password: '', role: 'waiter' });
      loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando empleado');
    }
  }

  async function toggleActive(s: StaffRow) {
    await apiFetch(`/api/admin/staff/${s.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    loadStaff();
  }

  async function removeStaff(id: string) {
    if (!confirm('¿Eliminar este miembro del equipo?')) return;
    await apiFetch(`/api/admin/staff/${id}`, { method: 'DELETE' });
    loadStaff();
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-stone-500">Cargando personal...</div>;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
          <Plus className="h-4 w-4 text-orange-600" /> Agregar Personal / Rol Operativo
        </h2>
        <p className="mt-1 text-xs text-stone-500">
          Cada empleado inicia sesión en <code>/login</code> y entra directo a su pantalla (Cocina,
          Mesas, Reparto o Caja).
        </p>

        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Nombre completo"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <select
            value={form.role}
            onChange={(e) =>
              setForm({
                ...form,
                role: e.target.value as typeof form.role,
              })
            }
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold"
          >
            <option value="waiter">📝 Mesero</option>
            <option value="cook">🍳 Cocinero (KDS)</option>
            <option value="cashier">💵 Cajero (Cobros)</option>
            <option value="driver">🛵 Repartidor</option>
            <option value="manager">🛡️ Administrador</option>
          </select>
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Correo de acceso"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="Contraseña (mín. 6 caracteres)"
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          {error && <p className="text-xs font-medium text-red-600 sm:col-span-2">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white sm:col-span-2"
          >
            Crear usuario de equipo
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
          <Users className="h-4 w-4 text-stone-700" /> Equipo Registrado ({staff.length})
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {staff.map((s) => {
            const meta = ROLE_LABELS[s.role] || { label: s.role, emoji: '👤' };
            const isRevealed = !!revealedIds[s.id];
            const isEditingPass = editingPassId === s.id;
            return (
              <div
                key={s.id}
                className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-xl">
                      {meta.emoji}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-stone-900">{s.name}</p>
                      <p className="text-xs font-semibold text-orange-700">{meta.label}</p>
                      <p className="truncate text-[11px] text-stone-500">{s.email}</p>
                    </div>
                  </div>

                  {s.role !== 'owner' && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleActive(s)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                          s.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-stone-100 text-stone-500'
                        }`}
                      >
                        <UserCheck className="h-3 w-3" />
                        {s.isActive ? 'Activo' : 'Inactivo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStaff(s.id)}
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        title="Eliminar usuario"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {s.role !== 'owner' && (
                  <div className="rounded-xl bg-stone-50 p-2.5 text-xs ring-1 ring-stone-100">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-[11px] text-stone-500">
                          Usuario: <span className="font-semibold text-stone-800">{s.email}</span>
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Clave:{' '}
                          {s.staffAccessPass ? (
                            <span className="font-mono font-bold text-stone-900">
                              {isRevealed ? s.staffAccessPass : '••••••••'}
                            </span>
                          ) : (
                            <span className="italic text-stone-400">
                              Sin clave guardada — usa «Cambiar clave»
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {s.staffAccessPass && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleReveal(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
                              title={isRevealed ? 'Ocultar clave' : 'Ver clave'}
                            >
                              {isRevealed ? (
                                <>
                                  <EyeOff className="h-3 w-3" /> Ocultar
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" /> Ver
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyCredentials(s)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
                              title="Copiar usuario y clave"
                            >
                              {copiedId === s.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" /> Copiado
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copiar
                                </>
                              )}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingPass) {
                              setEditingPassId(null);
                              setNewPass('');
                            } else {
                              setEditingPassId(s.id);
                              setNewPass('');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-700 ring-1 ring-orange-200 hover:bg-orange-100"
                        >
                          <KeyRound className="h-3 w-3" /> Cambiar clave
                        </button>
                      </div>
                    </div>

                    {isEditingPass && (
                      <div className="mt-2 flex items-center gap-1.5 border-t border-stone-200 pt-2">
                        <input
                          type="text"
                          value={newPass}
                          onChange={(e) => setNewPass(e.target.value)}
                          placeholder="Nueva clave (mín. 6)"
                          className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={savingPass}
                          onClick={() => handleUpdatePassword(s.id)}
                          className="rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
                        >
                          {savingPass ? '...' : 'Guardar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPassId(null);
                            setNewPass('');
                          }}
                          className="rounded-lg bg-stone-200 px-2 py-1.5 text-[11px] font-semibold text-stone-700"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
