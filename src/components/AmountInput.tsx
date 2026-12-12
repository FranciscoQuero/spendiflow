import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  forwardRef,
  useImperativeHandle,
} from 'react';
import { View, Text, TextInput, StyleSheet, Platform, Pressable } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import { useStore } from '../store/useStore';
import { t } from '../locales/i18n';

interface AmountInputProps {
  value: string;
  onChangeText: (value: string) => void;
  type?: 'expense' | 'income' | 'transfer';
  autoFocus?: boolean;
  /** Muestra un botón ± para introducir importes negativos (saldos en descubierto). */
  allowNegative?: boolean;
  accessibilityLabel?: string;
}

export interface AmountInputHandle {
  focus: () => void;
}

export const AmountInput = forwardRef<AmountInputHandle, AmountInputProps>(
  (
    { value, onChangeText, type = 'expense', autoFocus = false, allowNegative = false, accessibilityLabel },
    ref
  ) => {
    const theme = useTheme();
    const styles = useMemo(() => makeStyles(theme), [theme]);

    const settings = useStore((state) => state.settings);
    const [isFocused, setIsFocused] = useState(false);
    const inputRef = useRef<TextInputInstance>(null);

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
    }));

    useEffect(() => {
      if (!autoFocus) return;
      // En Android el teclado a veces no se abre si se enfoca justo al montar
      // la pantalla (todavía en transición de navegación); un pequeño delay
      // lo hace fiable en ambas plataformas.
      const delay = Platform.OS === 'android' ? 150 : 0;
      const timer = setTimeout(() => inputRef.current?.focus(), delay);
      return () => clearTimeout(timer);
    }, [autoFocus]);

    const colorStyle =
      allowNegative && value.startsWith('-')
        ? styles.expenseText
        : type === 'income'
        ? styles.incomeText
        : type === 'transfer'
        ? styles.transferText
        : styles.expenseText;

    const isNegative = allowNegative && value.startsWith('-');

    const handleChange = (text: string) => {
      const wantsNegative = allowNegative && (text.startsWith('-') || isNegative);
      // Allow only numbers, comma, and dot
      const digits = text.replace(/[^0-9.,]/g, '');
      if (digits.length > 12) return;
      const cleaned = wantsNegative ? `-${digits}` : digits;
      // Replace comma with dot for consistency
      const normalized = cleaned.replace(',', '.');
      // Prevent multiple dots
      const parts = normalized.replace('-', '').split('.');
      if (parts.length > 2) {
        return;
      }
      // Limit decimal places to 2
      if (parts[1] && parts[1].length > 2) {
        return;
      }
      onChangeText(cleaned);
    };

    const toggleSign = () => {
      onChangeText(isNegative ? value.slice(1) : `-${value}`);
    };

    return (
      <View style={styles.container}>
        {allowNegative && (
          <Pressable
            onPress={toggleSign}
            style={({ pressed }) => [styles.signButton, isNegative && styles.signButtonActive, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={t('common.toggleSign')}
            accessibilityState={{ selected: isNegative }}
            hitSlop={8}
          >
            <Text style={[styles.signText, isNegative && styles.signTextActive]}>±</Text>
          </Pressable>
        )}
        <Text
          style={[styles.currency, isFocused && styles.currencyFocused, colorStyle]}
        >
          {settings.currencySymbol}
        </Text>
        <TextInput
          ref={inputRef}
          style={[styles.input, colorStyle, value.length > 8 && { fontSize: value.length > 11 ? 30 : 38 }]}
          value={value}
          onChangeText={handleChange}
          keyboardType="decimal-pad"
          placeholder={settings.language === 'en' ? '0.00' : '0,00'}
          accessibilityLabel={accessibilityLabel ?? t('common.amount')}
          placeholderTextColor={theme.textSecondary}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          selectionColor={
            type === 'income' ? theme.income : type === 'transfer' ? theme.primary : theme.expense
          }
        />
      </View>
    );
  }
);

AmountInput.displayName = 'AmountInput';

const makeStyles = (theme: Theme) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  currency: {
    fontSize: 36,
    fontWeight: '300',
    marginRight: 8,
    color: theme.textSecondary,
  },
  currencyFocused: {
    opacity: 1,
  },
  signButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  signButtonActive: {
    backgroundColor: theme.expense,
    borderColor: theme.expense,
  },
  signText: {
    fontSize: 22,
    fontWeight: '600',
    color: theme.textSecondary,
  },
  signTextActive: {
    color: '#FFFFFF',
  },
  input: {
    fontSize: 48,
    fontWeight: '800',
    minWidth: 100,
    maxWidth: '80%',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  expenseText: {
    color: theme.expense,
  },
  incomeText: {
    color: theme.income,
  },
  transferText: {
    color: theme.primary,
  },
});
