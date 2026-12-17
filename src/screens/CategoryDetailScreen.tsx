import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Card } from '../components/Card';
import { TransactionItem } from '../components/TransactionItem';
import { useStore } from '../store/useStore';
import { useTransactions } from '../hooks/useTransactions';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import { ChartPeriod, Transaction } from '../types';
import { RootStackParamList } from '../navigation/types';
import {
  computeMonthlyAverage,
  computeMonthlyTotals,
  filterCategoryExpenses,
  MonthlyTotal,
} from '../utils/categoryTrend';
import { formatPeriodLabel, getPeriodRange, shiftPeriod } from '../utils/periods';
import {
  formatCurrency,
  formatPercentage,
  getMonthName,
  localeForLanguage,
} from '../utils/formatters';
import { BACK_ICON } from '../utils/platformUI';
import { t } from '../locales/i18n';

const BAR_AREA_HEIGHT = 120;

const sumAmounts = (items: Transaction[]): number => items.reduce((sum, tx) => sum + tx.amount, 0);

/** Movimientos de una categoría en un período y su evolución mes a mes. */
export const CategoryDetailScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'CategoryDetail'>>();

  const settings = useStore((state) => state.settings);
  const category = useStore((state) => state.categories.find((c) => c.id === params.categoryId));
  const { transactions, myTransactions } = useTransactions();
  const locale = localeForLanguage(settings.language);
  const money = (value: number) => formatCurrency(value, settings.currencySymbol, locale);

  const [period, setPeriod] = useState<ChartPeriod>(params.period);
  const [anchor, setAnchor] = useState(() => new Date(params.anchor));

  // Importes ya reducidos a la parte del usuario en cuentas compartidas.
  const expenses = useMemo(
    () => filterCategoryExpenses(myTransactions, params.categoryId, params.scope),
    [myTransactions, params.categoryId, params.scope]
  );
  const months = useMemo(() => computeMonthlyTotals(expenses, anchor), [expenses, anchor]);
  const average = useMemo(() => computeMonthlyAverage(months), [months]);

  const range = useMemo(() => getPeriodRange(period, anchor), [period, anchor]);
  const inPeriod = useMemo(() => {
    const within = (start: Date, end: Date) =>
      expenses.filter((tx) => {
        const date = new Date(tx.date);
        return date >= start && date <= end;
      });
    const previous = getPeriodRange(period, shiftPeriod(period, anchor, -1));
    return {
      current: within(range.start, range.end),
      previousTotal: sumAmounts(within(previous.start, previous.end)),
    };
  }, [expenses, range, period, anchor]);

  // La lista usa los movimientos originales: TransactionItem ya calcula la parte del usuario.
  const listItems = useMemo(() => {
    const ids = new Set(inPeriod.current.map((tx) => tx.id));
    return transactions
      .filter((tx) => ids.has(tx.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, inPeriod]);

  const total = sumAmounts(inPeriod.current);
  const diff = total - inPeriod.previousTotal;
  const isCurrentPeriod = range.end.getTime() >= Date.now();

  const title = category
    ? settings.language === 'en'
      ? category.nameEn || category.name
      : category.name
    : t('transactions.noCategory');
  const color = category?.color ?? theme.textSecondary;

  const movePeriod = (delta: number) => {
    Haptics.selectionAsync();
    setAnchor((prev) => shiftPeriod(period, prev, delta));
  };

  const selectMonth = (month: MonthlyTotal) => {
    Haptics.selectionAsync();
    setPeriod('month');
    setAnchor(new Date(month.year, month.month - 1, 1));
  };

  const isMonthSelected = (month: MonthlyTotal): boolean => {
    const start = new Date(month.year, month.month - 1, 1);
    const end = new Date(month.year, month.month, 0, 23, 59, 59, 999);
    return start <= range.end && end >= range.start;
  };

  const maxTotal = Math.max(...months.map((m) => m.total), 1);

  const header = (
    <>
      <View style={styles.stepper}>
        <Pressable
          hitSlop={12}
          onPress={() => movePeriod(-1)}
          style={styles.stepperChevron}
          accessibilityRole="button"
          accessibilityLabel={t('charts.previousPeriod')}
        >
          <Ionicons name="chevron-back" size={20} color={theme.text} />
        </Pressable>
        <Text style={styles.stepperLabel} numberOfLines={1}>
          {formatPeriodLabel(period, anchor, locale)}
        </Text>
        <Pressable
          hitSlop={12}
          onPress={() => movePeriod(1)}
          disabled={isCurrentPeriod}
          style={styles.stepperChevron}
          accessibilityRole="button"
          accessibilityState={{ disabled: isCurrentPeriod }}
          accessibilityLabel={t('charts.nextPeriod')}
        >
          <Ionicons
            name="chevron-forward"
            size={20}
            color={isCurrentPeriod ? theme.border : theme.text}
          />
        </Pressable>
      </View>

      <Card style={styles.card}>
        <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
          {money(total)}
        </Text>
        {inPeriod.previousTotal > 0 && (
          <Text style={styles.comparison}>
            <Text style={{ color: diff > 0 ? theme.expense : theme.income }}>
              {diff > 0 ? '+' : ''}
              {money(diff)} ({diff > 0 ? '+' : ''}
              {formatPercentage((diff / inPeriod.previousTotal) * 100, 0, locale)})
            </Text>{' '}
            {t('categoryDetail.vsPrevious')}
          </Text>
        )}
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>{t('categoryDetail.monthlyTrend')}</Text>
        <View style={styles.bars}>
          {months.map((month) => {
            const selected = isMonthSelected(month);
            return (
              <Pressable
                key={`${month.year}-${month.month}`}
                style={styles.barColumn}
                onPress={() => selectMonth(month)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${getMonthName(month.month, locale)} ${month.year}: ${money(month.total)}`}
              >
                <Text
                  style={[styles.barValue, selected && styles.barTextSelected]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                >
                  {month.total > 0
                    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(month.total)
                    : ''}
                </Text>
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max((month.total / maxTotal) * BAR_AREA_HEIGHT, 2),
                      backgroundColor: month.total > 0 ? color : theme.border,
                      opacity: selected ? 1 : 0.4,
                    },
                  ]}
                />
                <Text
                  style={[styles.barLabel, selected && styles.barTextSelected]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                >
                  {getMonthName(month.month, locale, 'short').replace('.', '')}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {average !== undefined && (
          <Text style={styles.average}>
            {t('categoryDetail.monthlyAverage', { amount: money(average) })}
          </Text>
        )}
      </Card>

      <Text style={styles.sectionTitle}>
        {t('categoryDetail.transactions', { count: listItems.length })}
      </Text>
    </>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Ionicons
            name={BACK_ICON}
            size={BACK_ICON === 'chevron-back' ? 28 : 24}
            color={theme.text}
          />
        </Pressable>
        <View style={styles.headerTitleRow}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <View style={styles.backButton} />
      </View>

      <FlatList
        data={listItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TransactionItem
            transaction={item}
            onPress={() => navigation.navigate('TransactionDetail', { id: item.id })}
          />
        )}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={<Text style={styles.empty}>{t('charts.noData')}</Text>}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
};

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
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
    backButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
      gap: 8,
    },
    dot: {
      width: 12,
      height: 12,
      borderRadius: 6,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.text,
      flexShrink: 1,
    },
    content: {
      padding: 20,
      paddingBottom: 48,
    },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    stepperChevron: {
      width: 28,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      marginHorizontal: 8,
    },
    card: {
      marginBottom: 20,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 16,
    },
    total: {
      fontSize: 32,
      fontWeight: '800',
      color: theme.expense,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
    comparison: {
      fontSize: 14,
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: 4,
      fontVariant: ['tabular-nums'],
    },
    bars: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 4,
    },
    barColumn: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-end',
      minHeight: BAR_AREA_HEIGHT + 40,
    },
    bar: {
      width: '70%',
      maxWidth: 32,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
    },
    barValue: {
      fontSize: 11,
      color: theme.textSecondary,
      marginBottom: 4,
      fontVariant: ['tabular-nums'],
    },
    barLabel: {
      fontSize: 11,
      color: theme.textSecondary,
      marginTop: 6,
    },
    barTextSelected: {
      color: theme.text,
      fontWeight: '700',
    },
    average: {
      fontSize: 13,
      color: theme.textSecondary,
      marginTop: 12,
      fontVariant: ['tabular-nums'],
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.text,
      marginBottom: 8,
    },
    separator: {
      height: 1,
      backgroundColor: theme.border,
    },
    empty: {
      textAlign: 'center',
      color: theme.textSecondary,
      paddingVertical: 40,
    },
  });
