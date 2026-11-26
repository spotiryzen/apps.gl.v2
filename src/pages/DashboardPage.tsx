import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  ShoppingBag,
  CheckCircle2,
  Clock,
  Plus,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  formatRupiah,
  formatShortDate,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '../lib/format';
import type { Order } from '../types/database';

interface KpiSummary {
  omzetLunasToday: number;
  totalOrdersToday: number;
  readyToPickupCount: number;
  totalPiutang: number;
}

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [kpi, setKpi] = useState<KpiSummary>({
    omzetLunasToday: 0,
    totalOrdersToday: 0,
    readyToPickupCount: 0,
    totalPiutang: 0,
  });
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);

  useEffect(() => {
    const loadDashboard = async () => {
      setLoading(true);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const [{ data: allActive }, { data: recent }] = await Promise.all([
        supabase
          .from('orders')
          .select('id, status, payment_status, total_amount, created_at')
          .neq('status', 'batal'),
        supabase
          .from('orders')
          .select('*, customers(id, name, phone)')
          .order('created_at', { ascending: false })
          .limit(8),
      ]);

      const rows = (allActive || []) as Array<{
        status: string;
        payment_status: string;
        total_amount: number;
        created_at: string;
      }>;

      let omzetLunasToday = 0;
      let totalOrdersToday = 0;
      let readyToPickupCount = 0;
      let totalPiutang = 0;

      for (const o of rows) {
        const created = new Date(o.created_at);
        const isToday = created >= startOfToday;
        const amount = Number(o.total_amount) || 0;

        if (isToday) {
          totalOrdersToday += 1;
          if (o.payment_status === 'lunas') {
            omzetLunasToday += amount;
          }
        }
        if (o.status === 'selesai') {
          readyToPickupCount += 1;
        }
        if (o.payment_status === 'belum_lunas') {
          totalPiutang += amount;
        }
      }

      setKpi({
        omzetLunasToday,
        totalOrdersToday,
        readyToPickupCount,
        totalPiutang,
      });
      setRecentOrders((recent || []) as Order[]);
      setLoading(false);
    };

    loadDashboard();
  }, []);

  const kpiCards = [
    {
      label: 'Omzet Lunas Hari Ini',
      value: formatRupiah(kpi.omzetLunasToday),
      icon: Wallet,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Total Order Masuk',
      value: `${kpi.totalOrdersToday} Nota`,
      icon: ShoppingBag,
      color: 'text-[#0284C7] bg-sky-50',
    },
    {
      label: 'Cucian Siap Diambil',
      value: `${kpi.readyToPickupCount} Nota`,
      icon: CheckCircle2,
      color: 'text-teal-600 bg-teal-50',
    },
    {
      label: 'Total Piutang Belum Lunas',
      value: formatRupiah(kpi.totalPiutang),
      icon: Clock,
      color: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Ringkasan operasional Gleh Laundry hari ini.
          </p>
        </div>
        <Link
          to="/pos"
          className="inline-flex items-center justify-center gap-2 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm px-5 py-2.5 rounded-xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Transaksi Baru</span>
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              {loading ? (
                <div className="h-7 w-28 bg-slate-100 rounded-lg animate-pulse" />
              ) : (
                <p className="text-xl font-extrabold text-slate-900 tabular-nums">{card.value}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Recent Orders */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Order Terbaru</h2>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:text-[#0369A1]"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : recentOrders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">Belum ada transaksi masuk.</p>
            <Link
              to="/pos"
              className="inline-flex items-center gap-1.5 mt-3 text-sm font-semibold text-[#0284C7] hover:underline"
            >
              <Plus className="w-4 h-4" />
              Buat transaksi pertama
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentOrders.map((order) => {
              const statusMeta = ORDER_STATUS_META[order.status];
              const payMeta = PAYMENT_STATUS_META[order.payment_status];
              return (
                <div
                  key={order.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-900">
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
                    <p className="text-sm font-medium text-slate-700 mt-1 truncate">
                      {order.customers?.name || 'Pelanggan'} •{' '}
                      <span className="text-slate-400 text-xs">
                        {formatShortDate(order.created_at)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatRupiah(Number(order.total_amount))}
                    </span>
                    <Link
                      to={`/receipt/${order.invoice_code}`}
                      target="_blank"
                      className="p-1.5 text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 rounded-lg transition"
                      title="Lihat Struk Digital"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
