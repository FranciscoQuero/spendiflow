import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ScrollView,
  TextInput,
  Alert,
  ActionSheetIOS,
  Platform,
  findNodeHandle,
} from 'react-native';
import type { HostInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { TransactionItem } from '../components/TransactionItem';
import { TintedIcon } from '../components/TintedIcon';
import { EmptyState } from '../components/EmptyState';
import { Snackbar, consumePendingTransactionUndo } from '../components/Snackbar';
import { OptionSheet } from '../components/OptionSheet';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import { Transaction } from '../types';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';
import { filterTransactions } from '../utils/search';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type FilterType = 'all' | 'expenses' | 'incomes' | 'transfers';

// iOS: botón "+" en la cabecera con hoja de acciones nativa (patrón de las
// guías de Apple). Android: un único FAB de Material 3 abajo a la derecha.
const IS_IOS = Platform.OS === 'ios';
const FAB_BOTTOM = 20;
const FAB_SIZE = 56;
// Margen inferior de la lista: deja ver la última fila por encima del FAB
// (Android) o de la barra de pestañas flotante (iOS).
const LIST_BOTTOM_PADDING = IS_IOS ? 120 : FAB_BOTTOM + FAB_SIZE + 24;

type NewTransactionType = 'expense' | 'income' | 'transfer';

export const TransactionsScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation<NavigationProp>();
  const [showAddSheet, setShowAddSheet] = useState(false);
  const addButtonRef = useRef<HostInstance>(null);
  const transactions = useStore((state) => state.transactions);
  const deleteTransaction = useStore((state) => state.deleteTransaction);
  const restoreTransaction = useStore((state) => state.restoreTransaction);
  const [filter, setFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Snackbar de "deshacer borrado". `snackbarKey` fuerza un remount del
  // Snackbar en cada nuevo borrado para reiniciar su temporizador de
  // autoocultado, incluso si ya había uno visible.
  const [snackbarTransaction, setSnackbarTransaction] = useState<Transaction | null>(null);
  const [snackbarKey, setSnackbarKey] = useState(0);

  const showUndoSnackbar = useCallback((transaction: Transaction) => {
    setSnackbarTransaction(transaction);
    setSnackbarKey((key) => key + 1);
  }, []);

  // TransactionDetailScreen borra, deja la transacción en el buzón de
  // deshacer y vuelve atrás; al recuperar el foco aquí, mostramos su
  // snackbar (ver comentario junto a `consumePendingTransactionUndo`).
  useFocusEffect(
    useCallback(() => {
      const pending = consumePendingTransactionUndo();
      if (pending) showUndoSnackbar(pending);
    }, [showUndoSnackbar])
  );

  const typeFilteredTransactions = useMemo(() => {
    let filtered = [...transactions];

    if (filter === 'expenses') {
      filtered = filtered.filter((tx) => tx.type === 'expense');
    } else if (filter === 'incomes') {
      filtered = filtered.filter((tx) => tx.type === 'income');
    } else if (filter === 'transfers') {
      filtered = filtered.filter((tx) => tx.type === 'transfer');
    }

    // Sort by date descending
    return filtered.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [transactions, filter]);

  const filteredTransactions = useMemo(
    () => filterTransactions(typeFilteredTransactions, searchQuery),
    [typeFilteredTransactions, searchQuery]
  );

  const isSearching = searchQuery.trim().length > 0;

  const handleDelete = (transaction: Transaction) => {
    Alert.alert(
      t('transactions.deleteTitle'),
      t('transactions.deleteConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteTransaction(transaction.id);
            showUndoSnackbar(transaction);
          },
        },
      ]
    );
  };

  const handleUndo = () => {
    if (!snackbarTransaction) return;
    restoreTransaction(snackbarTransaction);
  };

  const renderItem = ({ item }: { item: Transaction }) => (
    <TransactionItem
      transaction={item}
      onPress={() => navigation.navigate('TransactionDetail', { id: item.id })}
      onLongPress={() => handleDelete(item)}
    />
  );

  const renderSeparator = () => <View style={styles.separator} />;

  const renderEmpty = () => {
    if (isSearching) {
      return (
        <View style={styles.emptyContainer}>
          <TintedIcon name="search-outline" color={theme.textSecondary} size={96} iconSize={44} />
          <Text style={styles.emptyText}>
            {t('transactions.noResults', { query: searchQuery.trim() })}
          </Text>
          <Text style={styles.emptyHint}>{t('transactions.noResultsHint')}</Text>
        </View>
      );
    }

    if (transactions.length === 0) {
      return (
        <EmptyState
          icon="receipt-outline"
          title={t('empty.transactionsTitle')}
          message={t('empty.transactionsMessage')}
          primaryAction={{
            label: t('home.addExpense'),
            icon: 'remove-circle-outline',
            onPress: () => navigation.navigate('AddTransaction', { type: 'expense' }),
          }}
          secondaryActions={[
            {
              label: t('home.addIncome'),
              onPress: () => navigation.navigate('AddTransaction', { type: 'income' }),
            },
          ]}
        />
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <TintedIcon name="receipt-outline" color={theme.textSecondary} size={96} iconSize={44} />
        <Text style={styles.emptyText}>{t('transactions.noTransactions')}</Text>
      </View>
    );
  };

  const FilterButton = ({
    type,
    label,
  }: {
    type: FilterType;
    label: string;
  }) => (
    <Pressable
      style={[styles.filterButton, filter === type && styles.filterButtonActive]}
      onPress={() => setFilter(type)}
      accessibilityRole="button"
      accessibilityState={{ selected: filter === type }}
    >
      <Text
        style={[
          styles.filterButtonText,
          filter === type && styles.filterButtonTextActive,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );

  const openAddMenu = () => {
    const types: NewTransactionType[] = ['expense', 'income', 'transfer'];
    const labels = [
      t('addTransaction.addExpense'),
      t('addTransaction.addIncome'),
      t('addTransaction.addTransfer'),
    ];
    if (IS_IOS) {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...labels, t('common.cancel')],
          cancelButtonIndex: labels.length,
          anchor: findNodeHandle(addButtonRef.current) ?? undefined,
        },
        (index) => {
          if (index < types.length) navigation.navigate('AddTransaction', { type: types[index] });
        }
      );
    } else {
      setShowAddSheet(true);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        {/* Header */}
        <View style={[styles.header, styles.headerRow]}>
          <Text style={styles.title}>{t('transactions.title')}</Text>
          {IS_IOS && (
            <Pressable
              ref={addButtonRef}
              onPress={openAddMenu}
              style={({ pressed }) => [styles.headerAddButton, pressed && { opacity: 0.6 }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.add')}
            >
              <Ionicons name="add" size={26} color={theme.primary} />
            </Pressable>
          )}
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('transactions.searchPlaceholder')}
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                style={styles.searchClear}
                accessibilityRole="button"
                accessibilityLabel={t('transactions.clearSearch')}
              >
                <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Filter Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContainer}
        >
          <FilterButton type="all" label={t('transactions.all')} />
          <FilterButton type="expenses" label={t('transactions.expenses')} />
          <FilterButton type="incomes" label={t('transactions.incomes')} />
          <FilterButton type="transfers" label={t('transactions.transfers')} />
        </ScrollView>

        {/* Transaction List */}
        <FlatList
          style={styles.list}
          data={filteredTransactions}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          ItemSeparatorComponent={renderSeparator}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />

        {/* Android: FAB único de Material 3 */}
        {!IS_IOS && (
          <Pressable
            style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}
            onPress={openAddMenu}
            accessibilityRole="button"
            accessibilityLabel={t('common.add')}
          >
            <Ionicons name="add" size={28} color="white" />
          </Pressable>
        )}
        <OptionSheet<NewTransactionType>
          visible={showAddSheet}
          onClose={() => setShowAddSheet(false)}
          options={[
            { value: 'expense', label: t('addTransaction.addExpense'), icon: 'remove-circle-outline' },
            { value: 'income', label: t('addTransaction.addIncome'), icon: 'add-circle-outline' },
            { value: 'transfer', label: t('addTransaction.addTransfer'), icon: 'swap-horizontal' },
          ]}
          selectedValue={'' as NewTransactionType}
          onSelect={(type) => {
            setShowAddSheet(false);
            navigation.navigate('AddTransaction', { type });
          }}
        />

        <Snackbar
          key={snackbarKey}
          visible={!!snackbarTransaction}
          message={t('transactions.deletedMessage')}
          actionLabel={t('transactions.undo')}
          onAction={handleUndo}
          onDismiss={() => setSnackbarTransaction(null)}
        />
      </View>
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
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: theme.text,
  },
  searchContainer: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: theme.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: theme.text,
    padding: 0,
  },
  searchClear: {
    padding: 2,
  },
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 8,
  },
  filterButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  filterButtonActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.textSecondary,
  },
  filterButtonTextActive: {
    color: 'white',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: LIST_BOTTOM_PADDING,
    flexGrow: 1,
  },
  separator: {
    height: 1,
    backgroundColor: theme.border,
    marginLeft: 52,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  emptyHint: {
    marginTop: 4,
    fontSize: 13,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerAddButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  fab: {
    position: 'absolute',
    bottom: FAB_BOTTOM,
    right: 20,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.primary,
    elevation: 6,
  },
});
