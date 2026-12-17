/**
 * Vercel Serverless Function: /api/mercadopago/webhook
 * Receives MercadoPago payment notifications, verifies status with MP API,
 * and activates the user's subscription in Supabase using SUPABASE_SERVICE_ROLE_KEY.
 */

const PLAN_MONTHS: Record<string, number> = {
  monthly: 1,
  semiannual: 6,
  annual: 12,
};

const PLAN_NAMES: Record<string, string> = {
  monthly: 'Mensual',
  semiannual: 'Semestral',
  annual: 'Anual',
};

interface ReqLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: {
    type?: string;
    topic?: string;
    data?: { id?: string | number };
    id?: string | number;
  };
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (data: unknown) => void;
}

export default async function handler(req: ReqLike, res: ResLike) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const mpToken = process.env.MP_ACCESS_TOKEN;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!mpToken || !supabaseUrl || !serviceKey) {
    // Acknowledge cleanly in simulated environments
    return res.status(200).json({ ok: true, mode: 'simulated_noop' });
  }

  try {
    const topic = req.body?.type || req.body?.topic || (req.query?.topic as string);
    const paymentId =
      req.body?.data?.id ||
      req.body?.id ||
      (req.query?.['data.id'] as string) ||
      (req.query?.id as string);

    if (topic !== 'payment' || !paymentId) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    // Verify real payment status directly from MercadoPago API
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    });

    if (!mpRes.ok) {
      return res.status(400).json({ error: 'Could not verify payment with MercadoPago' });
    }

    const payment = (await mpRes.json()) as {
      id: number;
      status: string;
      status_detail?: string;
      payment_type_id?: string;
      transaction_amount?: number;
      currency_id?: string;
      external_reference?: string;
      metadata?: { user_id?: string; plan_id?: string; currency?: string };
    };

    const extRef = payment.external_reference || '';
    const parts = extRef.split('_');
    const userId = payment.metadata?.user_id || parts[1];
    const planId = payment.metadata?.plan_id || parts[2] || 'annual';
    const currency = payment.metadata?.currency || parts[3] || payment.currency_id || 'ARS';

    if (!userId || userId === 'anon') {
      return res.status(200).json({ ok: true, warning: 'No userId on payment' });
    }

    const mappedStatus =
      payment.status === 'approved'
        ? 'approved'
        : payment.status === 'rejected'
        ? 'rejected'
        : payment.status === 'cancelled'
        ? 'cancelled'
        : 'pending';

    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    };

    // 1. Upsert payment transaction log
    await fetch(`${supabaseUrl}/rest/v1/payment_transactions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        user_id: userId,
        provider: 'mercadopago',
        payment_method: 'mercadopago',
        plan_id: planId,
        currency_code: currency,
        amount_local: payment.transaction_amount ?? 0,
        amount_usd: 0,
        external_reference: extRef,
        provider_payment_id: String(payment.id),
        sub_method: payment.payment_type_id || null,
        status: mappedStatus,
        is_simulated: false,
        status_detail: payment.status_detail || null,
        raw_payload: payment,
      }),
    });

    // 2. If approved, activate subscription
    if (mappedStatus === 'approved') {
      const startDate = new Date();
      const expiresDate = new Date();
      expiresDate.setMonth(expiresDate.getMonth() + (PLAN_MONTHS[planId] || 12));

      await fetch(`${supabaseUrl}/rest/v1/subscriptions?on_conflict=user_id`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          user_id: userId,
          is_active: true,
          plan_id: planId,
          plan_name: PLAN_NAMES[planId] || 'Anual',
          currency_code: currency,
          start_date: startDate.toISOString(),
          expires_date: expiresDate.toISOString(),
          payment_method: 'mercadopago',
          auto_renew: true,
        }),
      });
    }

    return res.status(200).json({ ok: true, status: mappedStatus });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Webhook error',
    });
  }
}
