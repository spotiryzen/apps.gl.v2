import React, { useEffect, useState } from 'react';
import { Save, Store, MessageSquareText } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';
import type { StoreSettings } from '../types/database';

const TEMPLATE_VARS = [
  '{customer_name}',
  '{invoice_code}',
  '{total_amount}',
  '{payment_status}',
  '{receipt_url}',
];

export function SettingsPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Omit<StoreSettings, 'id'>>({
    store_name: 'Gleh Laundry',
    tagline: 'Bersih, Harum, dan Cepat!',
    address: '',
    phone: '',
    wa_receipt_template: '',
    wa_ready_template: '',
  });

  useEffect(() => {
    const loadSettings = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('store_settings')
        .select('*')
        .eq('id', 1)
        .single();

      if (!error && data) {
        const s = data as StoreSettings;
        setForm({
          store_name: s.store_name,
          tagline: s.tagline,
          address: s.address,
          phone: s.phone,
          wa_receipt_template: s.wa_receipt_template,
          wa_ready_template: s.wa_ready_template,
        });
      }
      setLoading(false);
    };
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase
      .from('store_settings')
      .upsert({ id: 1, ...form }, { onConflict: 'id' });
    setSaving(false);

    if (error) {
      showToast(error.message, 'error');
      return;
    }
    showToast('Pengaturan toko & template WA berhasil disimpan', 'success');
  };

  if (loading) {
    return (
      <div className="space-y-4 max-w-3xl">
        <div className="h-8 w-56 bg-slate-200 rounded-lg animate-pulse" />
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Pengaturan Toko & Template WA
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Sesuaikan profil toko pada struk digital dan format pesan WhatsApp otomatis.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Store Identity */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-base pb-2 border-b border-slate-100">
            <Store className="w-5 h-5 text-[#0284C7]" />
            <h2>Informasi Toko</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nama Toko</label>
              <input
                type="text"
                value={form.store_name}
                onChange={(e) => setForm({ ...form, store_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0284C7]"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Tagline</label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Nomor Telepon / WA Toko
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="6281234567890"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#0284C7]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Alamat Toko</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>
        </div>

        {/* WhatsApp Templates */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-base pb-2 border-b border-slate-100">
            <MessageSquareText className="w-5 h-5 text-[#10B981]" />
            <h2>Template Pesan WhatsApp</h2>
          </div>

          <div className="rounded-xl bg-sky-50/70 border border-sky-100 p-3.5">
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Variabel yang tersedia (otomatis diganti saat kirim):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_VARS.map((v) => (
                <code
                  key={v}
                  className="text-xs font-mono bg-white border border-sky-200 text-[#0284C7] px-2 py-0.5 rounded-md"
                >
                  {v}
                </code>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Template Struk Transaksi Baru
            </label>
            <textarea
              rows={6}
              value={form.wa_receipt_template}
              onChange={(e) => setForm({ ...form, wa_receipt_template: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Template Cucian Selesai & Siap Diambil
            </label>
            <textarea
              rows={6}
              value={form.wa_ready_template}
              onChange={(e) => setForm({ ...form, wa_ready_template: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white font-semibold text-sm px-6 py-3 rounded-xl shadow-sm transition"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
