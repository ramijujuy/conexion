/**
 * Vercel Serverless Function: /api/mercadopago/create-preference
 * - If MP_ACCESS_TOKEN is configured: creates a real MercadoPago Checkout Pro preference.
 * - If MP_ACCESS_TOKEN is NOT configured: returns a simulated preference for testing.
 */

const PLAN_PRICING: Record<string, { title: string; totalUsd: number }> = {
  monthly: { title: 'Cercanías Premium - Plan Mensual', totalUsd: 5 },
  semiannual: { title: 'Cercanías Premium - Plan Semestral (6 meses)', totalUsd: 24 },
  annual: { title: 'Cercanías Premium - Plan Anual (12 meses)', totalUsd: 36 },
};

const CURRENCY_RATES: Record<string, { rate: number; decimals: number; mpCurrency: string }> = {
  ARS: { rate: 1150, decimals: 0, mpCurrency: 'ARS' },
  MXN: { rate: 20, decimals: 0, mpCurrency: 'MXN' },
  COP: { rate: 4350, decimals: 0, mpCurrency: 'COP' },
  CLP: { rate: 960, decimals: 0, mpCurrency: 'CLP' },
  PEN: { rate: 3.75, decimals: 2, mpCurrency: 'PEN' },
  UYU: { rate: 42, decimals: 0, mpCurrency: 'UYU' },
  BRL: { rate: 5.8, decimals: 2, mpCurrency: 'BRL' },
  EUR: { rate: 0.93, decimals: 2, mpCurrency: 'USD' },
  USD: { rate: 1, decimals: 2, mpCurrency: 'USD' },
};

interface ReqLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (data: unknown) => void;
}

export default async function handler(req: ReqLike, res: ResLike) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = (req.body ?? {}) as {
      planId?: string;
      currency?: string;
      userId?: string;
      userEmail?: string;
      forceSimulate?: boolean;
    };

    const planId = body.planId && PLAN_PRICING[body.planId] ? body.planId : 'annual';
    const currency = body.currency && CURRENCY_RATES[body.currency] ? body.currency : 'ARS';
    const userId = body.userId || 'anon';
    const plan = PLAN_PRICING[planId];
    const rateCfg = CURRENCY_RATES[currency];

    const rawAmount = plan.totalUsd * rateCfg.rate;
    const amountLocal =
      rateCfg.decimals === 0 ? Math.round(rawAmount) : Number(rawAmount.toFixed(2));

    const externalReference = `cercanias_${userId}_${planId}_${currency}_${Date.now()}`;
    const mpToken = process.env.MP_ACCESS_TOKEN;
    const mpMode = process.env.MP_MODE || 'simulated';

    // Keep simulated mode when requested or when MP_MODE=simulated / token missing
    if (body.forceSimulate === true || !mpToken || (mpMode === 'simulated' && body.forceSimulate !== false)) {
      return res.status(200).json({
        mode: 'simulated',
        preferenceId: `SIM-PREF-${Date.now()}`,
        externalReference,
        planId,
        currency,
        amountLocal,
        amountUsd: plan.totalUsd,
        title: plan.title,
      });
    }

    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || (req.headers.host as string) || '';
    const baseUrl = host ? `${proto}://${host}` : 'https://cercanias.app';

    const mpResponse = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mpToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        items: [
          {
            id: planId,
            title: plan.title,
            quantity: 1,
            currency_id: rateCfg.mpCurrency,
            unit_price: amountLocal,
          },
        ],
        payer: body.userEmail ? { email: body.userEmail } : undefined,
        external_reference: externalReference,
        back_urls: {
          success: `${baseUrl}/?mp_status=approved&plan=${planId}&currency=${currency}&ext_ref=${encodeURIComponent(externalReference)}`,
          pending: `${baseUrl}/?mp_status=pending&plan=${planId}&currency=${currency}&ext_ref=${encodeURIComponent(externalReference)}`,
          failure: `${baseUrl}/?mp_status=failure&plan=${planId}&currency=${currency}&ext_ref=${encodeURIComponent(externalReference)}`,
        },
        auto_return: 'approved',
        notification_url: `${baseUrl}/api/mercadopago/webhook`,
        metadata: {
          user_id: userId,
          plan_id: planId,
          currency,
        },
      }),
    });

    const mpData = (await mpResponse.json()) as {
      id?: string;
      init_point?: string;
      sandbox_init_point?: string;
      message?: string;
    };

    if (!mpResponse.ok || !mpData.id) {
      return res.status(400).json({
        error: mpData.message || 'MercadoPago preference creation failed',
      });
    }

    const effectiveMode =
      mpMode === 'sandbox' || mpToken.startsWith('TEST-') ? 'sandbox' : 'live';

    return res.status(200).json({
      mode: effectiveMode,
      preferenceId: mpData.id,
      initPoint: mpData.init_point,
      sandboxInitPoint: mpData.sandbox_init_point,
      externalReference,
      planId,
      currency,
      amountLocal,
      amountUsd: plan.totalUsd,
      title: plan.title,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}
