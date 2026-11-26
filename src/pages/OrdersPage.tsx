import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Ban,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  formatQuantity,
  formatRupiah,
  formatShortDate,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
} from '../lib/format';
import { sendOrderWhatsApp } from '../lib/whatsapp';
import type { Order, OrderStatus } from '../types/database';

type TabFilter = 'all' | 'antrean' | 'proses' | 'selesai' | 'diambil';

export function OrdersPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabFilter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('orders')
      .select('*, customers(id, name, phone), order_items(*)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      showToast(error.message, 'error');
    } else {
      setOrders((data || []) as Order[]);
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (tab !== 'all' && o.status !== tab) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        o.invoice_code.toLowerCase().includes(q) ||
        (o.customers?.name || '').toLowerCase().includes(q)
      );
    });
  }, [orders, tab, search]);

  const updateOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    const { error } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', orderId);
    setBusyId(null);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );
    showToast(`Status diperbarui menjadi ${ORDER_STATUS_META[nextStatus].label}`, 'success');
  };

  const markAsPaid = async (orderId: string) => {
    setBusyId(orderId);
    const { error } = await supabase
      .from('orders')
      .update({ payment_status: 'lunas' })
      .eq('id', orderId);
    setBusyId(null);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, payment_status: 'lunas' } : o))
    );
    showToast('Pembayaran ditandai LUNAS', 'success');
  };

  const handleSendReadyWa = async (orderId: string) => {
    setBusyId(orderId);
    const res = await sendOrderWhatsApp(orderId, 'ready');
    setBusyId(null);

    if (res.sentViaGateway) {
      showToast('Notifikasi WA cucian selesai terkirim!', 'success');
    } else if (res.waUrl) {
      window.open(res.waUrl, '_blank', 'noopener,noreferrer');
      showToast('Membuka WhatsApp untuk mengirim kabar selesai...', 'info');
    } else {
      showToast(res.error || 'Gagal mengirim WhatsApp', 'error');
    }
  };

  const handleCancelOrder = async (order: Order) => {
    if (!window.confirm(`Batalkan transaksi ${order.invoice_code}?`)) return;
    await updateOrderStatus(order.id, 'batal');
  };

  const tabs: Array<{ key: TabFilter; label: string }> = [
    { key: 'all', label: 'Semua' },
    { key: 'antrean', label: 'Antrean' },
    { key: 'proses', label: 'Proses' },
    { key: 'selesai', label: 'Selesai' },
    { key: 'diambil', label: 'Diambil' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Kelola Cucian</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau progres, lunasi pembayaran, dan kabari pelanggan via WhatsApp.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                tab === t.key
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. nota atau pelanggan..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0284C7]"
          />
        </div>
      </div>

      {/* Order Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          Tidak ada order yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.status];
            const payMeta = PAYMENT_STATUS_META[order.payment_status];
            const isBusy = busyId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {order.invoice_code}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${payMeta.badgeClass}`}
                        >
                          {payMeta.label}
                        </span>
                      </div>
                      <p className="text-base font-bold text-slate-900 mt-1.5">
                        {order.customers?.name || 'Pelanggan'}
                      </p>
                      <p className="text-xs text-slate-400">
                        Masuk: {formatShortDate(order.created_at)} •{' '}
                        {PAYMENT_METHOD_LABEL[order.payment_method]}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-[#0284C7] tabular-nums">
                        {formatRupiah(Number(order.total_amount))}
                      </p>
                      <Link
                        to={`/receipt/${order.invoice_code}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-[#0284C7] mt-1"
                      >
                        <span>Struk</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>

                  {/* Items summary */}
                  {order.order_items && order.order_items.length > 0 && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2 space-y-1 text-xs text-slate-600">
                      {order.order_items.map((item) => (
                        <div key={item.id} className="flex justify-between">
                          <span>
                            {item.service_name_snapshot} (
                            {formatQuantity(Number(item.quantity), item.unit_snapshot)})
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatRupiah(Number(item.subtotal))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {order.notes && (
                    <p className="text-xs text-amber-700 bg-amber-50/80 border border-amber-100 rounded-lg px-2.5 py-1.5">
                      Catatan: {order.notes}
                    </p>
                  )}
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  {statusMeta.next && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateOrderStatus(order.id, statusMeta.next!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-semibold transition"
                    >
                      <span>{statusMeta.nextLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {order.payment_status === 'belum_lunas' && order.status !== 'batal' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => markAsPaid(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Lunasi</span>
                    </button>
                  )}

                  {order.status === 'selesai' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSendReadyWa(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Kirim WA Selesai</span>
                    </button>
                  )}

                  {profile?.role === 'admin' &&
                    order.status !== 'batal' &&
                    order.status !== 'diambil' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancelOrder(order)}
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Batal</span>
                      </button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
