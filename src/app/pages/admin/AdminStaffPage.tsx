import { Plus, Trash2, UserCheck, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'manager' | 'cashier' | 'cook' | 'waiter' | 'driver';
  isActive: boolean;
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

  const loadStaff = useCallback(() => {
    apiFetch<{ staff: StaffRow[] }>('/api/admin/staff')
      .then((res) => setStaff(res.staff))
      .finally(() => setLoading(false));
  }, []);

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
            minLength={4}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="Contraseña (mín. 4 caracteres)"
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
            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-xl">
                    {meta.emoji}
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-stone-900">{s.name}</p>
                    <p className="text-xs font-semibold text-orange-700">{meta.label}</p>
                    <p className="text-[11px] text-stone-500">{s.email}</p>
                  </div>
                </div>

                {s.role !== 'owner' && (
                  <div className="flex items-center gap-1.5">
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
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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
