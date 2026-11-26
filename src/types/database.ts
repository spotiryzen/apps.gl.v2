export type UserRole = 'admin' | 'kasir';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  created_at: string;
}

export type ServiceCategory = 'kiloan' | 'satuan' | 'express';
export type ServiceUnit = 'kg' | 'pcs' | 'set';

export interface Service {
  id: string;
  name: string;
  category: ServiceCategory;
  unit: ServiceUnit;
  price: number;
  estimated_hours: number;
  is_active: boolean;
  created_at?: string;
}

export type OrderStatus = 'antrean' | 'proses' | 'selesai' | 'diambil' | 'batal';
export type PaymentStatus = 'belum_lunas' | 'lunas';
export type PaymentMethod = 'tunai' | 'qris' | 'transfer';

export interface OrderItem {
  id: string;
  order_id: string;
  service_id: string | null;
  service_name_snapshot: string;
  unit_snapshot: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface Order {
  id: string;
  invoice_code: string;
  customer_id: string;
  cashier_id: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  discount: number;
  total_amount: number;
  notes: string;
  estimated_done_at: string | null;
  wa_sent_at: string | null;
  created_at: string;
  customers?: Pick<Customer, 'id' | 'name' | 'phone'> | null;
  order_items?: OrderItem[];
}

export interface StoreSettings {
  id: number;
  store_name: string;
  tagline: string;
  address: string;
  phone: string;
  wa_receipt_template: string;
  wa_ready_template: string;
}

export interface CartItem {
  service: Service;
  quantity: number;
}

export interface PublicReceiptResponse {
  order: {
    id: string;
    invoice_code: string;
    status: OrderStatus;
    payment_status: PaymentStatus;
    payment_method: PaymentMethod;
    subtotal: number;
    discount: number;
    total_amount: number;
    notes: string;
    estimated_done_at: string | null;
    created_at: string;
    customer_first_name: string;
    items: Array<{
      id: string;
      service_name_snapshot: string;
      unit_snapshot: string;
      quantity: number;
      unit_price: number;
      subtotal: number;
    }>;
  };
  store: {
    store_name: string;
    tagline: string;
    address: string;
    phone: string;
  };
}
