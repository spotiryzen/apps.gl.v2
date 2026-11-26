import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Power, X, Clock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';
import { formatRupiah, SERVICE_CATEGORY_LABEL } from '../lib/format';
import type { Service, ServiceCategory, ServiceUnit } from '../types/database';

interface ServiceFormState {
  name: string;
  category: ServiceCategory;
  unit: ServiceUnit;
  price: string;
  estimated_hours: string;
}

const EMPTY_FORM: ServiceFormState = {
  name: '',
  category: 'kiloan',
  unit: 'kg',
  price: '',
  estimated_hours: '24',
};

export function ServicesPage() {
  const { showToast } = useToast();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState<ServiceFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .order('is_active', { ascending: false })
      .order('category')
      .order('name');
    if (error) {
      showToast(error.message, 'error');
    } else {
      setServices((data || []) as Service[]);
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const openAddModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (svc: Service) => {
    setEditing(svc);
    setForm({
      name: svc.name,
      category: svc.category,
      unit: svc.unit,
      price: String(svc.price),
      estimated_hours: String(svc.estimated_hours),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(form.price);
    const hoursNum = Number(form.estimated_hours);
    if (!form.name.trim() || Number.isNaN(priceNum) || priceNum < 0 || hoursNum <= 0) {
      showToast('Pastikan nama, harga, dan estimasi jam valid', 'error');
      return;
    }

    setSaving(true);
    const payload = {
      name: form.name.trim(),
      category: form.category,
      unit: form.unit,
      price: priceNum,
      estimated_hours: hoursNum,
    };

    const { error } = editing
      ? await supabase.from('services').update(payload).eq('id', editing.id)
      : await supabase.from('services').insert({ ...payload, is_active: true });

    setSaving(false);
    if (error) {
      showToast(error.message, 'error');
      return;
    }

    showToast(editing ? 'Layanan berhasil diperbarui' : 'Layanan baru ditambahkan', 'success');
    setModalOpen(false);
    loadServices();
  };

  const toggleActive = async (svc: Service) => {
    const next = !svc.is_active;
    const { error } = await supabase
      .from('services')
      .update({ is_active: next })
      .eq('id', svc.id);
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    setServices((prev) =>
      prev.map((s) => (s.id === svc.id ? { ...s, is_active: next } : s))
    );
    showToast(next ? 'Layanan diaktifkan' : 'Layanan dinonaktifkan', 'info');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Master Layanan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola daftar harga, satuan, dan estimasi pengerjaan layanan laundry.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-sm transition self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Layanan</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-36 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((svc) => (
            <div
              key={svc.id}
              className={`bg-white rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4 transition ${
                svc.is_active ? 'border-slate-200/80' : 'border-slate-200/60 opacity-65'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-sky-50 text-[#0284C7]">
                    {SERVICE_CATEGORY_LABEL[svc.category]}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      svc.is_active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {svc.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{svc.name}</h3>
                <p className="text-xl font-extrabold text-[#0284C7] tabular-nums mt-1.5">
                  {formatRupiah(svc.price)}{' '}
                  <span className="text-xs font-medium text-slate-400">/ {svc.unit}</span>
                </p>
                <p className="inline-flex items-center gap-1 text-xs text-slate-500 mt-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Estimasi {svc.estimated_hours} jam
                </p>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEditModal(svc)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(svc)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold transition ${
                    svc.is_active
                      ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{svc.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Layanan' : 'Tambah Layanan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Nama Layanan
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Cuci Komplit Reguler"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0284C7]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ServiceCategory })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="kiloan">Kiloan</option>
                    <option value="satuan">Satuan</option>
                    <option value="express">Express</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Satuan</label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value as ServiceUnit })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="kg">kg</option>
                    <option value="pcs">pcs</option>
                    <option value="set">set</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    placeholder="7000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#0284C7]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Estimasi (Jam)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={form.estimated_hours}
                    onChange={(e) => setForm({ ...form, estimated_hours: e.target.value })}
                    placeholder="24"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#0284C7]"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
