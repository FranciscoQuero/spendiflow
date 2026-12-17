import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { formatCurrency, localeForLanguage } from '../utils/formatters';
import { t } from '../locales/i18n';

interface SharedAmountHintProps {
  /** Importe total tecleado (NaN si el campo está vacío o no es válido). */
  amount: number;
  /** Titularidad de la cuenta elegida; sin cuenta o al 100 % no se pinta nada. */
  share?: number;
  /** Dentro de una tarjeta: sin el hueco que lo separa del siguiente campo. */
  compact?: boolean;
}

/** Bajo un importe en una cuenta compartida: qué parte le cuenta al usuario. */
export const SharedAmountHint: React.FC<SharedAmountHintProps> = ({ amount, share = 1, compact }) => {
  const theme = useTheme();
  const settings = useStore((state) => state.settings);
  if (share >= 1) return null;

  return (
    <Text style={[styles.hint, compact && styles.compact, { color: theme.textSecondary }]}>
      {t('accounts.sharedHint', {
        percent: Math.round(share * 100),
        amount: formatCurrency(
          (Number.isFinite(amount) ? amount : 0) * share,
          settings.currencySymbol,
          localeForLanguage(settings.language)
        ),
      })}
    </Text>
  );
};

const styles = StyleSheet.create({
  hint: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
    fontVariant: ['tabular-nums'],
  },
  compact: {
    marginBottom: 0,
  },
});
