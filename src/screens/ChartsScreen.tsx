import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PieChart, BarChart, LineChart } from 'react-native-chart-kit';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { SegmentedControl } from '../components/SegmentedControl';
import { OptionSheet, OptionSheetOption } from '../components/OptionSheet';
import { useTransactions } from '../hooks/useTransactions';
import { useAccounts } from '../hooks/useAccounts';
import { useStore } from '../store/useStore';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme/useTheme';
import { Theme, hexToRgba } from '../theme/colors';
import {
  formatCurrency,
  formatPercentage,
  isCurrencySymbolFirst,
  getMonthName,
  fromLocalDateKey,
  toLocalDateKey,
} from '../utils/formatters';
import { computeMonthlyNetWorthSeries } from '../utils/netWorthHistory';
import { getPeriodRange, shiftPeriod, formatPeriodLabel } from '../utils/periods';
import { CategoryTotal, ChartPeriod, TransactionScope } from '../types';
import { t } from '../locales/i18n';

/** Por encima de este número de barras no se pintan los valores encima (se solapan). */
const MAX_BARS_WITH_VALUES = 7;

interface TrendBucket {
  label: string;
  total: number;
}

/** Lunes (inicio de semana) del día local dado. */
const startOfWeekLocal = (date: Date): Date => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

/**
 * Agrupa los totales diarios (claves 'YYYY-MM-DD' locales) en barras según el
 * período: semana → por día, mes → por semana, trimestre y año → por mes.
 * Se generan todas las barras del período (con 0 si no hubo gasto) hasta hoy.
 */
const buildTrendBuckets = (
  dailyTotals: { date: string; total: number }[],
  period: ChartPeriod,
  anchor: Date,
  locale: string
): TrendBucket[] => {
  const { start, end } = getPeriodRange(period, anchor);
  const now = new Date();
  const limit = end.getTime() < now.getTime() ? end : now;

  const keys: string[] = [];
  const labels: Record<string, string> = {};
  const totals: Record<string, number> = {};

  const bucketKeyOf = (date: Date): string => {
    if (period === 'week') return toLocalDateKey(date);
    if (period === 'month') return toLocalDateKey(startOfWeekLocal(date));
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  };

  // Recorre el período en el paso que toque para crear las barras vacías.
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12, 0, 0, 0);
  while (cursor.getTime() <= limit.getTime() || keys.length === 0) {
    const key = bucketKeyOf(cursor);
    if (!(key in totals)) {
      keys.push(key);
      totals[key] = 0;
      if (period === 'week') {
        labels[key] = cursor.toLocaleDateString(locale, { weekday: 'short' });
      } else if (period === 'month') {
        // Etiqueta = primer día de la semana dentro del mes.
        labels[key] = cursor.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });
      } else {
        labels[key] = getMonthName(cursor.getMonth() + 1, locale, 'short').replace('.', '');
      }
    }
    if (period === 'quarter' || period === 'year') {
      cursor.setMonth(cursor.getMonth() + 1, 1);
    } else {
      cursor.setDate(cursor.getDate() + 1);
    }
    if (cursor.getTime() > end.getTime()) break;
  }

  dailyTotals.forEach(({ date, total }) => {
    const key = bucketKeyOf(fromLocalDateKey(date));
    if (key in totals) totals[key] += total;
  });

  return keys.map((key) => ({ label: labels[key], total: totals[key] }));
};

type ChartsView = 'flow' | 'netWorth';

/** Sentinela usado en la sheet de ámbito para representar "sin filtro" (Todos). */
type ScopeOptionValue = TransactionScope | 'all';

const PERIOD_OPTIONS: { value: ChartPeriod; labelKey: 'charts.week' | 'charts.month' | 'charts.quarter' | 'charts.year' }[] = [
  { value: 'week', labelKey: 'charts.week' },
  { value: 'month', labelKey: 'charts.month' },
  { value: 'quarter', labelKey: 'charts.quarter' },
  { value: 'year', labelKey: 'charts.year' },
];

const SCOPE_OPTIONS: { value: ScopeOptionValue; labelKey: 'charts.scopeAll' | 'charts.scopePersonal' | 'charts.scopeBusiness'; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'all', labelKey: 'charts.scopeAll', icon: 'apps-outline' },
  { value: 'personal', labelKey: 'charts.scopePersonal', icon: 'person-outline' },
  { value: 'business', labelKey: 'charts.scopeBusiness', icon: 'briefcase-outline' },
];

const formatMonthLabel = (year: number, month: number, locale: string): string => {
  const name = getMonthName(month, locale, 'long');
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
};

export const ChartsScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { width: windowWidth } = useWindowDimensions();
  const CHART_WIDTH = windowWidth - 40;

  const [view, setView] = useState<ChartsView>('flow');
  const [period, setPeriod] = useState<ChartPeriod>('month');
  // Ancla del período mostrado: cualquier fecha dentro del período activo.
  // Por defecto, hoy (el período actual).
  const [anchor, setAnchor] = useState<Date>(() => new Date());
  const [scopeFilter, setScopeFilter] = useState<TransactionScope | undefined>(undefined);
  const [granularitySheetOpen, setGranularitySheetOpen] = useState(false);
  const [scopeSheetOpen, setScopeSheetOpen] = useState(false);
  const settings = useStore((state) => state.settings);
  const { getPeriodSummary, getDailyTotals } = useTransactions();
  const { bankAccounts, investments, debts } = useAccounts();

  const locale = settings.language === 'es' ? 'es-ES' : 'en-US';
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const hasTransactions = useStore((state) => state.transactions.length > 0);
  const hasAnyData =
    hasTransactions || bankAccounts.length > 0 || investments.length > 0 || debts.length > 0;

  const periodLabel = useMemo(
    () => formatPeriodLabel(period, anchor, locale),
    [period, anchor, locale]
  );

  // El chevron "siguiente" se deshabilita cuando el período mostrado ya es
  // el actual: no se navega al futuro.
  const isCurrentPeriod = useMemo(
    () =>
      getPeriodRange(period, anchor).start.getTime() ===
      getPeriodRange(period, new Date()).start.getTime(),
    [period, anchor]
  );

  const goToPreviousPeriod = () => {
    Haptics.selectionAsync();
    setAnchor((prev) => shiftPeriod(period, prev, -1));
  };

  const goToNextPeriod = () => {
    if (isCurrentPeriod) return;
    Haptics.selectionAsync();
    setAnchor((prev) => shiftPeriod(period, prev, 1));
  };

  const handleGranularityChange = (value: ChartPeriod) => {
    setPeriod(value);
    // Al cambiar la granularidad, el ancla vuelve al período actual.
    setAnchor(new Date());
  };

  const handleScopeChange = (value: ScopeOptionValue) => {
    setScopeFilter(value === 'all' ? undefined : value);
  };

  // Listas pequeñas y baratas de recomputar: sin useMemo para no tener que
  // forzar `settings.language` como dependencia artificial de `t()`.
  const granularityOptions: OptionSheetOption<ChartPeriod>[] = PERIOD_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }));

  const scopeOptions: OptionSheetOption<ScopeOptionValue>[] = SCOPE_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
    icon: option.icon,
  }));

  const currentGranularityLabel = t(PERIOD_OPTIONS.find((o) => o.value === period)?.labelKey ?? 'charts.month');

  const summary = useMemo(
    () => getPeriodSummary(period, anchor, scopeFilter),
    [period, anchor, scopeFilter, getPeriodSummary]
  );
  const dailyTotals = useMemo(
    () => getDailyTotals(period, 'expense', scopeFilter, anchor),
    [period, anchor, scopeFilter, getDailyTotals]
  );

  // Nombre de categoría en el idioma activo; vacío = categoría borrada.
  const getCategoryLabel = (cat: CategoryTotal): string => {
    if (!cat.categoryName) return t('transactions.noCategory');
    return settings.language === 'en' ? cat.categoryNameEn || cat.categoryName : cat.categoryName;
  };

  const pieData = useMemo(() => {
    if (summary.byCategory.length === 0) {
      return [{ name: t('charts.noData'), population: 1, color: theme.textSecondary, legendFontColor: theme.textSecondary }];
    }
    return summary.byCategory.map((cat) => ({
      name: getCategoryLabel(cat),
      population: cat.total,
      color: cat.color,
      legendFontColor: theme.text,
      legendFontSize: 12,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary.byCategory, theme, settings.language]);

  const trendBuckets = useMemo(
    () => buildTrendBuckets(dailyTotals, period, anchor, locale),
    [dailyTotals, period, anchor, locale]
  );

  const barData = useMemo(() => {
    if (trendBuckets.length === 0) {
      return {
        labels: [''],
        datasets: [{ data: [0] }],
      };
    }
    return {
      labels: trendBuckets.map((b) => b.label),
      datasets: [
        {
          data: trendBuckets.map((b) => b.total),
        },
      ],
    };
  }, [trendBuckets]);

  const netWorthSeries = useMemo(
    () => computeMonthlyNetWorthSeries(bankAccounts, investments, debts),
    [bankAccounts, investments, debts]
  );

  const netWorthLineData = useMemo(
    () => ({
      labels: netWorthSeries.map((p) => `${p.month}/${String(p.year).slice(2)}`),
      datasets: [
        {
          data: netWorthSeries.map((p) => p.value),
          color: (opacity = 1) => hexToRgba(theme.primary, opacity),
          strokeWidth: 2,
        },
      ],
    }),
    [netWorthSeries, theme.primary]
  );

  // Fila mes -> valor -> variación vs. mes anterior, más reciente primero.
  const netWorthRows = useMemo(
    () =>
      netWorthSeries
        .map((point, index) => ({
          ...point,
          diff: index > 0 ? point.value - netWorthSeries[index - 1].value : undefined,
        }))
        .reverse(),
    [netWorthSeries]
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
          <Text style={styles.title}>{t('charts.title')}</Text>
        </View>

        {!hasAnyData ? (
          <EmptyState
            icon="pie-chart-outline"
            title={t('empty.chartsTitle')}
            message={t('empty.chartsMessage')}
            primaryAction={{
              label: t('home.addExpense'),
              icon: 'remove-circle-outline',
              onPress: () => navigation.navigate('AddTransaction', { type: 'expense' }),
            }}
          />
        ) : (
        <>
          {/* View Switcher */}
          <View style={styles.viewSelector}>
            <SegmentedControl
              value={view}
              onChange={setView}
              options={[
                { value: 'flow', label: t('charts.viewFlow') },
                { value: 'netWorth', label: t('charts.viewNetWorth') },
              ]}
            />
          </View>

          {view === 'flow' ? (
            <>
              {/* Controles: stepper de período (izquierda) + granularidad y ámbito (derecha) */}
              <View style={styles.controlsRow}>
                <View style={styles.stepper}>
                  <Pressable
                    hitSlop={12}
                    onPress={goToPreviousPeriod}
                    style={styles.stepperChevron}
                    accessibilityRole="button"
                    accessibilityLabel={t('charts.previousPeriod')}
                  >
                    <Ionicons name="chevron-back" size={20} color={theme.text} />
                  </Pressable>
                  <Text style={styles.stepperLabel} numberOfLines={1}>
                    {periodLabel}
                  </Text>
                  <Pressable
                    hitSlop={12}
                    onPress={goToNextPeriod}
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

                <View style={styles.controlsRight}>
                  <Pressable
                    style={styles.granularityPill}
                    onPress={() => setGranularitySheetOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t('charts.changeGranularity')}
                  >
                    <Text style={styles.granularityPillText}>{currentGranularityLabel}</Text>
                    <Ionicons name="chevron-down" size={14} color={theme.textSecondary} />
                  </Pressable>

                  <Pressable
                    style={styles.filterButton}
                    onPress={() => setScopeSheetOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t('charts.openFilters')}
                  >
                    <Ionicons
                      name={scopeFilter !== undefined ? 'funnel' : 'funnel-outline'}
                      size={18}
                      color={theme.text}
                    />
                    {scopeFilter !== undefined && <View style={styles.filterBadge} />}
                  </Pressable>
                </View>
              </View>

              {/* Total Summary */}
              <Card style={styles.summaryCard}>
                <Text style={styles.totalLabel}>{t('charts.total')}</Text>
                <Text style={styles.totalValue}>
                  {formatCurrency(summary.totalExpenses, settings.currencySymbol, locale)}
                </Text>
              </Card>

              {/* Pie Chart */}
              <Card style={styles.chartCard}>
                <Text style={styles.chartTitle}>{t('charts.byCategory')}</Text>
                {summary.totalExpenses > 0 ? (
                  <View style={styles.pieContainer}>
                    <PieChart
                      data={pieData}
                      width={CHART_WIDTH - 32}
                      height={200}
                      chartConfig={{
                        color: (opacity = 1) => hexToRgba(theme.text, opacity),
                      }}
                      accessor="population"
                      backgroundColor="transparent"
                      // Sin leyenda, chart-kit coloca el centro en width/4 + paddingLeft:
                      // este padding lo centra en la tarjeta.
                      paddingLeft={String((CHART_WIDTH - 32) / 4)}
                      hasLegend={false}
                    />
                  </View>
                ) : (
                  <Text style={styles.noDataText}>{t('charts.noData')}</Text>
                )}
              </Card>

              {/* Category Breakdown */}
              {summary.byCategory.length > 0 && (
                <Card style={styles.chartCard}>
                  {summary.byCategory.map((cat, index) => (
                    <View
                      key={cat.categoryId}
                      style={[
                        styles.categoryRow,
                        index === summary.byCategory.length - 1 && styles.categoryRowLast,
                      ]}
                    >
                      <View style={styles.categoryInfo}>
                        <View
                          style={[styles.categoryDot, { backgroundColor: cat.color }]}
                        />
                        <Text style={styles.categoryName}>{getCategoryLabel(cat)}</Text>
                      </View>
                      <View style={styles.categoryValues}>
                        <Text style={styles.categoryAmount}>
                          {formatCurrency(cat.total, settings.currencySymbol, locale)}
                        </Text>
                        <Text style={styles.categoryPercent}>
                          {formatPercentage(cat.percentage, 1, locale)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Card>
              )}

              {/* Bar Chart - Trend */}
              <Card style={styles.chartCard}>
                <Text style={styles.chartTitle}>{t('charts.trend')}</Text>
                {dailyTotals.length > 0 ? (
                  <BarChart
                    data={barData}
                    width={CHART_WIDTH - 32}
                    height={200}
                    yAxisLabel={isCurrencySymbolFirst(locale) ? settings.currencySymbol : ''}
                    yAxisSuffix={isCurrencySymbolFirst(locale) ? '' : settings.currencySymbol}
                    chartConfig={{
                      backgroundColor: theme.card,
                      backgroundGradientFrom: theme.card,
                      backgroundGradientTo: theme.card,
                      decimalPlaces: 0,
                      color: (opacity = 1) => hexToRgba(theme.expense, opacity),
                      labelColor: (opacity = 1) => hexToRgba(theme.textSecondary, opacity),
                      style: {
                        borderRadius: 16,
                      },
                      barPercentage: 0.6,
                      fillShadowGradientFrom: theme.expense,
                      fillShadowGradientTo: theme.expense,
                      fillShadowGradientFromOpacity: 0.9,
                      fillShadowGradientToOpacity: 0.6,
                      formatTopBarValue: (value: number) =>
                        new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value),
                    }}
                    style={styles.barChart}
                    showValuesOnTopOfBars={trendBuckets.length <= MAX_BARS_WITH_VALUES}
                    fromZero
                  />
                ) : (
                  <Text style={styles.noDataText}>{t('charts.noData')}</Text>
                )}
              </Card>
            </>
          ) : (
            <>
              {/* Net Worth Chart */}
              <Card style={styles.chartCard}>
                <Text style={styles.chartTitle}>{t('charts.netWorthChartTitle')}</Text>
                {netWorthSeries.length > 0 ? (
                  <LineChart
                    data={netWorthLineData}
                    width={CHART_WIDTH - 32}
                    height={200}
                    yAxisLabel={isCurrencySymbolFirst(locale) ? settings.currencySymbol : ''}
                    yAxisSuffix={isCurrencySymbolFirst(locale) ? '' : settings.currencySymbol}
                    chartConfig={{
                      backgroundColor: theme.card,
                      backgroundGradientFrom: theme.card,
                      backgroundGradientTo: theme.card,
                      decimalPlaces: 0,
                      color: (opacity = 1) => hexToRgba(theme.primary, opacity),
                      labelColor: (opacity = 1) => hexToRgba(theme.textSecondary, opacity),
                      style: {
                        borderRadius: 16,
                      },
                      propsForDots: {
                        r: '4',
                        strokeWidth: '2',
                        stroke: theme.primary,
                      },
                    }}
                    style={styles.barChart}
                    bezier
                  />
                ) : (
                  <Text style={styles.noDataText}>{t('charts.netWorthNoData')}</Text>
                )}
              </Card>

              {/* Net Worth Monthly List */}
              {netWorthRows.length > 0 && (
                <Card style={styles.chartCard}>
                  <Text style={styles.chartTitle}>{t('charts.netWorthListTitle')}</Text>
                  {netWorthRows.map((row, index) => (
                    <View
                      key={`${row.year}-${row.month}`}
                      style={[
                        styles.netWorthRow,
                        index === netWorthRows.length - 1 && styles.netWorthRowLast,
                      ]}
                    >
                      <Text style={styles.netWorthRowMonth}>
                        {formatMonthLabel(row.year, row.month, locale)}
                      </Text>
                      <View style={styles.netWorthRowValues}>
                        <Text style={styles.netWorthRowValue}>
                          {formatCurrency(row.value, settings.currencySymbol, locale)}
                        </Text>
                        {row.diff !== undefined && (
                          <Text
                            style={[
                              styles.netWorthRowDiff,
                              row.diff >= 0 ? styles.incomeValue : styles.expenseValue,
                            ]}
                          >
                            {row.diff >= 0 ? '+' : ''}
                            {formatCurrency(row.diff, settings.currencySymbol, locale)}
                          </Text>
                        )}
                      </View>
                    </View>
                  ))}
                </Card>
              )}
            </>
          )}
        </>
        )}
      </ScrollView>

      <OptionSheet
        visible={granularitySheetOpen}
        onClose={() => setGranularitySheetOpen(false)}
        title={t('charts.granularitySheetTitle')}
        options={granularityOptions}
        selectedValue={period}
        onSelect={handleGranularityChange}
      />

      <OptionSheet
        visible={scopeSheetOpen}
        onClose={() => setScopeSheetOpen(false)}
        title={t('charts.scopeSheetTitle')}
        options={scopeOptions}
        selectedValue={scopeFilter ?? 'all'}
        onSelect={handleScopeChange}
      />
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
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: theme.text,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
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
    marginHorizontal: 4,
  },
  controlsRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  granularityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  granularityPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.text,
    marginRight: 4,
  },
  filterButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary,
  },
  summaryCard: {
    alignItems: 'center',
    marginBottom: 20,
  },
  totalLabel: {
    fontSize: 14,
    color: theme.textSecondary,
    marginBottom: 4,
  },
  totalValue: {
    fontSize: 32,
    fontWeight: '800',
    color: theme.expense,
    fontVariant: ['tabular-nums'],
  },
  chartCard: {
    marginBottom: 20,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 16,
  },
  pieContainer: {
    alignItems: 'center',
  },
  noDataText: {
    textAlign: 'center',
    color: theme.textSecondary,
    paddingVertical: 40,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  categoryRowLast: {
    borderBottomWidth: 0,
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  categoryName: {
    fontSize: 15,
    color: theme.text,
  },
  categoryValues: {
    alignItems: 'flex-end',
  },
  categoryAmount: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.text,
    fontVariant: ['tabular-nums'],
  },
  categoryPercent: {
    fontSize: 13,
    color: theme.textSecondary,
    marginTop: 2,
  },
  barChart: {
    marginVertical: 8,
    borderRadius: 16,
  },
  viewSelector: {
    marginBottom: 16,
  },
  netWorthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  netWorthRowLast: {
    borderBottomWidth: 0,
  },
  netWorthRowMonth: {
    fontSize: 15,
    color: theme.text,
  },
  netWorthRowValues: {
    alignItems: 'flex-end',
  },
  netWorthRowValue: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.text,
    fontVariant: ['tabular-nums'],
  },
  netWorthRowDiff: {
    fontSize: 13,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  incomeValue: {
    color: theme.income,
  },
  expenseValue: {
    color: theme.expense,
  },
});
