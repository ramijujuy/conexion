import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  CheckCircle2,
  CreditCard,
  Crown,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  Users,
  Wifi,
} from 'lucide-react';
import {
  AdminOverview,
  AdminTransactionItem,
  AdminUserItem,
  Language,
} from '../types';
import { datingBackend } from '../services/supabaseBackend';

interface AdminDashboardViewProps {
  onBack: () => void;
  onActionToast: (message: string, type?: 'success' | 'alert') => void;
  lang: Language;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onBack,
  onActionToast,
  lang,
}) => {
  const [tab, setTab] = useState<'users' | 'payments'>('users');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [transactions, setTransactions] = useState<AdminTransactionItem[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    const [ov, us, txs] = await Promise.all([
      datingBackend.adminGetOverview(),
      datingBackend.adminListUsers(),
      datingBackend.adminListTransactions(),
    ]);
    setOverview(ov);
    setUsers(us);
    setTransactions(txs);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggleVerified = async (u: AdminUserItem) => {
    setBusyId(u.id);
    const ok = await datingBackend.adminSetUserVerified(u.id, !u.is_verified);
    setBusyId(null);
    if (ok) {
      onActionToast(
        !u.is_verified
          ? lang === 'es'
            ? `${u.name || u.username} verificado.`
            : `${u.name || u.username} verified.`
          : lang === 'es'
          ? `Verificación removida de ${u.name || u.username}.`
          : `Verification removed.`,
        'success'
      );
      loadAll();
    } else {
      onActionToast(
        lang === 'es' ? 'No se pudo actualizar.' : 'Update failed.',
        'alert'
      );
    }
  };

  const handleToggleSub = async (u: AdminUserItem) => {
    setBusyId(u.id);
    const ok = await datingBackend.adminSetSubscription(u.id, !u.sub_active, 'monthly');
    setBusyId(null);
    if (ok) {
      onActionToast(
        !u.sub_active
          ? lang === 'es'
            ? `Membresía activada para ${u.name || u.username}.`
            : `Membership granted.`
          : lang === 'es'
          ? `Membresía revocada.`
          : `Membership revoked.`,
        'success'
      );
      loadAll();
    } else {
      onActionToast(lang === 'es' ? 'Error al actualizar membresía.' : 'Error.', 'alert');
    }
  };

  const handleToggleBan = async (u: AdminUserItem) => {
    setBusyId(u.id);
    const ok = await datingBackend.adminSetUserBanned(
      u.id,
      !u.is_banned,
      !u.is_banned ? 'Moderación administrativa' : undefined
    );
    setBusyId(null);
    if (ok) {
      onActionToast(
        !u.is_banned
          ? lang === 'es'
            ? `${u.name || u.username} suspendido.`
            : `User suspended.`
          : lang === 'es'
          ? `${u.name || u.username} reactivado.`
          : `User unsuspended.`,
        !u.is_banned ? 'alert' : 'success'
      );
      loadAll();
    } else {
      onActionToast(
        lang === 'es' ? 'No se pudo suspender este usuario.' : 'Action failed.',
        'alert'
      );
    }
  };

  const handleApproveTx = async (txId: string) => {
    setBusyId(txId);
    const ok = await datingBackend.adminApproveTransaction(txId);
    setBusyId(null);
    if (ok) {
      onActionToast(
        lang === 'es'
          ? 'Pago aprobado y membresía activada.'
          : 'Payment approved and membership activated.',
        'success'
      );
      loadAll();
    } else {
      onActionToast(lang === 'es' ? 'Error aprobando el pago.' : 'Approval failed.', 'alert');
    }
  };

  const q = search.trim().toLowerCase();
  const filteredUsers = users.filter(
    (u) =>
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
  );
  const filteredTxs = transactions.filter(
    (tx) =>
      !q ||
      (tx.user_name || '').toLowerCase().includes(q) ||
      (tx.user_email || '').toLowerCase().includes(q) ||
      (tx.external_reference || '').toLowerCase().includes(q) ||
      (tx.provider || '').toLowerCase().includes(q)
  );

  return (
    <div className="min-h-screen bg-[#070b14] text-white pb-24 font-sans select-none">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#070b14]/95 backdrop-blur-md px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-[#111927] border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white"
            aria-label="Volver"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base font-bold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-rose-400" />
              <span>{lang === 'es' ? 'Panel Administrador' : 'Admin Panel'}</span>
            </h1>
            <p className="text-[11px] text-slate-400">
              {lang === 'es'
                ? 'Moderación de usuarios, membresías y pagos'
                : 'User moderation, memberships & payments'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadAll}
          disabled={isLoading}
          className="p-2.5 rounded-2xl bg-[#111927] border border-slate-800 text-slate-300 hover:text-white"
          title={lang === 'es' ? 'Actualizar' : 'Refresh'}
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-5 space-y-4">
        {/* KPIs */}
        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-[#0c1322] border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span>{lang === 'es' ? 'Usuarios' : 'Users'}</span>
                <Users className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-xl font-extrabold mt-1">{overview.total_users}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0c1322] border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span>{lang === 'es' ? 'En línea' : 'Online'}</span>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-xl font-extrabold mt-1 text-emerald-400">
                {overview.online_users}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0c1322] border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span>Premium</span>
                <Crown className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <p className="text-xl font-extrabold mt-1 text-amber-300">
                {overview.active_subscriptions}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0c1322] border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span>{lang === 'es' ? 'Mensajes' : 'Messages'}</span>
                <MessageSquare className="w-3.5 h-3.5 text-rose-400" />
              </div>
              <p className="text-xl font-extrabold mt-1">{overview.total_messages}</p>
            </div>
          </div>
        )}

        {/* Search + Tab Switcher */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'es'
                  ? 'Buscar por nombre, email o referencia...'
                  : 'Search by name, email or reference...'
              }
              className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl bg-[#0c1322] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex p-1 rounded-2xl bg-[#0c1322] border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                tab === 'users' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {lang === 'es' ? `Usuarios (${users.length})` : `Users (${users.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('payments')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                tab === 'payments' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {lang === 'es'
                  ? `Pagos (${transactions.length})`
                  : `Payments (${transactions.length})`}
              </span>
            </button>
          </div>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
            <span>{lang === 'es' ? 'Cargando datos de administración...' : 'Loading...'}</span>
          </div>
        ) : !overview ? (
          <div className="p-5 rounded-3xl bg-amber-950/30 border border-amber-800/50 text-xs text-amber-200 space-y-2">
            <p className="font-bold">
              {lang === 'es'
                ? 'Faltan las funciones RPC de administración en Supabase.'
                : 'Admin RPC functions missing in Supabase.'}
            </p>
            <p className="text-slate-300">
              {lang === 'es'
                ? 'Ejecuta supabase/migrations/006_admin_panel.sql en el SQL Editor de Supabase y vuelve a intentar.'
                : 'Run supabase/migrations/006_admin_panel.sql in Supabase SQL Editor.'}
            </p>
          </div>
        ) : tab === 'users' ? (
          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className={`p-4 rounded-3xl border space-y-3 ${
                    u.is_banned
                      ? 'bg-rose-950/20 border-rose-900/60'
                      : 'bg-[#0c1322] border-slate-800/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-bold text-white truncate">
                          {u.name || u.username || 'Usuario'}
                        </h4>
                        {u.is_admin && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-300 border border-indigo-700/60">
                            Admin
                          </span>
                        )}
                        {u.is_verified && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-950 text-sky-300 border border-sky-700/60 flex items-center gap-1">
                            <BadgeCheck className="w-3 h-3" />
                            Verificado
                          </span>
                        )}
                        {u.sub_active && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-950 text-amber-300 border border-amber-700/60">
                            Premium ({u.sub_plan_id || 'pro'})
                          </span>
                        )}
                        {u.is_banned && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-950 text-rose-300 border border-rose-700">
                            Suspendido
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        @{u.username} • {u.email}
                      </p>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        u.is_online
                          ? 'bg-emerald-950/70 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {u.is_online ? 'Online' : 'Offline'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-800/80">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleVerified(u)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors flex items-center gap-1 ${
                        u.is_verified
                          ? 'bg-sky-950/50 border-sky-700 text-sky-200'
                          : 'bg-[#131d31] border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>{u.is_verified ? 'Quitar check' : 'Verificar'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleSub(u)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors flex items-center gap-1 ${
                        u.sub_active
                          ? 'bg-amber-950/50 border-amber-700 text-amber-200'
                          : 'bg-[#131d31] border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>{u.sub_active ? 'Revocar Premium' : 'Dar Premium'}</span>
                    </button>

                    {!u.is_admin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleBan(u)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors flex items-center gap-1 ${
                          u.is_banned
                            ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200'
                            : 'bg-rose-950/40 border-rose-800/70 text-rose-300 hover:bg-rose-900/50'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{u.is_banned ? 'Reactivar' : 'Suspender'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTxs.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-10">
                {lang === 'es' ? 'No hay transacciones registradas todavía.' : 'No transactions yet.'}
              </p>
            ) : (
              filteredTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3.5 rounded-3xl bg-[#0c1322] border border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-white">{tx.user_name}</span>
                      <span className="text-[10px] text-slate-400">({tx.provider})</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          tx.status === 'approved'
                            ? 'bg-emerald-950/70 text-emerald-300'
                            : tx.status === 'pending'
                            ? 'bg-amber-950/70 text-amber-300'
                            : 'bg-rose-950/70 text-rose-300'
                        }`}
                      >
                        {tx.status}
                      </span>
                      {tx.is_simulated && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                          Simulado
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono truncate">
                      {tx.plan_id.toUpperCase()} • {tx.amount_local} {tx.currency_code} •{' '}
                      {tx.user_email}
                    </p>
                  </div>

                  {tx.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === tx.id}
                      onClick={() => handleApproveTx(tx.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'es' ? 'Aprobar' : 'Approve'}</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
