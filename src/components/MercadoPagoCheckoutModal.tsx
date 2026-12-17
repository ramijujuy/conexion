import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Receipt,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { Language, PaymentTransactionStatus } from '../types';
import { MercadoPagoPreferenceResult } from '../services/mercadopagoService';
import { formatLocalPriceFromUsd } from '../constants/currency';

interface MercadoPagoCheckoutModalProps {
  isOpen: boolean;
  preference: MercadoPagoPreferenceResult | null;
  lang: Language;
  onSimulateResult: (
    status: PaymentTransactionStatus,
    subMethod: string,
    statusDetail: string
  ) => Promise<void>;
  onOpenRealSandbox?: () => Promise<void>;
  sandboxError?: string | null;
  onClose: () => void;
}

type MpSubMethod = 'account_money' | 'credit_card' | 'ticket';

export const MercadoPagoCheckoutModal: React.FC<MercadoPagoCheckoutModalProps> = ({
  isOpen,
  preference,
  lang,
  onSimulateResult,
  onOpenRealSandbox,
  sandboxError,
  onClose,
}) => {
  const [subMethod, setSubMethod] = useState<MpSubMethod>('account_money');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !preference) return null;

  const formattedTotal = formatLocalPriceFromUsd(
    preference.amountUsd,
    preference.currency
  );
  const publicKey = import.meta.env.VITE_MP_PUBLIC_KEY as string | undefined;

  const triggerStatus = async (status: PaymentTransactionStatus, detail: string) => {
    setIsSubmitting(true);
    await onSimulateResult(status, subMethod, detail);
    setIsSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-md bg-[#0b1322] border border-sky-700/50 rounded-3xl shadow-2xl overflow-hidden text-white">
        {/* MercadoPago style header */}
        <div className="bg-gradient-to-r from-[#009ee3] to-[#007eb5] px-5 py-4 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-extrabold bg-black/20 px-2 py-0.5 rounded-full">
              {lang === 'es' ? 'Simulador Checkout Pro' : 'Checkout Pro Simulator'}
            </span>
            <h3 className="text-base font-extrabold mt-1">Mercado Pago</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Summary */}
          <div className="p-3.5 rounded-2xl bg-[#111b2e] border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-medium truncate">
                {preference.title}
              </span>
              <span className="text-base font-extrabold text-sky-300 shrink-0">
                {formattedTotal}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Pref: {preference.preferenceId}</span>
              <span>USD ${preference.amountUsd.toFixed(2)}</span>
            </div>
            {publicKey && (
              <p className="text-[10px] text-emerald-400/90 font-mono truncate">
                Public Key: {publicKey.slice(0, 22)}...
              </p>
            )}
          </div>

          {/* Sub-methods inside MercadoPago */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 block">
              {lang === 'es'
                ? '¿Cómo quieres simular el pago en Mercado Pago?'
                : 'Choose simulated Mercado Pago method:'}
            </label>
            <div className="grid grid-cols-1 gap-2">
              {[
                {
                  id: 'account_money' as MpSubMethod,
                  title: lang === 'es' ? 'Dinero en cuenta Mercado Pago' : 'Mercado Pago Balance',
                  desc: lang === 'es' ? 'Acreditación instantánea' : 'Instant approval',
                  icon: Wallet,
                },
                {
                  id: 'credit_card' as MpSubMethod,
                  title: lang === 'es' ? 'Tarjeta de Crédito / Débito' : 'Credit / Debit Card',
                  desc: 'Visa •••• 4242 (Simulada)',
                  icon: CreditCard,
                },
                {
                  id: 'ticket' as MpSubMethod,
                  title: lang === 'es' ? 'Efectivo (Rapipago / Pago Fácil / OXXO)' : 'Cash Ticket',
                  desc: lang === 'es' ? 'Ideal para probar estado pendiente' : 'Ideal to test pending status',
                  icon: Receipt,
                },
              ].map(({ id, title, desc, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubMethod(id)}
                  className={`p-3 rounded-2xl border flex items-center gap-3 text-left transition-all ${
                    subMethod === id
                      ? 'bg-sky-950/50 border-sky-500 text-white'
                      : 'bg-[#10192b] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{title}</p>
                    <p className="text-[10px] text-slate-400 truncate">{desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Simulation Actions */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => triggerStatus('approved', 'accredited_simulated')}
              className="w-full h-11 rounded-2xl bg-[#009ee3] hover:bg-[#008ed0] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-sky-950/40 transition-all active:scale-95"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {lang === 'es'
                  ? `Simular Pago Aprobado (${formattedTotal})`
                  : `Simulate Approved Payment (${formattedTotal})`}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => triggerStatus('pending', 'pending_waiting_payment')}
                className="h-10 rounded-2xl bg-amber-950/50 hover:bg-amber-900/60 border border-amber-700/60 text-amber-200 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{lang === 'es' ? 'Simular Pendiente' : 'Simulate Pending'}</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => triggerStatus('rejected', 'cc_rejected_insufficient_amount')}
                className="h-10 rounded-2xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-700/60 text-rose-200 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{lang === 'es' ? 'Simular Rechazado' : 'Simulate Rejected'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-slate-400 bg-[#0d1525] p-2.5 rounded-xl border border-slate-800/80">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {lang === 'es'
                ? 'Entorno de simulación seguro: no se realizan cobros reales y la operación queda registrada en Supabase.'
                : 'Safe simulation mode: no real charges are made and the transaction is saved in Supabase.'}
            </span>
          </div>

          {onOpenRealSandbox && (
            <div className="pt-1 border-t border-slate-800/80 space-y-1.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  await onOpenRealSandbox();
                  setIsSubmitting(false);
                }}
                className="w-full py-2 rounded-xl bg-[#111b2e] hover:bg-[#172540] border border-sky-800/60 text-sky-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>
                  {lang === 'es'
                    ? 'Abrir Checkout Pro Sandbox real (Vercel)'
                    : 'Open real Checkout Pro Sandbox (Vercel)'}
                </span>
              </button>
              {sandboxError && (
                <p className="text-[10px] text-amber-300 text-center">{sandboxError}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
