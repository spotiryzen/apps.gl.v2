import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!code) {
    return res.status(400).json({ error: 'Parameter code wajib diisi' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({ error: 'Konfigurasi server Supabase belum lengkap' });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  try {
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select(
        `
        id,
        invoice_code,
        status,
        payment_status,
        payment_method,
        subtotal,
        discount,
        total_amount,
        notes,
        estimated_done_at,
        created_at,
        customers ( name ),
        order_items (
          id,
          service_name_snapshot,
          unit_snapshot,
          quantity,
          unit_price,
          subtotal
        )
      `
      )
      .eq('invoice_code', code)
      .single();

    if (orderError || !order) {
      return res.status(404).json({ error: 'Struk tidak ditemukan' });
    }

    const { data: store } = await supabase
      .from('store_settings')
      .select('store_name, tagline, address, phone')
      .eq('id', 1)
      .single();

    const customerData = Array.isArray(order.customers)
      ? order.customers[0]
      : order.customers;
    const fullName = (customerData as { name?: string } | null)?.name || 'Pelanggan';
    const customerFirstName = fullName.trim().split(/\s+/)[0] || 'Pelanggan';

    return res.status(200).json({
      order: {
        id: order.id,
        invoice_code: order.invoice_code,
        status: order.status,
        payment_status: order.payment_status,
        payment_method: order.payment_method,
        subtotal: Number(order.subtotal),
        discount: Number(order.discount),
        total_amount: Number(order.total_amount),
        notes: order.notes || '',
        estimated_done_at: order.estimated_done_at,
        created_at: order.created_at,
        customer_first_name: customerFirstName,
        items: (order.order_items || []).map((item) => ({
          id: item.id,
          service_name_snapshot: item.service_name_snapshot,
          unit_snapshot: item.unit_snapshot,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          subtotal: Number(item.subtotal),
        })),
      },
      store: store || {
        store_name: 'Gleh Laundry',
        tagline: 'Bersih, Harum, dan Cepat!',
        address: '',
        phone: '',
      },
    });
  } catch (err) {
    console.error('Receipt API error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan saat mengambil data struk' });
  }
}
