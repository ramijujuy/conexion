import { Language } from '../types';

export interface PredefinedChatOption {
  id: string;
  es: string;
  en: string;
}

/**
 * Opciones predefinidas para el primer contacto gratuito.
 * Impiden escribir teléfonos, redes o enlaces externos antes de suscribirse.
 */
export const FREE_OPENER_OPTIONS: PredefinedChatOption[] = [
  {
    id: 'open_nearby_chat',
    es: '¡Hola! Estamos cerca, ¿podemos charlar?',
    en: "Hi! We're nearby, can we chat?",
  },
  {
    id: 'open_contact_you',
    es: 'Me gustaría contactarte y conocerte un poco más.',
    en: "I'd like to get in touch and get to know you.",
  },
  {
    id: 'open_saw_radar',
    es: 'Vi tu perfil en el radar y me dio buena vibra saludarte.',
    en: 'Saw your profile on radar and wanted to say hi.',
  },
  {
    id: 'open_plans_today',
    es: '¿Qué planes tienes hoy por la zona?',
    en: 'What plans do you have around the area today?',
  },
  {
    id: 'open_interests',
    es: 'Me gustaron tus intereses, ¿te gustaría charlar?',
    en: 'I liked your interests, would you like to chat?',
  },
];

/**
 * Respuestas rápidas predefinidas para contestar sin suscripción activa.
 */
export const FREE_REPLY_OPTIONS: PredefinedChatOption[] = [
  {
    id: 'reply_yes_sure',
    es: '¡Sí, dale! Me interesa charlar.',
    en: "Yes, sure! I'd love to chat.",
  },
  {
    id: 'reply_not_now',
    es: 'Por ahora no, gracias. ¡Éxitos!',
    en: 'Not right now, thanks. Good luck!',
  },
  {
    id: 'reply_keep_chatting',
    es: '¿Te parece seguir charlando por aquí?',
    en: 'Would you like to keep chatting here?',
  },
  {
    id: 'reply_unlock_later',
    es: '¡Qué buena onda! Cuando desbloqueemos el chat seguimos.',
    en: "Nice vibe! Let's continue once chat is unlocked.",
  },
  {
    id: 'reply_busy_later',
    es: 'Ahora estoy ocupado/a, te respondo más tarde.',
    en: "I'm busy right now, I'll reply later.",
  },
];

const ALL_ALLOWED_TEXTS = new Set<string>([
  ...FREE_OPENER_OPTIONS.flatMap((o) => [o.es, o.en]),
  ...FREE_REPLY_OPTIONS.flatMap((o) => [o.es, o.en]),
]);

export function isAllowedPredefinedMessage(text: string): boolean {
  return ALL_ALLOWED_TEXTS.has(text.trim());
}

export function getPredefinedOptionsForContext(
  hasIncomingMessages: boolean,
  lang: Language
): { id: string; text: string }[] {
  const source = hasIncomingMessages ? FREE_REPLY_OPTIONS : FREE_OPENER_OPTIONS;
  return source.map((opt) => ({
    id: opt.id,
    text: opt[lang],
  }));
}
