import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  UserPlus,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  MessageCircle,
  ExternalLink,
  X,
  Clock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  formatPhone62,
  formatQuantity,
  formatRupiah,
  SERVICE_CATEGORY_LABEL,
} from '../lib/format';
import { sendOrderWhatsApp } from '../lib/whatsapp';
import type {
  CartItem,
  Customer,
  Order,
  PaymentMethod,
  PaymentStatus,
  Service,
  ServiceCategory,
} from '../types/database';

type CategoryFilter = 'all' | ServiceCategory;

export function PosPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Selection
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  // Cart & Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState<string>('0');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('lunas');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // New Customer Modal
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Success Receipt Modal
  const [createdOrder, setCreatedOrder] = useState<{
    order: Order;
    items: CartItem[];
    customer: Customer;
  } | null>(null);
  const [sendingWa, setSendingWa] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      const [{ data: svcData }, { data: custData }] = await Promise.all([
        supabase
          .from('services')
          .select('*')
          .eq('is_active', true)
          .order('category')
          .order('name'),
        supabase.from('customers').select('*').order('name'),
      ]);

      setServices((svcData || []) as Service[]);
      setCustomers((custData || []) as Customer[]);
      setLoading(false);
    };
    loadData();
  }, []);

  const filteredServices = useMemo(() => {
    if (categoryFilter === 'all') return services;
    return services.filter((s) => s.category === categoryFilter);
  }, [services, categoryFilter]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 8);
  }, [customers, customerSearch]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.service.price * item.quantity, 0),
    [cart]
  );
  const discountNum = Math.max(0, Number(discount) || 0);
  const totalAmount = Math.max(0, subtotal - discountNum);

  const addToCart = (service: Service) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.service.id === service.id);
      if (existing) {
        return prev.map((i) =>
          i.service.id === service.id
            ? { ...i, quantity: Number((i.quantity + 1).toFixed(2)) }
            : i
        );
      }
      return [...prev, { service, quantity: 1 }];
    });
  };

  const updateCartQty = (serviceId: string, nextQty: number) => {
    if (Number.isNaN(nextQty)) return;
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.service.id !== serviceId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.service.id === serviceId ? { ...i, quantity: Number(nextQty.toFixed(2)) } : i
      )
    );
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) {
      showToast('Nama dan nomor WhatsApp wajib diisi', 'error');
      return;
    }
    setSavingCustomer(true);
    const formattedPhone = formatPhone62(newCustPhone);
    const { data, error } = await supabase
      .from('customers')
      .insert({
        name: newCustName.trim(),
        phone: formattedPhone,
      })
      .select()
      .single();

    setSavingCustomer(false);
    if (error || !data) {
      showToast(
        error?.code === '23505'
          ? 'Nomor WhatsApp sudah terdaftar'
          : error?.message || 'Gagal menambah pelanggan',
        'error'
      );
      return;
    }

    const created = data as Customer;
    setCustomers((prev) => [created, ...prev]);
    setSelectedCustomer(created);
    setCustomerSearch(created.name);
    setNewCustName('');
    setNewCustPhone('');
    setShowNewCustomerModal(false);
    showToast('Pelanggan baru berhasil ditambahkan', 'success');
  };

  const handleCheckout = async () => {
    if (!selectedCustomer) {
      showToast('Pilih pelanggan terlebih dahulu', 'error');
      return;
    }
    if (cart.length === 0) {
      showToast('Keranjang layanan masih kosong', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const maxHours = Math.max(...cart.map((c) => c.service.estimated_hours || 24));
      const estimatedDoneAt = new Date(Date.now() + maxHours * 3600 * 1000).toISOString();

      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          invoice_code: '',
          customer_id: selectedCustomer.id,
          cashier_id: user?.id ?? null,
          status: 'antrean',
          payment_status: paymentStatus,
          payment_method: paymentMethod,
          subtotal,
          discount: discountNum,
          total_amount: totalAmount,
          notes: notes.trim(),
          estimated_done_at: estimatedDoneAt,
        })
        .select()
        .single();

      if (orderError || !orderData) {
        throw new Error(orderError?.message || 'Gagal menyimpan order');
      }

      const itemsPayload = cart.map((item) => ({
        order_id: orderData.id,
        service_id: item.service.id,
        service_name_snapshot: item.service.name,
        unit_snapshot: item.service.unit,
        quantity: item.quantity,
        unit_price: item.service.price,
        subtotal: Math.round(item.service.price * item.quantity),
      }));

      const { error: itemsError } = await supabase.from('order_items').insert(itemsPayload);
      if (itemsError) {
        throw new Error(itemsError.message);
      }

      setCreatedOrder({
        order: orderData as Order,
        items: [...cart],
        customer: selectedCustomer,
      });

      // Reset form
      setCart([]);
      setDiscount('0');
      setNotes('');
      setPaymentStatus('lunas');
      setPaymentMethod('tunai');
      setMobileCartOpen(false);
      showToast(`Transaksi ${orderData.invoice_code} berhasil disimpan!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat transaksi', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendWhatsApp = async () => {
    if (!createdOrder) return;
    setSendingWa(true);
    const result = await sendOrderWhatsApp(createdOrder.order.id, 'receipt');
    setSendingWa(false);

    if (result.sentViaGateway) {
      showToast('Struk berhasil dikirim via WhatsApp Gateway!', 'success');
    } else if (result.waUrl) {
      window.open(result.waUrl, '_blank', 'noopener,noreferrer');
      showToast('Membuka WhatsApp untuk mengirim struk...', 'info');
    } else {
      showToast(result.error || 'Gagal mengirim WhatsApp', 'error');
    }
  };

  const CartPanelContent = (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-5 h-5 text-[#0284C7]" />
          <h2 className="font-bold text-slate-900">Keranjang</h2>
          <span className="text-xs font-bold bg-sky-100 text-[#0284C7] px-2 py-0.5 rounded-full">
            {cart.length}
          </span>
        </div>
        {mobileCartOpen && (
          <button
            type="button"
            onClick={() => setMobileCartOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Items List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {cart.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-sm">
            Pilih layanan di sebelah kiri untuk menambahkan ke keranjang.
          </div>
        ) : (
          cart.map((item) => (
            <div
              key={item.service.id}
              className="rounded-xl border border-slate-200/80 p-3 bg-slate-50/50 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{item.service.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatRupiah(item.service.price)} / {item.service.unit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateCartQty(item.service.id, 0)}
                  className="text-slate-400 hover:text-rose-500 p-1"
                  aria-label="Hapus item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateCartQty(
                        item.service.id,
                        item.quantity - (item.service.unit === 'kg' ? 0.5 : 1)
                      )
                    }
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    step={item.service.unit === 'kg' ? '0.1' : '1'}
                    min="0.1"
                    value={item.quantity}
                    onChange={(e) => updateCartQty(item.service.id, parseFloat(e.target.value))}
                    className="w-16 text-center text-sm font-bold tabular-nums py-1 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateCartQty(
                        item.service.id,
                        item.quantity + (item.service.unit === 'kg' ? 0.5 : 1)
                      )
                    }
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-medium text-slate-500 ml-0.5">
                    {item.service.unit}
                  </span>
                </div>
                <span className="text-sm font-bold text-slate-900 tabular-nums">
                  {formatRupiah(item.service.price * item.quantity)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Checkout Controls */}
      <div className="p-4 border-t border-slate-100 space-y-3 bg-white">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Status Bayar
            </label>
            <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setPaymentStatus('lunas')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                  paymentStatus === 'lunas'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Lunas
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatus('belum_lunas')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                  paymentStatus === 'belum_lunas'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Nanti
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Metode Bayar
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full py-2 px-2.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
            >
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
              <option value="transfer">Transfer</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Diskon (Rp)
            </label>
            <input
              type="number"
              min="0"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold tabular-nums rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Catatan Khusus
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: tanpa pewangi"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-1">
          <div className="flex justify-between text-xs text-slate-500">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatRupiah(subtotal)}</span>
          </div>
          {discountNum > 0 && (
            <div className="flex justify-between text-xs text-emerald-600">
              <span>Diskon</span>
              <span className="tabular-nums">- {formatRupiah(discountNum)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1">
            <span>Total</span>
            <span className="tabular-nums text-[#0284C7]">{formatRupiah(totalAmount)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckout}
          disabled={submitting || cart.length === 0}
          className="w-full py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2"
        >
          {submitting ? (
            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          <span>{submitting ? 'Menyimpan...' : 'Simpan Transaksi'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Kasir POS</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Pilih pelanggan dan layanan untuk membuat nota laundry baru.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Customer + Services */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-5">
          {/* Customer Selector */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Pelanggan
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onFocus={() => setShowCustomerDropdown(true)}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setSelectedCustomer(null);
                    setShowCustomerDropdown(true);
                  }}
                  placeholder="Cari nama atau nomor WA pelanggan..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
                {showCustomerDropdown && (
                  <div className="absolute z-20 left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-lg max-h-56 overflow-y-auto">
                    {filteredCustomers.length === 0 ? (
                      <div className="p-3 text-xs text-slate-500 text-center">
                        Pelanggan tidak ditemukan. Klik tombol + Pelanggan Baru.
                      </div>
                    ) : (
                      filteredCustomers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(c);
                            setCustomerSearch(`${c.name} (${c.phone})`);
                            setShowCustomerDropdown(false);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-sky-50 flex items-center justify-between text-sm border-b border-slate-50 last:border-0"
                        >
                          <span className="font-semibold text-slate-900">{c.name}</span>
                          <span className="font-mono text-xs text-slate-500">{c.phone}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowNewCustomerModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-50 text-[#0284C7] hover:bg-sky-100 font-semibold text-sm shrink-0 transition"
              >
                <UserPlus className="w-4 h-4" />
                <span className="hidden sm:inline">+ Pelanggan Baru</span>
              </button>
            </div>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                { key: 'all', label: 'Semua' },
                { key: 'kiloan', label: 'Kiloan' },
                { key: 'satuan', label: 'Satuan' },
                { key: 'express', label: 'Express' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                  categoryFilter === tab.key
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Services Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredServices.map((service) => {
                const inCart = cart.find((c) => c.service.id === service.id);
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => addToCart(service)}
                    className={`text-left bg-white rounded-2xl border p-4 shadow-sm hover:border-[#0284C7] hover:shadow transition relative ${
                      inCart ? 'border-[#0284C7] ring-2 ring-sky-500/15' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-50 text-[#0284C7]">
                        {SERVICE_CATEGORY_LABEL[service.category]}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="w-3 h-3" />
                        {service.estimated_hours}j
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm leading-snug">
                      {service.name}
                    </h3>
                    <p className="mt-2 text-base font-extrabold text-[#0284C7] tabular-nums">
                      {formatRupiah(service.price)}{' '}
                      <span className="text-xs font-medium text-slate-400">/ {service.unit}</span>
                    </p>
                    {inCart && (
                      <span className="absolute top-3 right-3 bg-[#10B981] text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                        {formatQuantity(inCart.quantity, service.unit)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Desktop Cart */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm sticky top-6 overflow-hidden max-h-[calc(100vh-3rem)]">
          {CartPanelContent}
        </div>
      </div>

      {/* Mobile Floating Cart Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-16 inset-x-4 z-20">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="w-full bg-[#0284C7] text-white rounded-2xl px-4 py-3.5 shadow-lg flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="w-5 h-5" />
              <span className="text-sm font-bold">{cart.length} Layanan</span>
            </div>
            <span className="text-base font-extrabold tabular-nums">
              {formatRupiah(totalAmount)}
            </span>
          </button>
        </div>
      )}

      {/* Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs flex items-end">
          <div className="bg-white w-full rounded-t-3xl max-h-[85vh] flex flex-col overflow-hidden">
            {CartPanelContent}
          </div>
        </div>
      )}

      {/* Modal: New Customer */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Tambah Pelanggan Baru</h3>
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Nama Pelanggan
                </label>
                <input
                  type="text"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0284C7]"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Nomor WhatsApp
                </label>
                <input
                  type="tel"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="081234567890"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#0284C7]"
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Otomatis diformat ke awalan 62 saat disimpan.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustomerModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white disabled:opacity-50"
                >
                  {savingCustomer ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Success & Receipt Preview */}
      {createdOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="text-center mb-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Transaksi Berhasil!</h3>
              <p className="font-mono text-sm font-bold text-[#0284C7] mt-0.5">
                {createdOrder.order.invoice_code}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-sm space-y-2 mb-5">
              <div className="flex justify-between">
                <span className="text-slate-500">Pelanggan</span>
                <span className="font-semibold text-slate-900">{createdOrder.customer.name}</span>
              </div>
              <div className="border-t border-dashed border-slate-200 my-2 pt-2 space-y-1">
                {createdOrder.items.map((it) => (
                  <div key={it.service.id} className="flex justify-between text-xs">
                    <span className="text-slate-600">
                      {it.service.name} ({formatQuantity(it.quantity, it.service.unit)})
                    </span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {formatRupiah(it.service.price * it.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-slate-900">
                <span>Total Bayar</span>
                <span className="tabular-nums text-[#0284C7]">
                  {formatRupiah(Number(createdOrder.order.total_amount))}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleSendWhatsApp}
                disabled={sendingWa}
                className="w-full py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{sendingWa ? 'Mengirim...' : 'Kirim Struk ke WhatsApp'}</span>
              </button>

              <Link
                to={`/receipt/${createdOrder.order.invoice_code}`}
                target="_blank"
                className="w-full py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center justify-center gap-2 transition"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Lihat Halaman Struk</span>
              </Link>

              <button
                type="button"
                onClick={() => setCreatedOrder(null)}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Tutup & Buat Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
