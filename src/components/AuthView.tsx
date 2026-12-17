import React, { useState, useRef } from 'react';
import {
  Radar as RadarIcon,
  User,
  Lock,
  Mail,
  Camera,
  Check,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Upload,
  Trash2,
  Star,
  EyeOff,
  Calendar,
  AlertTriangle,
  HeartHandshake,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { IntentionType, Language } from '../types';
import { translations } from '../i18n/translations';
import { calculateAgeFromBirthDate, datingBackend } from '../services/supabaseBackend';
import { INTENTION_OPTIONS } from '../constants/intentions';

interface AuthViewProps {
  onSuccessAuth: () => void;
  lang: Language;
}

const PRESET_SAMPLE_PHOTOS = [
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
];

const INTENTION_LABELS: Record<IntentionType, { es: string; en: string }> = {
  serious: { es: 'Algo serio', en: 'Serious' },
  chats: { es: 'Charlar', en: 'Chat' },
  friendship: { es: 'Amistad', en: 'Friendship' },
  moments: { es: 'Momentos', en: 'Moments' },
  casual: { es: 'Casual', en: 'Casual' },
};

export const AuthView: React.FC<AuthViewProps> = ({ onSuccessAuth, lang }) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'credentials' | 'otp' | 'photos'>('credentials');

  // Credentials
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');

  // Age verification (18+)
  const [birthDate, setBirthDate] = useState('');
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);

  // Intentions
  const [selectedIntentions, setSelectedIntentions] = useState<IntentionType[]>(['chats', 'moments']);

  // Email OTP
  const [otpCode, setOtpCode] = useState('');

  // Photos (up to 3)
  const [photos, setPhotos] = useState<string[]>([]);
  const [selectedIconIndex, setSelectedIconIndex] = useState<number | null>(null);
  const [useOnlyAnonymousIcon, setUseOnlyAnonymousIcon] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetSlotIndex, setTargetSlotIndex] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const t = translations[lang];
  const calculatedAge = birthDate ? calculateAgeFromBirthDate(birthDate) : null;
  const isUnderage = calculatedAge !== null && calculatedAge < 18;

  const toggleIntention = (key: IntentionType) => {
    setSelectedIntentions((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  // ── LOGIN ──────────────────────────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameOrEmail.trim() || !password) {
      setErrorMsg(
        lang === 'es'
          ? 'Ingresa tu usuario o email y contraseña'
          : 'Enter your username or email and password'
      );
      return;
    }
    if (!isAdultConfirmed) {
      setErrorMsg(t.auth.mustConfirmAgeError);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    if (typeof window !== 'undefined') sessionStorage.removeItem('reg_in_progress');

    const { error } = await datingBackend.login(usernameOrEmail.trim(), password);
    setIsLoading(false);

    if (error) {
      if (error.toLowerCase().includes('email not confirmed')) {
        setErrorMsg(
          lang === 'es'
            ? 'Tu email aún no fue confirmado. Revisa tu bandeja de entrada.'
            : 'Your email is not confirmed yet. Check your inbox.'
        );
      } else {
        setErrorMsg(
          lang === 'es'
            ? 'Usuario/email o contraseña incorrectos'
            : 'Invalid username/email or password'
        );
      }
      return;
    }

    onSuccessAuth();
  };

  // Demo login
  const handleDemoLogin = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    if (typeof window !== 'undefined') sessionStorage.removeItem('reg_in_progress');
    const { error } = await datingBackend.login('demo@cercanias.app', 'demo123456');
    if (!error) {
      setIsLoading(false);
      onSuccessAuth();
      return;
    }

    const regResult = await datingBackend.startRegistrationWithPassword(
      'demo_user',
      'demo@cercanias.app',
      'demo123456',
      '1995-01-01',
      ['chats', 'moments']
    );

    if (!regResult.error && !regResult.needsEmailConfirmation) {
      if (typeof window !== 'undefined') sessionStorage.removeItem('reg_in_progress');
      const loginResult = await datingBackend.login('demo@cercanias.app', 'demo123456');
      setIsLoading(false);
      if (!loginResult.error) {
        onSuccessAuth();
        return;
      }
    }

    setIsLoading(false);
    setErrorMsg(
      regResult.needsEmailConfirmation
        ? lang === 'es'
          ? 'Activa "Confirm email" deshabilitado en Supabase Auth o regístrate con tu email real.'
          : 'Disable "Confirm email" in Supabase Auth or sign up with your real email.'
        : lang === 'es'
        ? 'No se pudo iniciar la sesión demo. Regístrate con tu email.'
        : 'Demo login unavailable. Please register with your email.'
    );
  };

  // ── REGISTER step 1: credentials ──────────────────────────────────────────
  const handleStartRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameOrEmail.trim() || !password) {
      setErrorMsg(lang === 'es' ? 'Completa los datos requeridos' : 'Fill required fields');
      return;
    }
    if (password.length < 6) {
      setErrorMsg(
        lang === 'es'
          ? 'La contraseña debe tener al menos 6 caracteres.'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (!birthDate) {
      setErrorMsg(
        lang === 'es'
          ? 'Ingresa tu fecha de nacimiento para verificar mayoría de edad (+18).'
          : 'Enter your date of birth to verify 18+ age.'
      );
      return;
    }
    const age = calculateAgeFromBirthDate(birthDate);
    if (age < 18) {
      setErrorMsg(t.auth.underageError);
      return;
    }
    if (!isAdultConfirmed) {
      setErrorMsg(t.auth.mustConfirmAgeError);
      return;
    }

    const emailToUse =
      regEmail.trim() ||
      (usernameOrEmail.includes('@') ? usernameOrEmail.trim() : '');

    if (!emailToUse || !emailToUse.includes('@')) {
      setErrorMsg(
        lang === 'es'
          ? 'Ingresa un email válido para tu cuenta.'
          : 'Enter a valid email address for your account.'
      );
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    const { error, needsEmailConfirmation } = await datingBackend.startRegistrationWithPassword(
      usernameOrEmail.trim(),
      emailToUse,
      password,
      birthDate,
      selectedIntentions
    );

    setIsLoading(false);

    if (error) {
      if (error.toLowerCase().includes('already registered') || error.toLowerCase().includes('already exists')) {
        setErrorMsg(
          lang === 'es'
            ? 'Este email ya está registrado. Inicia sesión.'
            : 'This email is already registered. Sign in.'
        );
      } else {
        setErrorMsg(error);
      }
      return;
    }

    setPendingEmail(emailToUse);
    if (needsEmailConfirmation) {
      setInfoMsg(
        lang === 'es'
          ? `Enviamos un correo de confirmación a ${emailToUse}. Ingresa el código o confirma el enlace.`
          : `We sent a confirmation email to ${emailToUse}. Enter the code or click the link.`
      );
      setStep('otp');
    } else {
      setInfoMsg(
        lang === 'es'
          ? 'Cuenta creada. Configura tus fotos o continúa con ícono anónimo.'
          : 'Account created. Add your photos or continue anonymously.'
      );
      setStep('photos');
    }
  };

  // ── REGISTER step 2 (optional): Email OTP / Link check ────────────────────
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) {
      setErrorMsg(lang === 'es' ? 'Ingresa el código recibido por email.' : 'Enter the email code.');
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    const { error } = await datingBackend.verifyEmailOtp(pendingEmail, otpCode);
    setIsLoading(false);

    if (error) {
      setErrorMsg(
        lang === 'es'
          ? 'Código inválido o expirado. Verifica o usa el botón de enlace confirmado.'
          : 'Invalid or expired code. Check it or use the confirmed link button.'
      );
      return;
    }

    setStep('photos');
    setInfoMsg(lang === 'es' ? 'Email verificado correctamente.' : 'Email verified successfully.');
  };

  const handleConfirmLinkClicked = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    const { error } = await datingBackend.login(pendingEmail, password);
    setIsLoading(false);

    if (error) {
      setErrorMsg(
        lang === 'es'
          ? 'Todavía no figura confirmado. Haz clic en el link de tu email e intenta de nuevo.'
          : 'Not confirmed yet. Click the link in your email and try again.'
      );
      return;
    }

    setStep('photos');
  };

  const handleResendEmail = async () => {
    setIsLoading(true);
    const { error } = await datingBackend.resendSignupEmail(pendingEmail);
    setIsLoading(false);
    if (error) setErrorMsg(error);
    else {
      setInfoMsg(
        lang === 'es' ? `Reenviamos el email a ${pendingEmail}.` : `Resent email to ${pendingEmail}.`
      );
    }
  };

  // ── REGISTER step 3: photos ───────────────────────────────────────────────
  const handleAddPhotoUrl = (url: string) => {
    if (photos.length < 3) {
      const nextPhotos = [...photos, url];
      setPhotos(nextPhotos);
      setUseOnlyAnonymousIcon(false);
      if (selectedIconIndex === null) setSelectedIconIndex(nextPhotos.length - 1);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = ev.target?.result as string;
      if (photos.length < 3) {
        const nextPhotos = [...photos];
        nextPhotos[targetSlotIndex] = url;
        setPhotos(nextPhotos.filter(Boolean));
        setUseOnlyAnonymousIcon(false);
        if (selectedIconIndex === null) setSelectedIconIndex(targetSlotIndex);
      }
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemovePhoto = (idx: number) => {
    const nextPhotos = photos.filter((_, i) => i !== idx);
    setPhotos(nextPhotos);
    if (selectedIconIndex === idx) {
      setSelectedIconIndex(nextPhotos.length > 0 ? 0 : null);
    }
    if (nextPhotos.length === 0) setUseOnlyAnonymousIcon(true);
  };

  const handleCompleteRegistration = async () => {
    setIsLoading(true);
    setErrorMsg(null);

    const finalIconIndex = useOnlyAnonymousIcon ? null : selectedIconIndex;
    const { error } = await datingBackend.completeRegistration(photos, finalIconIndex);

    setIsLoading(false);

    if (error) {
      setErrorMsg(error);
      return;
    }

    onSuccessAuth();
  };

  const handleSkipPhotos = async () => {
    setIsLoading(true);
    const { error } = await datingBackend.completeRegistration([], null);
    setIsLoading(false);
    if (!error) onSuccessAuth();
    else setErrorMsg(error);
  };

  // ── RENDER: Register Step 2 (Email Confirmation / OTP) ────────────────────
  if (tab === 'register' && step === 'otp') {
    return (
      <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center px-6 py-10 select-none">
        <div className="w-full max-w-sm space-y-5">
          <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 to-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-xl shadow-rose-900/40">
              <Mail className="w-7 h-7 text-white" />
            </div>
            <h2 className="text-xl font-extrabold text-white">
              {lang === 'es' ? 'Verifica tu email' : 'Verify your email'}
            </h2>
            {infoMsg && <p className="text-xs text-emerald-400 mt-2 font-medium">{infoMsg}</p>}
          </div>

          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <input
              type="text"
              inputMode="numeric"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder={lang === 'es' ? 'Código de 6 dígitos (si llegó)' : '6-digit code (if sent)'}
              className="w-full px-4 py-3 text-center tracking-widest text-sm font-bold rounded-2xl bg-[#141e30] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
            />
            {errorMsg && <p className="text-xs text-rose-400 text-center font-medium">{errorMsg}</p>}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>{lang === 'es' ? 'Verificar código' : 'Verify code'}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={handleConfirmLinkClicked}
            disabled={isLoading}
            className="w-full h-11 rounded-2xl bg-[#141e30] hover:bg-[#1b2940] border border-slate-700 text-white font-bold text-xs flex items-center justify-center gap-2"
          >
            <span>
              {lang === 'es'
                ? 'Ya confirmé el link en mi email'
                : 'I already clicked the confirmation link'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={handleResendEmail}
              disabled={isLoading}
              className="text-sky-400 hover:text-sky-300 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'es' ? 'Reenviar email' : 'Resend email'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('credentials');
                setErrorMsg(null);
              }}
              className="text-slate-400 hover:text-white"
            >
              {lang === 'es' ? 'Volver' : 'Back'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── RENDER: Register Step 3 (Photos) ──────────────────────────────────────
  if (tab === 'register' && step === 'photos') {
    return (
      <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center px-6 py-10 select-none">
        <div className="w-full max-w-sm space-y-5">
          <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 to-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-xl shadow-rose-900/40">
              <Camera className="w-7 h-7 text-white" />
            </div>
            <h2 className="text-xl font-extrabold text-white">
              {lang === 'es' ? 'Agrega tus fotos' : 'Add your photos'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {lang === 'es'
                ? 'Hasta 3 fotos. Puedes elegir cuál muestra el radar.'
                : 'Up to 3 photos. Choose which one shows on radar.'}
            </p>
            {infoMsg && <p className="text-xs text-emerald-400 mt-2 font-medium">{infoMsg}</p>}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((slotIdx) => {
              const photo = photos[slotIdx];
              const isSelected = selectedIconIndex === slotIdx && !useOnlyAnonymousIcon;
              return (
                <div key={slotIdx} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (!photo) {
                        setTargetSlotIndex(slotIdx);
                        fileInputRef.current?.click();
                      } else {
                        setSelectedIconIndex(slotIdx);
                        setUseOnlyAnonymousIcon(false);
                      }
                    }}
                    className={`w-full aspect-square rounded-2xl overflow-hidden border-2 transition-all ${
                      isSelected
                        ? 'border-rose-500 shadow-lg shadow-rose-900/40'
                        : 'border-slate-700 hover:border-slate-600'
                    } bg-[#141e30] flex items-center justify-center`}
                  >
                    {photo ? (
                      <img src={photo} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-1">
                        <Upload className="w-5 h-5 text-slate-500" />
                        <span className="text-[9px] text-slate-500">
                          {lang === 'es' ? 'Subir' : 'Upload'}
                        </span>
                      </div>
                    )}
                    {isSelected && (
                      <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-500 flex items-center justify-center">
                        <Star className="w-3 h-3 text-white fill-white" />
                      </div>
                    )}
                  </button>
                  {photo && (
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(slotIdx)}
                      className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center hover:bg-rose-900 transition-colors"
                    >
                      <Trash2 className="w-3 h-3 text-slate-300" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          <div>
            <p className="text-[10px] text-slate-500 mb-2 font-medium text-center uppercase tracking-wider">
              {lang === 'es' ? 'O elige una foto de muestra' : 'Or pick a sample photo'}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_SAMPLE_PHOTOS.map((url, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleAddPhotoUrl(url)}
                  disabled={photos.length >= 3}
                  className="aspect-square rounded-xl overflow-hidden opacity-70 hover:opacity-100 transition-opacity disabled:opacity-30"
                >
                  <img src={url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#111927] border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
            <input
              type="checkbox"
              checked={useOnlyAnonymousIcon}
              onChange={(e) => {
                setUseOnlyAnonymousIcon(e.target.checked);
                if (e.target.checked) setSelectedIconIndex(null);
                else if (photos.length > 0) setSelectedIconIndex(0);
              }}
              className="w-4 h-4 rounded accent-rose-500"
            />
            <div>
              <p className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5 text-rose-400" />
                {lang === 'es' ? 'Usar icono anónimo' : 'Use anonymous icon'}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {lang === 'es'
                  ? 'Tu foto no aparecerá en el radar'
                  : "Your photo won't appear on radar"}
              </p>
            </div>
          </label>

          {errorMsg && <p className="text-xs text-rose-400 text-center font-medium">{errorMsg}</p>}

          <button
            type="button"
            onClick={handleCompleteRegistration}
            disabled={isLoading}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-900/30 transition-all active:scale-95"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{lang === 'es' ? 'Completar registro' : 'Complete registration'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSkipPhotos}
            disabled={isLoading}
            className="w-full py-2.5 text-slate-500 text-xs hover:text-slate-400 transition-colors"
          >
            {lang === 'es' ? 'Continuar sin foto (por ahora)' : 'Continue without photo (for now)'}
          </button>
        </div>
      </div>
    );
  }

  // ── RENDER: Login / Register Step 1 ───────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center px-6 py-10 select-none">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-600 to-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-xl shadow-rose-900/40">
            <RadarIcon className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">Cercanías</h1>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'es' ? 'Conectá con personas cercanas' : 'Connect with people nearby'}
          </p>
        </div>

        <div className="flex rounded-2xl bg-[#0e1623] border border-slate-800 p-1">
          {(['login', 'register'] as const).map((t_) => (
            <button
              key={t_}
              type="button"
              onClick={() => {
                setTab(t_);
                setErrorMsg(null);
                setInfoMsg(null);
                setStep('credentials');
              }}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${
                tab === t_ ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t_ === 'login'
                ? lang === 'es'
                  ? 'Iniciar sesión'
                  : 'Sign In'
                : lang === 'es'
                ? 'Registrarse'
                : 'Sign Up'}
            </button>
          ))}
        </div>

        <form onSubmit={tab === 'login' ? handleLogin : handleStartRegister} className="space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1">
              {tab === 'login'
                ? lang === 'es'
                  ? 'Usuario o Email'
                  : 'Username or Email'
                : lang === 'es'
                ? 'Nombre de usuario'
                : 'Username'}
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
                placeholder={tab === 'login' ? 'tu@email.com o usuario' : 'usuario123'}
                autoCapitalize="none"
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl bg-[#141e30] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {tab === 'register' && !usernameOrEmail.includes('@') && (
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                {lang === 'es' ? 'Email' : 'Email'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl bg-[#141e30] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>
          )}

          {tab === 'register' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-300">
                  {lang === 'es' ? 'Fecha de nacimiento (+18)' : 'Date of birth (+18)'}
                </label>
                {calculatedAge !== null && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isUnderage
                        ? 'bg-rose-950 text-rose-400 border border-rose-700'
                        : 'bg-emerald-950 text-emerald-400 border border-emerald-700'
                    }`}
                  >
                    {calculatedAge} {lang === 'es' ? 'años' : 'yrs'}{' '}
                    {isUnderage ? '(< 18)' : '✔ +18'}
                  </span>
                )}
              </div>
              <div className="relative">
                <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={`w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl bg-[#141e30] border text-white focus:outline-none ${
                    isUnderage ? 'border-rose-500' : 'border-slate-800 focus:border-rose-500'
                  }`}
                />
              </div>
              {isUnderage && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-400 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.auth.underageError}</span>
                </div>
              )}
            </div>
          )}

          {tab === 'register' && (
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-2 flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5 text-rose-400" />
                {lang === 'es' ? '¿Qué buscas?' : 'What are you looking for?'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {INTENTION_OPTIONS.map((opt) => {
                  const selected = selectedIntentions.includes(opt.key);
                  const label = INTENTION_LABELS[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => toggleIntention(opt.key)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-all ${
                        selected
                          ? 'bg-rose-600/30 border-rose-500 text-rose-300'
                          : 'bg-[#141e30] border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.emoji} {lang === 'es' ? label.es : label.en}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1">
              {t.auth.passwordLabel}
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl bg-[#141e30] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#111927] border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
            <input
              type="checkbox"
              checked={isAdultConfirmed}
              onChange={(e) => setIsAdultConfirmed(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded accent-rose-500 shrink-0"
            />
            <span className="text-[11px] text-slate-300 leading-snug">
              <strong className="text-rose-400">+18: </strong>
              {t.auth.adultConfirmCheckbox}
            </span>
          </label>

          {errorMsg && <p className="text-xs text-rose-400 text-center font-medium">{errorMsg}</p>}

          <button
            type="submit"
            disabled={isLoading || (tab === 'register' && isUnderage)}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-900/30 transition-all active:scale-95"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{tab === 'login' ? t.auth.loginBtn : t.auth.registerBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-800/80">
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={isLoading}
            className="w-full py-2.5 rounded-2xl bg-[#141e30] hover:bg-[#1b2940] border border-slate-800 text-slate-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            ) : (
              <Sparkles className="w-4 h-4 text-amber-400" />
            )}
            <span>{t.auth.demoLoginBtn}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 justify-center text-[10px] text-slate-600">
          <ShieldCheck className="w-3 h-3" />
          <span>
            {lang === 'es'
              ? 'App para adultos +18. Plataforma segura.'
              : 'Adults-only +18 app. Safe platform.'}
          </span>
        </div>
      </div>
    </div>
  );
};
