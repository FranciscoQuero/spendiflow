// Utility functions for formatting

/** En inglés el símbolo va delante y pegado ($1,234.56); en español, detrás (1234,56 €). */
export const isCurrencySymbolFirst = (locale: string): boolean => /^en\b/i.test(locale);

export const formatCurrency = (
  amount: number,
  currency: string = '€',
  locale: string = 'es-ES'
): string => {
  const nf = new Intl.NumberFormat(locale, {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (isCurrencySymbolFirst(locale)) {
    const negative = Math.round(amount * 100) < 0;
    return (negative ? '-' : '') + currency + nf.format(Math.abs(amount));
  }
  return nf.format(amount) + ' ' + currency;
};

export const formatDate = (
  dateString: string,
  locale: string = 'es-ES',
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
  }
): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString(locale, options);
};

export const formatDateLong = (
  dateString: string,
  locale: string = 'es-ES'
): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const formatRelativeDate = (
  dateString: string,
  todayLabel: string = 'Hoy',
  yesterdayLabel: string = 'Ayer',
  locale: string = 'es-ES'
): string => {
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return todayLabel;
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return yesterdayLabel;
  }
  return formatDate(dateString, locale);
};

export const formatPercentage = (
  value: number,
  decimals: number = 1,
  locale: string = 'es-ES'
): string => {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value / 100);
};

export const getMonthName = (
  month: number,
  locale: string = 'es-ES',
  format: 'long' | 'short' = 'long'
): string => {
  const date = new Date(2024, month - 1, 1);
  return date.toLocaleDateString(locale, { month: format });
};

export const getCurrentMonth = (): number => {
  return new Date().getMonth() + 1;
};

export const getCurrentYear = (): number => {
  return new Date().getFullYear();
};

export const getDateISO = (date: Date = new Date()): string => {
  return date.toISOString();
};

/** Redondea un importe a céntimos para evitar residuos de coma flotante. */
export const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Convierte un importe escrito por el usuario a número.
 *
 * Acepta coma o punto como separador decimal y separadores de miles:
 * "12,50" → 12.5, "1.500" → 1500, "1.234,56" → 1234.56, "1,234.56" → 1234.56.
 * Un único separador seguido de exactamente tres dígitos (y parte entera
 * distinta de 0) se interpreta como separador de miles, porque los importes
 * monetarios no llevan tres decimales.
 *
 * Devuelve `NaN` si el texto no es un número (vacío, letras, varios signos).
 */
export const parseAmount = (value: string): number => {
  const raw = (value ?? '').replace(/[\s\u00A0€$£]/g, '');
  if (!/^-?[0-9.,]+$/.test(raw) || !/[0-9]/.test(raw)) return NaN;

  const negative = raw.startsWith('-');
  let body = negative ? raw.slice(1) : raw;

  const lastDot = body.lastIndexOf('.');
  const lastComma = body.lastIndexOf(',');

  if (lastDot !== -1 && lastComma !== -1) {
    // Ambos presentes: el último es el decimal, el otro es de miles.
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    body = body.split(thousandsSep).join('').replace(decimalSep, '.');
  } else {
    const sep = lastDot !== -1 ? '.' : lastComma !== -1 ? ',' : null;
    if (sep) {
      const parts = body.split(sep);
      const looksLikeThousands =
        parts.length > 2 ||
        (parts[1]?.length === 3 && parts[0] !== '' && Number(parts[0]) !== 0);
      if (looksLikeThousands) {
        // Todos los grupos tras el primero deben tener 3 dígitos.
        if (parts.slice(1).some((p) => p.length !== 3)) return NaN;
        body = parts.join('');
      } else {
        body = parts.join('.');
      }
    }
  }

  if (!/^[0-9]*\.?[0-9]*$/.test(body) || body === '.' || body === '') return NaN;
  const parsed = Number(body);
  if (!Number.isFinite(parsed)) return NaN;
  return roundMoney(negative ? -parsed : parsed);
};

/**
 * Igual que `parseAmount`, pero devuelve 0 cuando el texto no es válido.
 * Úsalo solo donde 0 ya se trate como "sin valor"; para validar usa
 * `parseAmount` y comprueba `Number.isFinite`.
 */
export const parseNumber = (value: string): number => {
  const parsed = parseAmount(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/** Formatea un número para precargarlo en un input, con el separador del idioma. */
export const formatAmountForInput = (value: number, language: string = 'es'): string => {
  if (!Number.isFinite(value)) return '';
  const fixed = roundMoney(value).toFixed(2).replace(/\.00$/, '');
  return language === 'es' ? fixed.replace('.', ',') : fixed;
};

/** Clave de día local 'YYYY-MM-DD' (no UTC) para agrupar por día del usuario. */
export const toLocalDateKey = (input: string | Date): string => {
  const d = typeof input === 'string' ? new Date(input) : input;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Crea una fecha local a partir de una clave 'YYYY-MM-DD' (mediodía local). */
export const fromLocalDateKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
};

/** Inicio del día local de una fecha. */
export const startOfLocalDay = (input: string | Date = new Date()): Date => {
  const d = typeof input === 'string' ? new Date(input) : new Date(input);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** ISO de la fecha dada normalizada a mediodía local (evita saltos de día por zona horaria). */
export const toLocalNoonISO = (input: string | Date = new Date()): string => {
  const d = typeof input === 'string' ? new Date(input) : new Date(input);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};

/** Locale BCP 47 a partir del idioma de la app. */
export const localeForLanguage = (language: string): string =>
  language === 'en' ? 'en-US' : 'es-ES';
