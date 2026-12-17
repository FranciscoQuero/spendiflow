import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../components/Card';
import { TintedIcon } from '../components/TintedIcon';
import { Badge } from '../components/Badge';
import { EmptyState } from '../components/EmptyState';
import { useStore } from '../store/useStore';
import {
  getAccountBalance,
  getMyAvailableBalance,
  getMyShareBalance,
  getProvisionBalance,
} from '../hooks/useAccounts';
import {
  computeInvestmentReturn,
  getInvestmentDisplayValue,
  getTotalContributed,
  hasInvestmentValue,
} from '../utils/investments';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import { formatCurrency, formatDate, formatPercentage } from '../utils/formatters';
import { investmentTypeI18nKey } from '../utils/investmentTypes';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';
import { BankAccount, Debt, Provision } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const roleLabel = (role: string): string => {
  switch (role) {
    case 'personal':
      return t('accounts.roleOptions.personal');
    case 'business':
      return t('accounts.roleOptions.business');
    case 'shared':
      return t('accounts.roleOptions.shared');
    case 'savings':
      return t('accounts.roleOptions.savings');
    case 'cash':
      return t('accounts.roleOptions.cash');
    default:
      return t('accounts.roleOptions.other');
  }
};

const accountIconName = (role: string): keyof typeof Ionicons.glyphMap =>
  role === 'cash' ? 'cash-outline' : 'wallet';

export const AccountsScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation<NavigationProp>();
  const bankAccounts = useStore((state) => state.bankAccounts);
  const provisions = useStore((state) => state.provisions);
  const transactions = useStore((state) => state.transactions);
  const investments = useStore((state) => state.investments);
  const debts = useStore((state) => state.debts);
  const settings = useStore((state) => state.settings);
  const locale = settings.language === 'es' ? 'es-ES' : 'en-US';

  const [showArchived, setShowArchived] = useState(false);
  const isEmpty = bankAccounts.length === 0 && investments.length === 0 && debts.length === 0;

  const activeAccounts = useMemo(
    () => bankAccounts.filter((a) => !a.archived),
    [bankAccounts]
  );
  const archivedAccounts = useMemo(
    () => bankAccounts.filter((a) => a.archived),
    [bankAccounts]
  );

  const totalBankBalance = useMemo(() => {
    return activeAccounts.reduce((sum, account) => sum + getMyShareBalance(account, transactions), 0);
  }, [activeAccounts, transactions]);

  // Valor actual agregado de la cartera; si una inversión concreta no tiene
  // valor registrado, cae en lo aportado (ver getInvestmentDisplayValue).
  const totalInvested = useMemo(() => {
    return investments.reduce((sum, inv) => sum + getInvestmentDisplayValue(inv), 0);
  }, [investments]);

  const iOweDebts = useMemo(() => debts.filter((d) => d.direction === 'iOwe'), [debts]);
  const owedToMeDebts = useMemo(
    () => debts.filter((d) => d.direction === 'owedToMe'),
    [debts]
  );

  const totalDebt = useMemo(() => {
    return iOweDebts.reduce((sum, debt) => {
      const paid = debt.payments.reduce((s, p) => s + p.amount, 0);
      return sum + Math.max(debt.totalAmount - paid, 0);
    }, 0);
  }, [iOweDebts]);

  const totalOwedToMe = useMemo(() => {
    return owedToMeDebts.reduce((sum, debt) => {
      const paid = debt.payments.reduce((s, p) => s + p.amount, 0);
      return sum + Math.max(debt.totalAmount - paid, 0);
    }, 0);
  }, [owedToMeDebts]);

  const provisionsByAccount = (accountId: string): Provision[] =>
    provisions.filter((p) => p.accountId === accountId && !p.archived);

  const renderBankAccount = (account: BankAccount) => {
    const balance = getAccountBalance(account, transactions);
    const available = getMyAvailableBalance(account, provisions, transactions);
    const myShare = getMyShareBalance(account, transactions);
    const isShared = account.ownershipShare < 1;
    const accountProvisions = provisionsByAccount(account.id);
    const lastEntry = [...account.balanceHistory].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    )[0];
    const hasFloorOrProvisions = (account.floor ?? 0) > 0 || accountProvisions.length > 0;

    return (
      <Card
        key={account.id}
        style={styles.itemCard}
        pressable
        onPress={() => navigation.navigate('AccountDetail', { id: account.id })}
      >
        <View style={styles.itemHeader}>
          <TintedIcon name={accountIconName(account.role)} color={theme.primary} />
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{account.name}</Text>
            <Text style={styles.itemSubtitle}>{account.bankName}</Text>
          </View>
          <Badge label={roleLabel(account.role)} color={theme.primary} />
        </View>
        <View style={styles.itemFooter}>
          <Text style={styles.balanceLabel}>
            {isShared
              ? t('accounts.mySharePercent', { percent: Math.round(account.ownershipShare * 100) })
              : t('accounts.balance')}
          </Text>
          <Text style={styles.balanceValue}>
            {formatCurrency(myShare, settings.currencySymbol, locale)}
          </Text>
          {hasFloorOrProvisions && (
            <Text style={styles.secondaryText}>
              {t('accounts.available')}: {formatCurrency(available, settings.currencySymbol, locale)}
            </Text>
          )}
          {isShared && (
            <Text style={styles.secondaryText}>
              {t('accounts.totalAccountBalance')}: {formatCurrency(balance, settings.currencySymbol, locale)}
            </Text>
          )}
          {lastEntry && (
            <Text style={styles.lastUpdate}>
              {t('accounts.lastDeclared')}: {formatDate(lastEntry.date, locale)}
            </Text>
          )}
        </View>

        {/* Provision chips */}
        <View style={styles.provisionChipRow}>
          {accountProvisions.map((provision) => (
            <Pressable
              key={provision.id}
              style={[styles.provisionChip, { borderColor: provision.color }]}
              onPress={() =>
                navigation.navigate('ProvisionDetail', { provisionId: provision.id })
              }
              accessibilityRole="button"
            >
              <Ionicons
                name={provision.icon as keyof typeof Ionicons.glyphMap}
                size={12}
                color={provision.color}
              />
              <Text style={styles.provisionChipText} numberOfLines={1}>
                {provision.name}
              </Text>
              <Text style={[styles.provisionChipBalance, { color: provision.color }]}>
                {formatCurrency(getProvisionBalance(provision), settings.currencySymbol, locale)}
              </Text>
            </Pressable>
          ))}
          <Pressable
            style={styles.provisionAddChip}
            onPress={() => navigation.navigate('AddProvision', { accountId: account.id })}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('accounts.addProvision')}
          >
            <Ionicons name="add" size={14} color={theme.primary} />
          </Pressable>
        </View>
      </Card>
    );
  };

  const renderInvestment = (investment: typeof investments[0]) => {
    // Jerarquía: el dato principal es el valor actual; si todavía no se ha
    // registrado ninguno, cae en lo aportado (con su propia etiqueta, para
    // no hacer pasar una aportación por una valoración de mercado).
    const totalContributed = getTotalContributed(investment);
    const hasValue = hasInvestmentValue(investment);
    const displayValue = getInvestmentDisplayValue(investment);
    const { gain, percent } = computeInvestmentReturn(
      totalContributed,
      hasValue ? displayValue : undefined
    );
    // Solo tiene sentido mostrar un beneficio cuando hay tanto un valor de
    // mercado como aportaciones con las que compararlo.
    const showGain = hasValue && totalContributed > 0 && gain !== null;
    const gainColor = (gain ?? 0) >= 0 ? theme.income : theme.expense;

    return (
      <Card
        key={investment.id}
        style={styles.itemCard}
        pressable
        onPress={() => navigation.navigate('InvestmentDetail', { id: investment.id })}
      >
        <View style={styles.itemHeader}>
          <TintedIcon name="trending-up" color={theme.income} />
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{investment.name}</Text>
            <Text style={styles.itemSubtitle}>{t(investmentTypeI18nKey(investment.type))}</Text>
          </View>
        </View>
        <View style={styles.itemFooter}>
          <Text style={styles.balanceLabel}>
            {hasValue ? t('accounts.currentValue') : t('accounts.totalContributed')}
          </Text>
          <Text style={[styles.balanceValue, { color: hasValue ? theme.primary : theme.income }]}>
            {formatCurrency(displayValue, settings.currencySymbol, locale)}
          </Text>
          {showGain && gain !== null && (
            <Text style={styles.lastUpdate}>
              {t('accounts.totalContributed')} {formatCurrency(totalContributed, settings.currencySymbol, locale)}
              {'  ·  '}
              {t('accounts.gain')}{' '}
              <Text style={[styles.gainInline, { color: gainColor }]}>
                {gain >= 0 ? '+' : ''}
                {formatCurrency(gain, settings.currencySymbol, locale)}
                {percent !== null &&
                  ` (${percent >= 0 ? '+' : ''}${formatPercentage(percent, 1, locale)})`}
              </Text>
            </Text>
          )}
        </View>
      </Card>
    );
  };

  const renderDebt = (debt: Debt, variant: 'iOwe' | 'owedToMe') => {
    const paid = debt.payments.reduce((s, p) => s + p.amount, 0);
    const remaining = Math.max(debt.totalAmount - paid, 0);
    const progress = debt.totalAmount > 0 ? (paid / debt.totalAmount) * 100 : 0;
    const accentColor = variant === 'iOwe' ? theme.expense : theme.income;

    return (
      <Card
        key={debt.id}
        style={styles.itemCard}
        pressable
        onPress={() => navigation.navigate('DebtDetail', { id: debt.id })}
      >
        <View style={styles.itemHeader}>
          <TintedIcon name="card" color={accentColor} />
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{debt.creditorName}</Text>
            <Text style={styles.itemSubtitle}>
              {formatCurrency(debt.totalAmount, settings.currencySymbol, locale)} {t('accounts.totalDebt').toLowerCase()}
            </Text>
          </View>
        </View>
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(Math.max(progress, 0), 100)}%`, backgroundColor: accentColor },
              ]}
            />
          </View>
          <View style={styles.progressLabels}>
            <Text style={styles.progressText}>
              {t('accounts.paid')}: {formatCurrency(paid, settings.currencySymbol, locale)}
            </Text>
            <Text
              style={[
                styles.progressText,
                variant === 'owedToMe' && { color: theme.income, fontWeight: '600' },
              ]}
            >
              {variant === 'iOwe' ? t('accounts.remaining') : t('debts.pendingToCollect')}:{' '}
              {variant === 'owedToMe' && remaining > 0 ? '+' : ''}
              {formatCurrency(remaining, settings.currencySymbol, locale)}
            </Text>
          </View>
        </View>
      </Card>
    );
  };

  const SectionHeader = ({
    title,
    onAdd,
    addLabel,
  }: {
    title: string;
    onAdd: () => void;
    addLabel: string;
  }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Pressable
        style={styles.addButton}
        onPress={onAdd}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={addLabel}
      >
        <Ionicons name="add-circle" size={28} color={theme.primary} />
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {t('accounts.title')}
            </Text>
            {!isEmpty && (
              <Pressable
                style={styles.monthCloseButton}
                onPress={() => navigation.navigate('MonthClose')}
                accessibilityRole="button"
              >
                <Ionicons name="checkmark-done-circle-outline" size={18} color={theme.primary} />
                <Text style={styles.monthCloseButtonText}>{t('monthClose.entryPoint')}</Text>
              </Pressable>
            )}
          </View>
        </View>

        {isEmpty ? (
          <EmptyState
            icon="wallet-outline"
            title={t('empty.accountsTitle')}
            message={t('empty.accountsMessage')}
            primaryAction={{
              label: t('accounts.addAccount'),
              icon: 'add',
              onPress: () => navigation.navigate('AddAccount'),
            }}
            secondaryActions={[
              { label: t('accounts.addInvestment'), onPress: () => navigation.navigate('AddInvestment') },
              { label: t('accounts.addDebt'), onPress: () => navigation.navigate('AddDebt') },
            ]}
          />
        ) : (
        <>
          {/* Summary Cards */}
          <View style={styles.summaryRow}>
            <Card style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('accounts.totalBalance')}</Text>
              <Text style={[styles.summaryValue, { color: theme.primary }]}>
                {formatCurrency(totalBankBalance, settings.currencySymbol, locale)}
              </Text>
            </Card>
            <Card style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('accounts.investments')}</Text>
              <Text style={[styles.summaryValue, { color: theme.income }]}>
                {formatCurrency(totalInvested, settings.currencySymbol, locale)}
              </Text>
            </Card>
          </View>

          <View style={styles.summaryRow}>
            {totalDebt > 0 && (
              <Card style={[styles.summaryCard, !(totalOwedToMe > 0) && styles.fullWidthCard]}>
                <Text style={styles.summaryLabel}>{t('accounts.totalDebt')}</Text>
                <Text style={[styles.summaryValue, { color: theme.expense }]}>
                  -{formatCurrency(totalDebt, settings.currencySymbol, locale)}
                </Text>
              </Card>
            )}
            {totalOwedToMe > 0 && (
              <Card style={[styles.summaryCard, !(totalDebt > 0) && styles.fullWidthCard]}>
                <Text style={styles.summaryLabel}>{t('accounts.owedToMe')}</Text>
                <Text style={[styles.summaryValue, { color: theme.income }]}>
                  +{formatCurrency(totalOwedToMe, settings.currencySymbol, locale)}
                </Text>
              </Card>
            )}
          </View>

          {/* Bank Accounts Section */}
          <SectionHeader
            title={t('accounts.bankAccounts')}
            onAdd={() => navigation.navigate('AddAccount')}
            addLabel={t('accounts.addAccount')}
          />
          {activeAccounts.length > 0 ? (
            activeAccounts.map(renderBankAccount)
          ) : (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyText}>{t('accounts.noAccounts')}</Text>
            </Card>
          )}

          {/* Investments Section */}
          <SectionHeader
            title={t('accounts.investments')}
            onAdd={() => navigation.navigate('AddInvestment')}
            addLabel={t('accounts.addInvestment')}
          />
          {investments.length > 0 ? (
            investments.map(renderInvestment)
          ) : (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyText}>{t('accounts.noInvestments')}</Text>
            </Card>
          )}

          {/* Debts Section */}
          <SectionHeader
            title={t('accounts.debts')}
            onAdd={() => navigation.navigate('AddDebt')}
            addLabel={t('accounts.addDebt')}
          />
          {iOweDebts.length > 0 ? (
            iOweDebts.map((debt) => renderDebt(debt, 'iOwe'))
          ) : (
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyText}>{t('accounts.noDebts')}</Text>
            </Card>
          )}

          {owedToMeDebts.length > 0 && (
            <>
              <Text style={styles.subsectionTitle}>{t('accounts.owedToMe')}</Text>
              {owedToMeDebts.map((debt) => renderDebt(debt, 'owedToMe'))}
            </>
          )}

          {/* Archived Accounts */}
          {archivedAccounts.length > 0 && (
            <View style={styles.archivedSection}>
              <Pressable
                style={styles.archivedHeader}
                onPress={() => setShowArchived((prev) => !prev)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showArchived }}
              >
                <Text style={styles.sectionTitle}>
                  {t('accounts.archivedSection')} ({archivedAccounts.length})
                </Text>
                <Ionicons
                  name={showArchived ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={theme.textSecondary}
                />
              </Pressable>
              {showArchived && archivedAccounts.map(renderBankAccount)}
            </View>
          )}
        </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const makeStyles = (theme: Theme) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.background,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flex: 1,
    marginRight: 12,
    fontSize: 28,
    fontWeight: '700',
    color: theme.text,
  },
  monthCloseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.card,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  monthCloseButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.primary,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    alignItems: 'center',
  },
  fullWidthCard: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
  },
  subsectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.income,
    marginTop: 4,
    marginBottom: 8,
  },
  addButton: {
    padding: 4,
  },
  itemCard: {
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  itemInfo: {
    marginLeft: 12,
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
  },
  itemSubtitle: {
    fontSize: 13,
    color: theme.textSecondary,
    marginTop: 2,
  },
  itemFooter: {},
  balanceLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    textTransform: 'uppercase',
  },
  balanceValue: {
    fontSize: 22,
    fontWeight: '700',
    color: theme.primary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  secondaryText: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 4,
  },
  lastUpdate: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 4,
  },
  gainInline: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  provisionChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  provisionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 5,
    maxWidth: 160,
  },
  provisionChipText: {
    fontSize: 11,
    color: theme.text,
    fontWeight: '500',
    maxWidth: 70,
  },
  provisionChipBalance: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  provisionAddChip: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressContainer: {
    marginTop: 4,
  },
  progressBar: {
    height: 8,
    backgroundColor: theme.border,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  progressText: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  emptyCard: {
    marginBottom: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: theme.textSecondary,
    paddingVertical: 16,
  },
  archivedSection: {
    marginTop: 16,
  },
  archivedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 4,
  },
});
