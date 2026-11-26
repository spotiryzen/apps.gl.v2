import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Printer, CheckCircle2, Clock, Sparkles, PackageCheck, AlertCircle } from 'lucide-react';
import {
  formatDateTime,
  formatQuantity,
  formatRupiah,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
} from '../lib/format';
import type { OrderStatus, PublicReceiptResponse } from '../types/database';

const PROGRESS_STEPS: Array<{
  key: OrderStatus;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'antrean', label: 'Antrean', icon: Clock },
  { key: 'proses', label: 'Proses', icon: Sparkles },
  { key: 'selesai', label: 'Selesai', icon: CheckCircle2 },
  { key: 'diambil', label: 'Diambil', icon: PackageCheck },
];

export function PublicReceiptPage() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<PublicReceiptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code) {
      setError('Kode struk tidak valid');
      setLoading(false);
      return;
    }

    const fetchReceipt = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/receipt?code=${encodeURIComponent(code)}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Struk tidak ditemukan');
        } else {
          setData(json as PublicReceiptResponse);
        }
      } catch {
        setError('Gagal memuat struk digital. Periksa koneksi Anda.');
      } finally {
        setLoading(false);
      }
    };

    fetchReceipt();
  }, [code]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-8 space-y-4 animate-pulse">
          <div className="h-10 w-40 bg-slate-100 rounded-xl mx-auto" />
          <div className="h-6 w-32 bg-slate-100 rounded-lg mx-auto" />
          <div className="h-24 bg-slate-100 rounded-2xl" />
          <div className="h-32 bg-slate-100 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-slate-900">Struk Tidak Ditemukan</h1>
          <p className="text-sm text-slate-500 mt-1">{error || 'Pastikan link nota sudah benar.'}</p>
        </div>
      </div>
    );
  }

  const { order, store } = data;
  const payMeta = PAYMENT_STATUS_META[order.payment_status];
  const currentStepIndex = PROGRESS_STEPS.findIndex((s) => s.key === order.status);

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4">
      <div className="max-w-md mx-auto">
        <div className="print-only-card bg-white rounded-3xl border border-slate-200/90 shadow-lg overflow-hidden">
          {/* Top Brand Header */}
          <div className="bg-gradient-to-br from-[#0284C7] to-[#0369A1] text-white px-6 py-6 text-center">
            <img
              src="/logo.svg"
              alt={store.store_name}
              className="h-10 mx-auto mb-2 brightness-0 invert"
            />
            <h1 className="text-lg font-extrabold tracking-tight">{store.store_name}</h1>
            <p className="text-xs text-sky-100 font-medium">{store.tagline}</p>
            {store.address && <p className="text-[11px] text-sky-100/90 mt-1.5">{store.address}</p>}
            {store.phone && (
              <p className="text-[11px] font-mono text-sky-100/90 mt-0.5">WA: {store.phone}</p>
            )}
          </div>

          <div className="p-6 space-y-5">
            {/* Invoice & Payment Badge */}
            <div className="flex items-center justify-between border-b border-dashed border-slate-200 pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Nomor Nota
                </p>
                <p className="font-mono text-base font-extrabold text-slate-900">
                  {order.invoice_code}
                </p>
              </div>
              <span
                className={`text-xs font-extrabold px-3 py-1 rounded-full border ${payMeta.badgeClass}`}
              >
                {payMeta.label}
              </span>
            </div>

            {/* Real-time Status Progress Bar */}
            {order.status === 'batal' ? (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-center text-sm font-bold text-rose-700">
                Transaksi Dibatalkan
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Status Cucian Real-Time
                </p>
                <div className="grid grid-cols-4 gap-1 relative">
                  {PROGRESS_STEPS.map((step, idx) => {
                    const Icon = step.icon;
                    const reached = idx <= currentStepIndex;
                    return (
                      <div key={step.key} className="flex flex-col items-center text-center">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center transition ${
                            reached
                              ? 'bg-[#10B981] text-white shadow-sm'
                              : 'bg-slate-200 text-slate-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span
                          className={`text-[11px] font-semibold mt-1.5 ${
                            reached ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Metadata */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-400 block">Pelanggan</span>
                <span className="font-bold text-slate-800">{order.customer_first_name}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block">Metode Bayar</span>
                <span className="font-bold text-slate-800">
                  {PAYMENT_METHOD_LABEL[order.payment_method]}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Tanggal Masuk</span>
                <span className="font-medium text-slate-700">
                  {formatDateTime(order.created_at)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block">Estimasi Selesai</span>
                <span className="font-medium text-slate-700">
                  {formatDateTime(order.estimated_done_at)}
                </span>
              </div>
            </div>

            {/* Items Table */}
            <div className="border-t border-b border-dashed border-slate-200 py-4 space-y-2.5">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{item.service_name_snapshot}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatQuantity(item.quantity, item.unit_snapshot)} ×{' '}
                      {formatRupiah(item.unit_price)}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatRupiah(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Diskon</span>
                  <span className="tabular-nums">- {formatRupiah(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-extrabold text-slate-900 pt-2 border-t border-slate-100">
                <span>Total</span>
                <span className="tabular-nums text-[#0284C7]">
                  {formatRupiah(order.total_amount)}
                </span>
              </div>
            </div>

            {order.notes && (
              <div className="rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5 text-xs text-amber-800">
                <span className="font-semibold">Catatan:</span> {order.notes}
              </div>
            )}

            <p className="text-center text-xs text-slate-400 pt-2">
              Terima kasih telah mempercayakan cucian Anda kepada {store.store_name}.
            </p>
          </div>
        </div>

        {/* Print Button */}
        <div className="no-print mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm px-6 py-3 rounded-xl shadow-sm transition"
          >
            <Printer className="w-4 h-4" />
            <span>Download / Print Struk</span>
          </button>
        </div>
      </div>
    </div>
  );
}
