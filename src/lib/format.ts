import type { OrderStatus, PaymentMethod, PaymentStatus, ServiceCategory } from '../types/database';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatQuantity(qty: number, unit: string): string {
  const formatted = Number.isInteger(qty) ? qty.toString() : qty.toFixed(2).replace(/\.?0+$/, '');
  return `${formatted} ${unit}`;
}

export function formatPhone62(phone: string): string {
  const cleaned = phone.replace(/[^0-9]/g, '');
  if (cleaned.startsWith('0')) return '62' + cleaned.slice(1);
  if (cleaned.startsWith('8')) return '62' + cleaned;
  return cleaned;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; next?: OrderStatus; nextLabel?: string }
> = {
  antrean: {
    label: 'Antrean',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    next: 'proses',
    nextLabel: 'Mulai Proses',
  },
  proses: {
    label: 'Proses',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    next: 'selesai',
    nextLabel: 'Tandai Selesai',
  },
  selesai: {
    label: 'Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    next: 'diambil',
    nextLabel: 'Sudah Diambil',
  },
  diambil: {
    label: 'Diambil',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  batal: {
    label: 'Batal',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; badgeClass: string }> = {
  lunas: {
    label: 'LUNAS',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  belum_lunas: {
    label: 'BELUM LUNAS',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
};

export const SERVICE_CATEGORY_LABEL: Record<ServiceCategory, string> = {
  kiloan: 'Kiloan',
  satuan: 'Satuan',
  express: 'Express',
};
