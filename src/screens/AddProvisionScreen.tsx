import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { FormScrollView } from '../components/FormScrollView';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { colors, Theme } from '../theme/colors';
import { parseAmount } from '../utils/formatters';
import { useSubmitLock } from '../hooks/useSubmitLock';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';

type RouteProps = RouteProp<RootStackParamList, 'AddProvision'>;

const ICON_OPTIONS = [
  'cash',
  'briefcase',
  'airplane',
  'car',
  'home',
  'gift',
  'school',
  'medkit',
  'paw',
  'umbrella',
  'construct',
  'ellipsis-horizontal',
] as const;

// Acentos idénticos en claro/oscuro: usamos la paleta estática, no el tema activo.
const COLOR_OPTIONS = [
  colors.categoryColors.casa,
  colors.categoryColors.comida,
  colors.categoryColors.suscripciones,
  colors.categoryColors.ocio,
  colors.categoryColors.otros,
  colors.categoryColors.viajes,
  colors.primary,
  colors.income,
  colors.expense,
  colors.warning,
];

export const AddProvisionScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation();
  const route = useRoute<RouteProps>();
  const preselectedAccountId = route.params?.accountId;

  const bankAccounts = useStore((state) => state.bankAccounts);
  const addProvision = useStore((state) => state.addProvision);

  const activeAccounts = bankAccounts.filter((a) => !a.archived);

  const [name, setName] = useState('');
  const [accountId, setAccountId] = useState<string | undefined>(
    preselectedAccountId ?? activeAccounts[0]?.id
  );
  const [icon, setIcon] = useState<string>(ICON_OPTIONS[0]);
  const [color, setColor] = useState<string>(COLOR_OPTIONS[0]);
  const [targetAmount, setTargetAmount] = useState('');
  const { run, locked } = useSubmitLock();

  const preselectedAccount = preselectedAccountId
    ? bankAccounts.find((a) => a.id === preselectedAccountId)
    : undefined;

  const handleSave = () => {
    if (!name.trim()) {
      Alert.alert(t('common.error'), t('provisions.pleaseEnterName'));
      return false;
    }
    if (!accountId) {
      Alert.alert(t('common.error'), t('provisions.pleaseSelectAccount'));
      return false;
    }

    const parsedTarget = targetAmount.trim() ? parseAmount(targetAmount) : undefined;
    if (parsedTarget !== undefined && (!Number.isFinite(parsedTarget) || parsedTarget <= 0)) {
      Alert.alert(t('common.error'), t('provisions.invalidTarget'));
      return false;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    addProvision({
      accountId,
      name: name.trim(),
      icon,
      color,
      targetAmount: parsedTarget,
      archived: false,
    });

    navigation.goBack();
  };

  const canSave = !!name.trim() && !!accountId;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.closeButton}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={4}
        >
          <Ionicons name="close" size={28} color={theme.text} />
        </Pressable>
        <Text style={styles.title}>{t('provisions.addProvision')}</Text>
        <View style={styles.closeButton} />
      </View>

      <FormScrollView>
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Name */}
        <Text style={styles.label}>{t('provisions.name')}</Text>
        <TextInput
          style={styles.textInput}
          value={name}
          onChangeText={setName}
          placeholder={t('provisions.namePlaceholder')}
          placeholderTextColor={theme.textSecondary}
          autoFocus
        />

        {/* Account */}
        <Text style={styles.label}>{t('provisions.account')}</Text>
        {preselectedAccount ? (
          <View style={[styles.chip, styles.chipSelected, styles.chipFixed]}>
            <Text style={[styles.chipText, styles.chipTextSelected]}>
              {preselectedAccount.name}
            </Text>
          </View>
        ) : (
          <View style={styles.chipRow}>
            {activeAccounts.map((account) => (
              <Pressable
                key={account.id}
                style={[styles.chip, accountId === account.id && styles.chipSelected]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setAccountId(account.id);
                }}
              >
                <Text
                  style={[
                    styles.chipText,
                    accountId === account.id && styles.chipTextSelected,
                  ]}
                >
                  {account.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Icon */}
        <Text style={styles.label}>{t('provisions.icon')}</Text>
        <View style={styles.iconGrid}>
          {ICON_OPTIONS.map((iconName, index) => (
            <Pressable
              key={iconName}
              accessibilityRole="button"
              accessibilityLabel={`${t('provisions.icon')} ${index + 1}`}
              accessibilityState={{ selected: icon === iconName }}
              style={[
                styles.iconSwatch,
                icon === iconName && { borderColor: color, backgroundColor: color + '22' },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setIcon(iconName);
              }}
            >
              <Ionicons
                name={iconName as keyof typeof Ionicons.glyphMap}
                size={22}
                color={icon === iconName ? color : theme.textSecondary}
              />
            </Pressable>
          ))}
        </View>

        {/* Color */}
        <Text style={styles.label}>{t('provisions.color')}</Text>
        <View style={styles.colorGrid}>
          {COLOR_OPTIONS.map((colorOption, index) => (
            <Pressable
              key={colorOption}
              accessibilityRole="button"
              accessibilityLabel={`${t('provisions.color')} ${index + 1}`}
              accessibilityState={{ selected: color === colorOption }}
              hitSlop={4}
              style={[
                styles.colorSwatch,
                { backgroundColor: colorOption },
                color === colorOption && styles.colorSwatchSelected,
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setColor(colorOption);
              }}
            >
              {color === colorOption && (
                <Ionicons name="checkmark" size={18} color="white" />
              )}
            </Pressable>
          ))}
        </View>

        {/* Target Amount */}
        <Text style={styles.label}>{t('provisions.target')}</Text>
        <TextInput
          style={styles.textInput}
          value={targetAmount}
          onChangeText={setTargetAmount}
          placeholder={t('provisions.targetPlaceholder')}
          placeholderTextColor={theme.textSecondary}
          keyboardType="decimal-pad"
        />
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          style={[styles.saveButton, (!canSave || locked) && styles.disabledButton]}
          onPress={() => run(handleSave)}
          disabled={!canSave || locked}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave || locked }}
        >
          <Text style={styles.saveButtonText}>{t('common.save')}</Text>
        </Pressable>
      </View>
      </FormScrollView>
    </SafeAreaView>
  );
};

const makeStyles = (theme: Theme) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.textSecondary,
    marginBottom: 8,
    marginTop: 16,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  textInput: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipFixed: {
    alignSelf: 'flex-start',
  },
  chipSelected: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
  },
  chipTextSelected: {
    color: 'white',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  iconSwatch: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorSwatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSwatchSelected: {
    borderColor: theme.text,
  },
  footer: {
    padding: 20,
    paddingBottom: 34,
    backgroundColor: theme.background,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  saveButton: {
    backgroundColor: theme.primary,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
});
