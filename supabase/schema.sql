-- ============================================================================
-- GLEH LAUNDRY POS — SUPABASE DATABASE SCHEMA
-- Tagline: "Bersih, Harum, dan Cepat!"
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PROFILES (Terhubung dengan auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Kasir Gleh',
  role TEXT NOT NULL DEFAULT 'kasir' CHECK (role IN ('admin', 'kasir')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger otomatis saat user baru dibuat di auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    CASE
      WHEN NEW.raw_user_meta_data->>'role' IN ('admin', 'kasir')
      THEN NEW.raw_user_meta_data->>'role'
      ELSE 'kasir'
    END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Helper function untuk cek role admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- ============================================================================
-- 2. CUSTOMERS (Auto-format nomor HP ke awalan 62)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  address TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.normalize_phone_62()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  cleaned TEXT;
BEGIN
  cleaned := regexp_replace(COALESCE(NEW.phone, ''), '[^0-9]', '', 'g');
  IF cleaned LIKE '0%' THEN
    cleaned := '62' || substring(cleaned FROM 2);
  ELSIF cleaned LIKE '8%' THEN
    cleaned := '62' || cleaned;
  END IF;
  NEW.phone := cleaned;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_customer_phone ON public.customers;
CREATE TRIGGER trg_normalize_customer_phone
  BEFORE INSERT OR UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_phone_62();

-- ============================================================================
-- 3. SERVICES (Master Layanan Laundry)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('kiloan', 'satuan', 'express')),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'pcs', 'set')),
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  estimated_hours INTEGER NOT NULL DEFAULT 24 CHECK (estimated_hours > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. ORDERS (Transaksi Laundry)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_code TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  cashier_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'antrean' CHECK (status IN ('antrean', 'proses', 'selesai', 'diambil', 'batal')),
  payment_status TEXT NOT NULL DEFAULT 'belum_lunas' CHECK (payment_status IN ('belum_lunas', 'lunas')),
  payment_method TEXT NOT NULL DEFAULT 'tunai' CHECK (payment_method IN ('tunai', 'qris', 'transfer')),
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  notes TEXT DEFAULT '',
  estimated_done_at TIMESTAMPTZ,
  wa_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_invoice_code ON public.orders(invoice_code);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);

-- Auto-generate invoice_code GLH-YYMMDD-XXX jika kosong
CREATE OR REPLACE FUNCTION public.generate_invoice_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  date_part TEXT;
  seq_num INTEGER;
BEGIN
  IF NEW.invoice_code IS NULL OR btrim(NEW.invoice_code) = '' THEN
    date_part := to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYMMDD');
    SELECT COUNT(*) + 1 INTO seq_num
    FROM public.orders
    WHERE invoice_code LIKE 'GLH-' || date_part || '-%';
    NEW.invoice_code := 'GLH-' || date_part || '-' || lpad(seq_num::TEXT, 3, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_generate_invoice_code ON public.orders;
CREATE TRIGGER trg_generate_invoice_code
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_invoice_code();

-- ============================================================================
-- 5. ORDER_ITEMS (Rincian Layanan per Transaksi)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name_snapshot TEXT NOT NULL,
  unit_snapshot TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);

-- ============================================================================
-- 6. STORE_SETTINGS (Singleton id = 1)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'Gleh Laundry',
  tagline TEXT NOT NULL DEFAULT 'Bersih, Harum, dan Cepat!',
  address TEXT NOT NULL DEFAULT 'Jl. Melati Bersih No. 12, Jakarta',
  phone TEXT NOT NULL DEFAULT '6281234567890',
  wa_receipt_template TEXT NOT NULL DEFAULT E'Halo Kak {customer_name} 👋\nTerima kasih sudah mencuci di *Gleh Laundry*!\n\n🧾 No. Nota: *{invoice_code}*\n💰 Total: *{total_amount}*\n📌 Status Bayar: *{payment_status}*\n\nPantau progres & struk digital Anda di sini:\n{receipt_url}\n\n_Bersih, Harum, dan Cepat!_ ✨',
  wa_ready_template TEXT NOT NULL DEFAULT E'Halo Kak {customer_name} 👋\nKabar gembira! Cucian Anda dengan nota *{invoice_code}* sudah *SELESAI* dan siap diambil 🧺✨\n\n💰 Total: *{total_amount}*\n📌 Status Bayar: *{payment_status}*\n\nDetail struk:\n{receipt_url}\n\nKami tunggu kedatangannya di *Gleh Laundry*!'
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;
CREATE POLICY "Authenticated users can read profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

-- Customers
DROP POLICY IF EXISTS "Authenticated staff can manage customers" ON public.customers;
CREATE POLICY "Authenticated staff can manage customers"
  ON public.customers FOR ALL
  TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);

-- Services
DROP POLICY IF EXISTS "Authenticated staff can read services" ON public.services;
CREATE POLICY "Authenticated staff can read services"
  ON public.services FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Authenticated staff can insert/update services" ON public.services;
CREATE POLICY "Authenticated staff can insert/update services"
  ON public.services FOR ALL
  TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);

-- Orders
DROP POLICY IF EXISTS "Authenticated staff can read orders" ON public.orders;
CREATE POLICY "Authenticated staff can read orders"
  ON public.orders FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Authenticated staff can insert orders" ON public.orders;
CREATE POLICY "Authenticated staff can insert orders"
  ON public.orders FOR INSERT
  TO authenticated
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Authenticated staff can update orders" ON public.orders;
CREATE POLICY "Authenticated staff can update orders"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (TRUE)
  WITH CHECK (
    status <> 'batal' OR public.is_admin()
  );

-- Order Items
DROP POLICY IF EXISTS "Authenticated staff can manage order_items" ON public.order_items;
CREATE POLICY "Authenticated staff can manage order_items"
  ON public.order_items FOR ALL
  TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);

-- Store Settings
DROP POLICY IF EXISTS "Authenticated staff can read store_settings" ON public.store_settings;
CREATE POLICY "Authenticated staff can read store_settings"
  ON public.store_settings FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Authenticated staff can update store_settings" ON public.store_settings;
CREATE POLICY "Authenticated staff can update store_settings"
  ON public.store_settings FOR UPDATE
  TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);

-- ============================================================================
-- SEED DATA AWAL
-- ============================================================================
INSERT INTO public.store_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.services (name, category, unit, price, estimated_hours, is_active)
SELECT * FROM (
  VALUES
    ('Cuci Komplit Reguler', 'kiloan', 'kg', 7000, 48, TRUE),
    ('Cuci Komplit Express', 'express', 'kg', 12000, 12, TRUE),
    ('Cuci Lipat', 'kiloan', 'kg', 5000, 24, TRUE),
    ('Setrika Saja', 'kiloan', 'kg', 5000, 24, TRUE),
    ('Bed Cover Besar', 'satuan', 'pcs', 25000, 72, TRUE)
) AS v(name, category, unit, price, estimated_hours, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.services LIMIT 1);
