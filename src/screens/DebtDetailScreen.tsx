import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Card } from '../components/Card';
import { AmountInput } from '../components/AmountInput';
import { FormScrollView } from '../components/FormScrollView';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import {
  formatCurrency,
  formatDate,
  parseAmount,
  getDateISO,
  roundMoney,
  localeForLanguage, formatPercentage } from '../utils/formatters';
import { useSubmitLock } from '../hooks/useSubmitLock';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';
import { PaymentKind } from '../types';
import { BACK_ICON } from '../utils/platformUI';

type RouteProps = RouteProp<RootStackParamList, 'DebtDetail'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const DebtDetailScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { id } = route.params;

  const debts = useStore((state) => state.debts);
  const deleteDebt = useStore((state) => state.deleteDebt);
  const addPayment = useStore((state) => state.addPayment);
  const settings = useStore((state) => state.settings);

  const [showAddModal, setShowAddModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentKind, setPaymentKind] = useState<PaymentKind>('installment');
  const [note, setNote] = useState('');
  const { run: runSave, locked: saving, release: releaseSave } = useSubmitLock();

  const debt = debts.find((d) => d.id === id);
  const locale = localeForLanguage(settings.language);

  const totalPaid = useMemo(() => {
    if (!debt) return 0;
    return debt.payments.reduce((sum, p) => sum + p.amount, 0);
  }, [debt]);

  const totalInstallments = useMemo(() => {
    if (!debt) return 0;
    return debt.payments
      .filter((p) => p.kind === 'installment')
      .reduce((sum, p) => sum + p.amount, 0);
  }, [debt]);

  const totalExtra = useMemo(() => {
    if (!debt) return 0;
    return debt.payments
      .filter((p) => p.kind === 'extra')
      .reduce((sum, p) => sum + p.amount, 0);
  }, [debt]);

  if (!debt) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={4}
          >
            <Ionicons name={BACK_ICON} size={BACK_ICON === 'chevron-back' ? 28 : 24} color={theme.text} />
          </Pressable>
        </View>
        <View style={styles.notFound}>
          <Text style={styles.notFoundText}>{t('debts.notFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isIOwe = debt.direction === 'iOwe';
  // Redondeado a céntimos: evita que residuos de coma flotante (p. ej. 4 - 1,01 - 2,02)
  // impidan pagar lo pendiente exacto.
  const remaining = roundMoney(Math.max(debt.totalAmount - totalPaid, 0));
  const progressPercent =
    debt.totalAmount > 0 ? Math.min((totalPaid / debt.totalAmount) * 100, 100) : 0;
  const formattedInterest =
    debt.interestRate !== undefined
      ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(
          debt.interestRate / 100
        )
      : '';

  const resetPaymentForm = () => {
    setPaymentAmount('');
    setNote('');
    setPaymentKind('installment');
  };

  const openAddModal = () => {
    releaseSave();
    resetPaymentForm();
    setShowAddModal(true);
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    resetPaymentForm();
    releaseSave();
  };

  const handleDelete = () => {
    Alert.alert(
      t('common.delete'),
      t('debts.deleteConfirm', { name: debt.creditorName }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteDebt(id);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const handleEdit = () => {
    navigation.navigate('AddDebt', { debtId: id });
  };

  const handleAddPayment = () => {
    const parsedAmount = roundMoney(parseAmount(paymentAmount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert(t('common.error'), t('accounts.pleaseEnterValidAmount'));
      return false;
    }

    if (parsedAmount > remaining) {
      Alert.alert(t('common.error'), t('debts.paymentExceedsRemaining'));
      return false;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addPayment(id, {
      amount: parsedAmount,
      date: getDateISO(),
      note: note.trim() || undefined,
      kind: paymentKind,
    });

    setPaymentAmount('');
    setNote('');
    setPaymentKind('installment');
    setShowAddModal(false);

    // Check if debt is fully paid off
    if (parsedAmount >= remaining) {
      Alert.alert(
        t('common.success'),
        isIOwe ? t('debts.congratsPay') : t('debts.congratsCollect')
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={4}
        >
          <Ionicons name={BACK_ICON} size={BACK_ICON === 'chevron-back' ? 28 : 24} color={theme.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{debt.creditorName}</Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={handleEdit}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.edit')}
            hitSlop={4}
          >
            <Ionicons name="create-outline" size={22} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={handleDelete}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.delete')}
            hitSlop={4}
          >
            <Ionicons name="trash-outline" size={24} color={theme.expense} />
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Summary Card */}
        <Card style={styles.summaryCard}>
          {/* Progress Circle */}
          <View style={styles.progressCircleContainer}>
            <View
              style={[
                styles.progressCircle,
                { borderColor: isIOwe ? theme.income : theme.primary },
              ]}
            >
              <Text style={styles.progressPercent}>{formatPercentage(progressPercent, 0, locale)}</Text>
              <Text style={styles.progressLabel}>{t('accounts.paid')}</Text>
            </View>
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>{t('debts.totalAmount')}</Text>
              <Text style={[styles.statValue, { color: theme.expense }]}>
                {formatCurrency(debt.totalAmount, settings.currencySymbol, locale)}
              </Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>{t('accounts.paid')}</Text>
              <Text style={[styles.statValue, { color: theme.income }]}>
                {formatCurrency(totalPaid, settings.currencySymbol, locale)}
              </Text>
            </View>
          </View>

          {/* Breakdown: installments vs extra */}
          {(totalInstallments > 0 || totalExtra > 0) && (
            <View style={styles.breakdownRow}>
              <View style={styles.breakdownItem}>
                <Text style={styles.breakdownLabel}>{t('debts.totalInstallments')}</Text>
                <Text style={styles.breakdownValue}>
                  {formatCurrency(totalInstallments, settings.currencySymbol, locale)}
                </Text>
              </View>
              <View style={styles.breakdownItem}>
                <Text style={styles.breakdownLabel}>{t('debts.totalExtra')}</Text>
                <Text style={styles.breakdownValue}>
                  {formatCurrency(totalExtra, settings.currencySymbol, locale)}
                </Text>
              </View>
            </View>
          )}

          {/* Progress Bar */}
          <View style={styles.progressBarContainer}>
            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${progressPercent}%`,
                    backgroundColor: isIOwe ? theme.income : theme.primary,
                  },
                ]}
              />
            </View>
          </View>

          {/* Remaining */}
          <View style={styles.remainingContainer}>
            <Text style={styles.remainingLabel}>
              {isIOwe ? t('debts.pendingToPay') : t('debts.pendingToCollect')}
            </Text>
            <Text style={styles.remainingValue}>
              {formatCurrency(remaining, settings.currencySymbol, locale)}
            </Text>
          </View>

          {debt.monthlyPayment !== undefined && (
            <Text style={styles.metaText}>
              {t('debts.monthlyPayment')}:{' '}
              {formatCurrency(debt.monthlyPayment, settings.currencySymbol, locale)}
            </Text>
          )}

          {remaining > 0 && (
            <Pressable
              style={[
                styles.paymentButton,
                { backgroundColor: isIOwe ? theme.income : theme.primary },
              ]}
              onPress={openAddModal}
              accessibilityRole="button"
            >
              <Ionicons name="card" size={20} color="white" />
              <Text style={styles.paymentButtonText}>
                {isIOwe ? t('debts.addPayment') : t('debts.registerCollection')}
              </Text>
            </Pressable>
          )}

          {debt.interestRate !== undefined && (
            <Text style={styles.interestRate}>
              {t('debts.interestRate')}: {formattedInterest}
            </Text>
          )}
        </Card>

        {/* Payment History */}
        <Text style={styles.sectionTitle}>
          {isIOwe ? t('debts.paymentHistory') : t('debts.collectionHistory')}
        </Text>
        <Card>
          {debt.payments.length > 0 ? (
            [...debt.payments].reverse().map((payment, index) => (
              <View key={payment.id}>
                <View style={styles.historyRow}>
                  <View style={styles.historyInfo}>
                    <Text style={styles.historyDate}>
                      {formatDate(payment.date, locale)}
                    </Text>
                    <Text style={styles.historyKind}>
                      {payment.kind === 'installment'
                        ? t('debts.installment')
                        : t('debts.extra')}
                    </Text>
                    {payment.note && (
                      <Text style={styles.historyNote}>{payment.note}</Text>
                    )}
                  </View>
                  <Text style={styles.historyAmount}>
                    -{formatCurrency(payment.amount, settings.currencySymbol, locale)}
                  </Text>
                </View>
                {index < debt.payments.length - 1 && (
                  <View style={styles.divider} />
                )}
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>
              {isIOwe ? t('debts.noPayments') : t('debts.noCollections')}
            </Text>
          )}
        </Card>

        {debt.note && (
          <>
            <Text style={[styles.sectionTitle, styles.sectionTitleSpaced]}>{t('debts.notes')}</Text>
            <Card>
              <Text style={styles.noteText}>{debt.note}</Text>
            </Card>
          </>
        )}
      </ScrollView>

      {/* Add Payment Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeAddModal}
      >
        <SafeAreaView style={styles.modalContainer}>
          <FormScrollView>
            <View style={styles.modalHeader}>
              <Pressable onPress={closeAddModal} accessibilityRole="button" hitSlop={12}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Text style={styles.modalTitle}>
                {isIOwe ? t('debts.addPayment') : t('debts.registerCollection')}
              </Text>
              <Pressable
                onPress={() => runSave(handleAddPayment)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityState={{ disabled: saving }}
                hitSlop={12}
              >
                <Text style={[styles.saveText, saving && styles.disabledText]}>
                  {t('common.save')}
                </Text>
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.modalHint}>
                {(isIOwe ? t('debts.pendingToPay') : t('debts.pendingToCollect'))}:{' '}
                {formatCurrency(remaining, settings.currencySymbol, locale)}
              </Text>
              <AmountInput
                value={paymentAmount}
                onChangeText={setPaymentAmount}
                type="expense"
              />

              <Text style={styles.inputLabel}>{t('debts.paymentKind')}</Text>
              <View style={styles.kindRow}>
                <Pressable
                  style={[
                    styles.kindChip,
                    paymentKind === 'installment' && styles.kindChipSelected,
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setPaymentKind('installment');
                  }}
                >
                  <Text
                    style={[
                      styles.kindChipText,
                      paymentKind === 'installment' && styles.kindChipTextSelected,
                    ]}
                  >
                    {t('debts.installment')}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.kindChip,
                    paymentKind === 'extra' && styles.kindChipSelected,
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setPaymentKind('extra');
                  }}
                >
                  <Text
                    style={[
                      styles.kindChipText,
                      paymentKind === 'extra' && styles.kindChipTextSelected,
                    ]}
                  >
                    {t('debts.extra')}
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.inputLabel}>{t('addTransaction.note')}</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder={t('addTransaction.notePlaceholder')}
                placeholderTextColor={theme.textSecondary}
              />
            </ScrollView>
          </FormScrollView>
        </SafeAreaView>
      </Modal>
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
  headerActions: {
    flexDirection: 'row',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  notFound: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notFoundText: {
    color: theme.textSecondary,
    fontSize: 16,
  },
  summaryCard: {
    marginBottom: 24,
    alignItems: 'center',
  },
  progressCircleContainer: {
    marginBottom: 20,
  },
  progressCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: theme.background,
    borderWidth: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressPercent: {
    fontSize: 28,
    fontWeight: '700',
    color: theme.text,
  },
  progressLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    textTransform: 'uppercase',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 16,
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  breakdownItem: {
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 11,
    color: theme.textSecondary,
    textTransform: 'uppercase',
  },
  breakdownValue: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.text,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  progressBarContainer: {
    width: '100%',
    marginBottom: 16,
  },
  progressBar: {
    height: 12,
    backgroundColor: theme.border,
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 6,
  },
  remainingContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  remainingLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    textTransform: 'uppercase',
  },
  remainingValue: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.expense,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  metaText: {
    fontSize: 13,
    color: theme.textSecondary,
    marginBottom: 8,
  },
  paymentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
  },
  paymentButtonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 16,
  },
  interestRate: {
    marginTop: 16,
    fontSize: 13,
    color: theme.textSecondary,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 12,
  },
  sectionTitleSpaced: {
    marginTop: 24,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  historyInfo: {
    flex: 1,
    marginRight: 12,
  },
  historyDate: {
    fontSize: 15,
    color: theme.text,
  },
  historyKind: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  historyNote: {
    fontSize: 13,
    color: theme.textSecondary,
    marginTop: 2,
  },
  historyAmount: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.income,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    backgroundColor: theme.border,
  },
  emptyText: {
    textAlign: 'center',
    color: theme.textSecondary,
    paddingVertical: 24,
  },
  noteText: {
    fontSize: 15,
    color: theme.text,
    lineHeight: 22,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: theme.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  cancelText: {
    fontSize: 16,
    color: theme.textSecondary,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
  },
  saveText: {
    fontSize: 16,
    color: theme.primary,
    fontWeight: '600',
  },
  disabledText: {
    opacity: 0.5,
  },
  modalContent: {
    padding: 20,
    paddingBottom: 32,
  },
  modalHint: {
    textAlign: 'center',
    color: theme.textSecondary,
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.textSecondary,
    marginBottom: 8,
    marginTop: 16,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  kindRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kindChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
  },
  kindChipSelected: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  kindChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
  },
  kindChipTextSelected: {
    color: 'white',
  },
});
