import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

function formatPhone62(phone: string): string {
  const cleaned = phone.replace(/[^0-9]/g, '');
  if (cleaned.startsWith('0')) return '62' + cleaned.slice(1);
  if (cleaned.startsWith('8')) return '62' + cleaned;
  return cleaned;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { orderId, type } = (req.body || {}) as {
    orderId?: string;
    type?: 'receipt' | 'ready';
  };

  if (!orderId || (type !== 'receipt' && type !== 'ready')) {
    return res.status(400).json({ error: 'orderId dan type (receipt | ready) wajib diisi' });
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
        total_amount,
        payment_status,
        customers ( name, phone )
      `
      )
      .eq('id', orderId)
      .single();

    if (orderError || !order) {
      return res.status(404).json({ error: 'Order tidak ditemukan' });
    }

    const { data: settings } = await supabase
      .from('store_settings')
      .select('wa_receipt_template, wa_ready_template')
      .eq('id', 1)
      .single();

    const customerData = Array.isArray(order.customers)
      ? order.customers[0]
      : order.customers;
    const customer = customerData as { name: string; phone: string } | null;

    if (!customer?.phone) {
      return res.status(400).json({ error: 'Nomor WhatsApp pelanggan tidak tersedia' });
    }

    const phone = formatPhone62(customer.phone);
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    const origin = (req.headers.origin as string) || (host ? `${proto}://${host}` : '');
    const receiptUrl = `${origin}/receipt/${order.invoice_code}`;

    const defaultReceiptTemplate =
      'Halo Kak {customer_name} 👋\nTerima kasih sudah mencuci di *Gleh Laundry*!\n\n🧾 No. Nota: *{invoice_code}*\n💰 Total: *{total_amount}*\n📌 Status Bayar: *{payment_status}*\n\nPantau progres & struk digital Anda di sini:\n{receipt_url}\n\n_Bersih, Harum, dan Cepat!_ ✨';
    const defaultReadyTemplate =
      'Halo Kak {customer_name} 👋\nKabar gembira! Cucian Anda dengan nota *{invoice_code}* sudah *SELESAI* dan siap diambil 🧺✨\n\n💰 Total: *{total_amount}*\n📌 Status Bayar: *{payment_status}*\n\nDetail struk:\n{receipt_url}\n\nKami tunggu kedatangannya di *Gleh Laundry*!';

    const template =
      type === 'receipt'
        ? settings?.wa_receipt_template || defaultReceiptTemplate
        : settings?.wa_ready_template || defaultReadyTemplate;

    const paymentLabel = order.payment_status === 'lunas' ? 'LUNAS' : 'BELUM LUNAS';

    const message = template
      .replace(/\{customer_name\}/g, customer.name)
      .replace(/\{invoice_code\}/g, order.invoice_code)
      .replace(/\{total_amount\}/g, formatRupiah(Number(order.total_amount)))
      .replace(/\{payment_status\}/g, paymentLabel)
      .replace(/\{receipt_url\}/g, receiptUrl);

    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    const gatewayToken = process.env.WA_GATEWAY_TOKEN;

    let sentViaGateway = false;
    if (gatewayToken) {
      const fonnteRes = await fetch('https://api.fonnte.com/send', {
        method: 'POST',
        headers: {
          Authorization: gatewayToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target: phone,
          message,
        }),
      });

      if (!fonnteRes.ok) {
        const errText = await fonnteRes.text();
        console.error('Fonnte gateway error:', errText);
        return res.status(502).json({
          error: 'Gagal mengirim via WA Gateway, gunakan link manual',
          waUrl,
          message,
        });
      }
      sentViaGateway = true;
    }

    await supabase
      .from('orders')
      .update({ wa_sent_at: new Date().toISOString() })
      .eq('id', order.id);

    return res.status(200).json({
      success: true,
      sentViaGateway,
      waUrl,
      message,
    });
  } catch (err) {
    console.error('Send WhatsApp API error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan saat memproses pesan WhatsApp' });
  }
}
