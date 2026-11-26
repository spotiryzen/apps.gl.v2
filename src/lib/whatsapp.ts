export interface SendWhatsAppResult {
  success: boolean;
  sentViaGateway: boolean;
  waUrl?: string;
  message?: string;
  error?: string;
}

export async function sendOrderWhatsApp(
  orderId: string,
  type: 'receipt' | 'ready'
): Promise<SendWhatsAppResult> {
  const res = await fetch('/api/send-whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId, type }),
  });

  const data = (await res.json().catch(() => ({}))) as SendWhatsAppResult;

  if (!res.ok) {
    return {
      success: false,
      sentViaGateway: false,
      waUrl: data.waUrl,
      message: data.message,
      error: data.error || 'Gagal mengirim pesan WhatsApp',
    };
  }

  return data;
}
