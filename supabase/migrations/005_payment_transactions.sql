-- ============================================================
-- CONEXION APP - Payment Transactions Table (5/5)
-- Stores simulated & real MercadoPago (and future gateway) payments
-- ============================================================

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  provider TEXT NOT NULL DEFAULT 'mercadopago',
  payment_method TEXT NOT NULL DEFAULT 'mercadopago',
  plan_id TEXT NOT NULL CHECK (plan_id IN ('monthly','semiannual','annual')),
  currency_code TEXT NOT NULL DEFAULT 'ARS',
  amount_local NUMERIC(14, 2) NOT NULL,
  amount_usd NUMERIC(10, 2) NOT NULL,
  external_reference TEXT NOT NULL,
  preference_id TEXT,
  provider_payment_id TEXT,
  sub_method TEXT, -- e.g. 'account_money', 'credit_card', 'ticket'
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  status_detail TEXT,
  raw_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_user ON public.payment_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_ext_ref ON public.payment_transactions(external_reference);

DROP TRIGGER IF EXISTS payment_transactions_updated_at ON public.payment_transactions;
CREATE TRIGGER payment_transactions_updated_at
  BEFORE UPDATE ON public.payment_transactions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- RLS Policies
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_tx_select_own" ON public.payment_transactions;
CREATE POLICY "payment_tx_select_own"
  ON public.payment_transactions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "payment_tx_insert_own" ON public.payment_transactions;
CREATE POLICY "payment_tx_insert_own"
  ON public.payment_transactions FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "payment_tx_update_own_simulated" ON public.payment_transactions;
CREATE POLICY "payment_tx_update_own_simulated"
  ON public.payment_transactions FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND is_simulated = TRUE)
  WITH CHECK (user_id = auth.uid() AND is_simulated = TRUE);
