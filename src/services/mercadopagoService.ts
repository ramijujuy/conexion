import { CurrencyCode, SubscriptionPlanId } from '../types';
import { getLocalAmountFromUsd, PLAN_USD_PRICING } from '../constants/currency';

export interface MercadoPagoPreferenceResult {
  mode: 'simulated' | 'sandbox' | 'live';
  preferenceId: string;
  externalReference: string;
  planId: SubscriptionPlanId;
  currency: CurrencyCode;
  amountLocal: number;
  amountUsd: number;
  title: string;
  initPoint?: string;
  sandboxInitPoint?: string;
}

const PLAN_TITLES: Record<SubscriptionPlanId, string> = {
  monthly: 'Cercanías Premium - Plan Mensual',
  semiannual: 'Cercanías Premium - Plan Semestral (6 meses)',
  annual: 'Cercanías Premium - Plan Anual (12 meses)',
};

export async function createMercadoPagoPreference(
  planId: SubscriptionPlanId,
  currency: CurrencyCode,
  userId?: string,
  userEmail?: string,
  forceSimulate = true
): Promise<MercadoPagoPreferenceResult> {
  const pricing = PLAN_USD_PRICING[planId];
  const amountLocal = getLocalAmountFromUsd(pricing.totalUsd, currency);
  const fallbackRef = `cercanias_${userId || 'anon'}_${planId}_${currency}_${Date.now()}`;

  try {
    const res = await fetch('/api/mercadopago/create-preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId, currency, userId, userEmail, forceSimulate }),
    });

    if (res.ok) {
      const data = (await res.json()) as MercadoPagoPreferenceResult;
      if (data?.preferenceId) return data;
    }
  } catch {
    // Local Vite dev server without Vercel API routes -> fallback to simulated preference
  }

  return {
    mode: 'simulated',
    preferenceId: `SIM-PREF-${Date.now()}`,
    externalReference: fallbackRef,
    planId,
    currency,
    amountLocal,
    amountUsd: pricing.totalUsd,
    title: PLAN_TITLES[planId],
  };
}
