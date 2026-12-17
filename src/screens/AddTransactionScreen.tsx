import React, { useMemo, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { AmountInput, AmountInputHandle } from '../components/AmountInput';
import { CategoryChip } from '../components/CategoryChip';
import { FormScrollView } from '../components/FormScrollView';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import {
  parseNumber,
  getDateISO,
  formatDateLong,
  formatAmountForInput,
  formatCurrency,
} from '../utils/formatters';
import { useSubmitLock } from '../hooks/useSubmitLock';
import { rankCategoriesByUsage, suggestFromConcept, ConceptSuggestion } from '../utils/suggestions';
import { getTransferNetWorthEffect } from '../utils/ownership';
import { SharedAmountHint } from '../components/SharedAmountHint';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';
import { TransactionScope } from '../types';

type RouteProps = RouteProp<RootStackParamList, 'AddTransaction'>;

const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

const yesterdayOf = (base: Date): Date => {
  const d = new Date(base);
  d.setDate(d.getDate() - 1);
  return d;
};

export const AddTransactionScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProps>();

  const addTransaction = useStore((state) => state.addTransaction);
  const updateTransaction = useStore((state) => state.updateTransaction);
  const categories = useStore((state) => state.categories);
  const bankAccounts = useStore((state) => state.bankAccounts);
  const transactions = useStore((state) => state.transactions);
  const settings = useStore((state) => state.settings);

  const editingId = route.params.transactionId;
  const existing = useMemo(
    () => (editingId ? transactions.find((tr) => tr.id === editingId) : undefined),
    [editingId, transactions]
  );
  const isEditing = !!existing;

  // Duplicar: precarga los mismos campos que una transacción existente pero
  // SIN entrar en modo edición (isEditing sigue dependiendo solo de `existing`)
  // y con la fecha de hoy en vez de la original.
  const duplicateFromId = route.params.duplicateFromId;
  const duplicateSource = useMemo(
    () =>
      duplicateFromId ? transactions.find((tr) => tr.id === duplicateFromId) : undefined,
    [duplicateFromId, transactions]
  );
  const prefillSource = existing ?? duplicateSource;

  // El tipo lo determina la transacción existente/duplicada o el parámetro de
  // navegación (creación); por defecto se abre como gasto.
  const type = prefillSource?.type ?? route.params.type ?? 'expense';
  const isExpense = type === 'expense';
  const isTransfer = type === 'transfer';

  const [amount, setAmount] = useState(
    prefillSource ? formatAmountForInput(prefillSource.amount, settings.language) : ''
  );
  const [concept, setConcept] = useState(prefillSource?.concept ?? '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    prefillSource?.categoryId ?? null
  );
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | null>(
    prefillSource?.subcategoryId ?? null
  );
  const [accountId, setAccountId] = useState<string | null>(() => {
    if (prefillSource) return prefillSource.accountId ?? null;
    // Cuenta por defecto: solo aplica al crear un gasto/ingreso (no en
    // transferencias) y solo si esa cuenta sigue activa (no archivada).
    if (
      !isTransfer &&
      settings.defaultAccountId &&
      bankAccounts.some((a) => a.id === settings.defaultAccountId && !a.archived)
    ) {
      return settings.defaultAccountId;
    }
    return null;
  });
  const [toAccountId, setToAccountId] = useState<string | null>(
    prefillSource?.toAccountId ?? null
  );
  const [scope, setScope] = useState<TransactionScope>(prefillSource?.scope ?? 'personal');
  // La fecha solo se precarga desde `existing` (edición); al duplicar siempre
  // arranca en el día de hoy.
  const [date, setDate] = useState<Date>(existing ? new Date(existing.date) : new Date());
  const [note, setNote] = useState(prefillSource?.note ?? '');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [conceptSuggestions, setConceptSuggestions] = useState<ConceptSuggestion[]>([]);

  const amountInputRef = useRef<AmountInputHandle>(null);
  const { run, locked, release } = useSubmitLock();

  const locale = settings.language === 'es' ? 'es-ES' : 'en-US';

  const activeAccounts = useMemo(
    () => bankAccounts.filter((a) => !a.archived),
    [bankAccounts]
  );

  const filteredCategories = useMemo(
    () => rankCategoriesByUsage(
      categories.filter((c) => c.type === type),
      transactions,
      type
    ),
    [categories, transactions, type]
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId),
    [categories, selectedCategoryId]
  );

  const screenTitle = useMemo(() => {
    if (isTransfer) {
      return isEditing ? t('addTransaction.editTransfer') : t('addTransaction.addTransfer');
    }
    if (isExpense) {
      return isEditing ? t('addTransaction.editExpense') : t('addTransaction.addExpense');
    }
    return isEditing ? t('addTransaction.editIncome') : t('addTransaction.addIncome');
  }, [isEditing, isExpense, isTransfer]);

  const today = useMemo(() => new Date(), []);
  const yesterday = useMemo(() => yesterdayOf(today), [today]);

  const handleCategorySelect = (categoryId: string) => {
    Haptics.selectionAsync();
    setSelectedCategoryId(categoryId);
    setSelectedSubcategoryId(null);
  };

  const handleConceptChange = (text: string) => {
    setConcept(text);
    if (isTransfer) {
      setConceptSuggestions([]);
      return;
    }
    const sameTypeTransactions = transactions.filter((tr) => tr.type === type);
    setConceptSuggestions(suggestFromConcept(text, sameTypeTransactions));
  };

  const handleSuggestionSelect = (suggestion: ConceptSuggestion) => {
    Haptics.selectionAsync();
    setConcept(suggestion.concept);
    setConceptSuggestions([]);
    if (suggestion.categoryId) {
      setSelectedCategoryId(suggestion.categoryId);
      setSelectedSubcategoryId(suggestion.subcategoryId ?? null);
    }
    if (suggestion.accountId) {
      setAccountId(suggestion.accountId);
    }
  };

  const handleSubcategorySelect = (subcategoryId: string) => {
    Haptics.selectionAsync();
    setSelectedSubcategoryId(subcategoryId);
  };

  const handleAccountSelect = (id: string | null) => {
    Haptics.selectionAsync();
    setAccountId(id);
  };

  const handleToAccountSelect = (id: string) => {
    Haptics.selectionAsync();
    setToAccountId(id);
  };

  const handleScopeSelect = (nextScope: TransactionScope) => {
    Haptics.selectionAsync();
    setScope(nextScope);
  };

  const handleQuickDate = (target: Date) => {
    Haptics.selectionAsync();
    setDate(target);
  };

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (event.type === 'set' && selectedDate) {
      setDate(selectedDate);
    }
  };

  /**
   * Valida y guarda la transacción actual. Devuelve `true` si se guardó con
   * éxito (para que el llamador decida qué hacer después: volver atrás, o
   * resetear el formulario para seguir añadiendo).
   */
  const trySave = (): boolean => {
    const parsedAmount = parseNumber(amount);

    if (parsedAmount <= 0) {
      Alert.alert(t('common.error'), t('addTransaction.errorAmount'));
      return false;
    }

    if (isTransfer) {
      if (!accountId) {
        Alert.alert(t('common.error'), t('addTransaction.errorFromAccount'));
        return false;
      }
      if (!toAccountId) {
        Alert.alert(t('common.error'), t('addTransaction.errorToAccount'));
        return false;
      }
      if (accountId === toAccountId) {
        Alert.alert(t('common.error'), t('addTransaction.errorSameAccount'));
        return false;
      }
    } else {
      if (!selectedCategoryId) {
        Alert.alert(t('common.error'), t('addTransaction.errorCategory'));
        return false;
      }
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Concepto opcional: si se deja vacío, se usa el nombre de la categoría
    // activa (o "Transferencia" en transferencias).
    const categoryName = selectedCategory
      ? settings.language === 'es'
        ? selectedCategory.name
        : selectedCategory.nameEn
      : '';
    const finalConcept =
      concept.trim() || (isTransfer ? t('addTransaction.conceptPlaceholderTransfer') : categoryName);

    const payload = {
      type,
      amount: parsedAmount,
      concept: finalConcept,
      categoryId: isTransfer ? undefined : selectedCategoryId || undefined,
      subcategoryId: isTransfer ? undefined : selectedSubcategoryId || undefined,
      accountId: accountId || undefined,
      toAccountId: isTransfer ? toAccountId || undefined : undefined,
      scope,
      date: getDateISO(date),
      month: date.getMonth() + 1,
      year: date.getFullYear(),
      note: note.trim() || undefined,
    };

    try {
      if (isEditing && editingId) {
        updateTransaction(editingId, payload);
      } else {
        addTransaction(payload);
      }
      return true;
    } catch (error) {
      Alert.alert(t('common.error'), String(error));
      return false;
    }
  };

  const handleSave = () => {
    if (!trySave()) return false;
    navigation.goBack();
    return true;
  };

  const handleSaveAndAddAnother = () => {
    if (!trySave()) return false;

    // Mantiene tipo, fecha y cuenta; limpia el resto para el siguiente alta.
    setAmount('');
    setConcept('');
    setSelectedCategoryId(null);
    setSelectedSubcategoryId(null);
    setConceptSuggestions([]);
    setNote('');

    // Formulario limpio: se libera el cerrojo para permitir el siguiente alta.
    release();

    // Re-enfoca el importe para poder seguir tecleando gastos sin tocar la pantalla.
    requestAnimationFrame(() => amountInputRef.current?.focus());
    return true;
  };

  // Una transferencia necesita al menos dos cuentas activas.
  const notEnoughAccountsForTransfer = isTransfer && activeAccounts.length < 2;

  const canSave = isTransfer
    ? parseNumber(amount) > 0 && !!accountId && !!toAccountId && accountId !== toAccountId
    : parseNumber(amount) > 0 && !!selectedCategoryId;

  const transferEffect = isTransfer
    ? getTransferNetWorthEffect(
        parseNumber(amount),
        accountId ?? undefined,
        toAccountId ?? undefined,
        bankAccounts
      )
    : 0;

  const saveButtonStyle = isTransfer
    ? styles.transferButton
    : isExpense
    ? styles.expenseButton
    : styles.incomeButton;

  const accentColor = isTransfer ? theme.primary : isExpense ? theme.expense : theme.income;

  return (
    <SafeAreaView style={styles.safeArea}>
      <FormScrollView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Ionicons name="close" size={28} color={theme.text} />
          </Pressable>
          <Text style={styles.title}>{screenTitle}</Text>
          <View style={styles.closeButton} />
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Amount Input */}
          <AmountInput
            ref={amountInputRef}
            value={amount}
            onChangeText={setAmount}
            type={isTransfer ? 'transfer' : type === 'income' ? 'income' : 'expense'}
            autoFocus={!isEditing}
          />
          {!isTransfer && (
            <SharedAmountHint
              amount={parseNumber(amount)}
              share={bankAccounts.find((a) => a.id === accountId)?.ownershipShare}
            />
          )}
          {transferEffect !== 0 && (
            <Text style={styles.transferHint}>
              {t('addTransaction.transferEffect', {
                amount: `${transferEffect > 0 ? '+' : ''}${formatCurrency(
                  transferEffect,
                  settings.currencySymbol,
                  locale
                )}`,
              })}
            </Text>
          )}

          {/* Concept Input */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('addTransaction.concept')}</Text>
            <TextInput
              style={styles.textInput}
              value={concept}
              onChangeText={handleConceptChange}
              placeholder={
                isTransfer
                  ? t('addTransaction.conceptPlaceholderTransfer')
                  : t('addTransaction.conceptPlaceholder')
              }
              placeholderTextColor={theme.textSecondary}
            />
            {conceptSuggestions.length > 0 && (
              <View style={styles.chipContainer}>
                {conceptSuggestions.map((suggestion) => (
                  <Pressable
                    key={suggestion.concept}
                    style={styles.suggestionChip}
                    onPress={() => handleSuggestionSelect(suggestion)}
                  >
                    <Ionicons name="time-outline" size={14} color={theme.primary} />
                    <Text style={styles.suggestionChipText}>{suggestion.concept}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Date Selection */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('addTransaction.date')}</Text>
            <Pressable style={styles.dateField} onPress={() => setShowDatePicker(true)}>
              <Ionicons name="calendar-outline" size={18} color={theme.textSecondary} />
              <Text style={styles.dateFieldText}>{formatDateLong(date.toISOString(), locale)}</Text>
            </Pressable>

            <View style={styles.chipContainer}>
              <Pressable
                style={[styles.quickDateChip, isSameDay(date, today) && styles.quickDateChipActive]}
                onPress={() => handleQuickDate(today)}
              >
                <Text
                  style={[
                    styles.quickDateText,
                    isSameDay(date, today) && styles.quickDateTextActive,
                  ]}
                >
                  {t('common.today')}
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.quickDateChip,
                  isSameDay(date, yesterday) && styles.quickDateChipActive,
                ]}
                onPress={() => handleQuickDate(yesterday)}
              >
                <Text
                  style={[
                    styles.quickDateText,
                    isSameDay(date, yesterday) && styles.quickDateTextActive,
                  ]}
                >
                  {t('common.yesterday')}
                </Text>
              </Pressable>
            </View>

            {showDatePicker && (
              <View style={styles.datePickerContainer}>
                <DateTimePicker
                  value={date}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  onChange={handleDateChange}
                />
                {Platform.OS === 'ios' && (
                  <Pressable
                    style={styles.datePickerDone}
                    onPress={() => setShowDatePicker(false)}
                  >
                    <Text style={styles.datePickerDoneText}>{t('common.confirm')}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>

          {notEnoughAccountsForTransfer ? (
            <View style={styles.inputContainer}>
              <View style={styles.infoBox}>
                <Ionicons name="information-circle-outline" size={20} color={theme.primary} />
                <Text style={styles.infoText}>{t('addTransaction.transferNeedsAccounts')}</Text>
              </View>
              <Pressable
                style={styles.infoButton}
                onPress={() => navigation.navigate('AddAccount')}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={18} color={theme.primary} />
                <Text style={styles.infoButtonText}>{t('addTransaction.createAccount')}</Text>
              </Pressable>
            </View>
          ) : isTransfer ? (
            <>
              {/* From Account */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('addTransaction.fromAccount')}</Text>
                <View style={styles.chipContainer}>
                  {activeAccounts.map((acc) => (
                    <Pressable
                      key={acc.id}
                      style={[
                        styles.accountChip,
                        accountId === acc.id && styles.accountChipSelected,
                      ]}
                      onPress={() => handleAccountSelect(acc.id)}
                    >
                      <Text
                        style={[
                          styles.accountChipText,
                          accountId === acc.id && styles.accountChipTextSelected,
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* To Account */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('addTransaction.toAccount')}</Text>
                <View style={styles.chipContainer}>
                  {activeAccounts.map((acc) => (
                    <Pressable
                      key={acc.id}
                      style={[
                        styles.accountChip,
                        toAccountId === acc.id && styles.accountChipSelected,
                      ]}
                      onPress={() => handleToAccountSelect(acc.id)}
                    >
                      <Text
                        style={[
                          styles.accountChipText,
                          toAccountId === acc.id && styles.accountChipTextSelected,
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </>
          ) : (
            <>
              {/* Account Selection */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('addTransaction.account')}</Text>
                <View style={styles.chipContainer}>
                  <Pressable
                    style={[
                      styles.accountChip,
                      accountId === null && styles.accountChipSelected,
                    ]}
                    onPress={() => handleAccountSelect(null)}
                  >
                    <Text
                      style={[
                        styles.accountChipText,
                        accountId === null && styles.accountChipTextSelected,
                      ]}
                    >
                      {t('addTransaction.noAccount')}
                    </Text>
                  </Pressable>
                  {activeAccounts.map((acc) => (
                    <Pressable
                      key={acc.id}
                      style={[
                        styles.accountChip,
                        accountId === acc.id && styles.accountChipSelected,
                      ]}
                      onPress={() => handleAccountSelect(acc.id)}
                    >
                      <Text
                        style={[
                          styles.accountChipText,
                          accountId === acc.id && styles.accountChipTextSelected,
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Scope Selection */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('addTransaction.scope')}</Text>
                <View style={styles.segmentedControl}>
                  <Pressable
                    style={[
                      styles.segmentButton,
                      scope === 'personal' && styles.segmentButtonActive,
                    ]}
                    onPress={() => handleScopeSelect('personal')}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        scope === 'personal' && styles.segmentTextActive,
                      ]}
                    >
                      {t('addTransaction.scopePersonal')}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.segmentButton,
                      scope === 'business' && styles.segmentButtonActive,
                    ]}
                    onPress={() => handleScopeSelect('business')}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        scope === 'business' && styles.segmentTextActive,
                      ]}
                    >
                      {t('addTransaction.scopeBusiness')}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Category Selection */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('addTransaction.category')}</Text>
                <View style={styles.chipContainer}>
                  {filteredCategories.map((category) => (
                    <CategoryChip
                      key={category.id}
                      category={category}
                      selected={selectedCategoryId === category.id}
                      onPress={() => handleCategorySelect(category.id)}
                    />
                  ))}
                </View>
              </View>

              {/* Subcategory Selection */}
              {selectedCategory && selectedCategory.subcategories.length > 0 && (
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>{t('addTransaction.subcategory')}</Text>
                  <View style={styles.chipContainer}>
                    {selectedCategory.subcategories.map((sub) => (
                      <Pressable
                        key={sub.id}
                        style={[
                          styles.subChip,
                          selectedSubcategoryId === sub.id && {
                            backgroundColor: selectedCategory.color,
                            borderColor: selectedCategory.color,
                          },
                        ]}
                        onPress={() => handleSubcategorySelect(sub.id)}
                      >
                        <Text
                          style={[
                            styles.subChipText,
                            selectedSubcategoryId === sub.id && styles.subChipTextSelected,
                          ]}
                        >
                          {settings.language === 'es' ? sub.name : sub.nameEn}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </>
          )}

          {/* Note Input */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('addTransaction.note')}</Text>
            <TextInput
              style={[styles.textInput, styles.noteInput]}
              value={note}
              onChangeText={setNote}
              placeholder={t('addTransaction.notePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              multiline
              numberOfLines={3}
            />
          </View>
        </ScrollView>

        {/* Save Button */}
        <View style={styles.footer}>
          <View style={styles.footerRow}>
            {!isEditing && (
              <Pressable
                style={[
                  styles.saveButton,
                  styles.secondaryButton,
                  { borderColor: accentColor },
                  (!canSave || locked) && styles.disabledButton,
                ]}
                onPress={() => run(handleSaveAndAddAnother)}
                disabled={!canSave || locked}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSave || locked }}
              >
                <Text
                  style={[styles.saveButtonText, { color: accentColor, fontSize: 15 }]}
                  numberOfLines={2}
                >
                  {t('addTransaction.saveAndAddAnother')}
                </Text>
              </Pressable>
            )}
            <Pressable
              style={[
                styles.saveButton,
                styles.primaryButton,
                saveButtonStyle,
                (!canSave || locked) && styles.disabledButton,
              ]}
              onPress={() => run(handleSave)}
              disabled={!canSave || locked}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSave || locked }}
            >
              <Text style={styles.saveButtonText}>{t('addTransaction.save')}</Text>
            </Pressable>
          </View>
        </View>
      </FormScrollView>
    </SafeAreaView>
  );
};

const makeStyles = (theme: Theme) => StyleSheet.create({
  transferHint: {
    fontSize: 13,
    color: theme.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
    fontVariant: ['tabular-nums'],
  },
  safeArea: {
    flex: 1,
    backgroundColor: theme.background,
  },
  container: {
    flex: 1,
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
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: theme.text,
  },
  infoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.primary,
  },
  infoButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.primary,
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
  inputContainer: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.textSecondary,
    marginBottom: 8,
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
  noteInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: `${theme.primary}14`,
    marginTop: 8,
    marginRight: 8,
  },
  suggestionChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: theme.primary,
  },
  subChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    marginRight: 8,
    marginBottom: 8,
  },
  subChipText: {
    fontSize: 14,
    color: theme.text,
  },
  subChipTextSelected: {
    color: 'white',
    fontWeight: '600',
  },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 8,
  },
  dateFieldText: {
    fontSize: 16,
    color: theme.text,
  },
  quickDateChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    marginRight: 8,
    marginBottom: 8,
  },
  quickDateChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  quickDateText: {
    fontSize: 14,
    color: theme.text,
  },
  quickDateTextActive: {
    color: 'white',
    fontWeight: '600',
  },
  datePickerContainer: {
    marginTop: 8,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  datePickerDone: {
    padding: 14,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  datePickerDoneText: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  accountChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    marginRight: 8,
    marginBottom: 8,
  },
  accountChipSelected: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  accountChipText: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.text,
  },
  accountChipTextSelected: {
    color: 'white',
    fontWeight: '600',
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 4,
    alignSelf: 'flex-start',
  },
  segmentButton: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 8,
  },
  segmentButtonActive: {
    backgroundColor: theme.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
    color: theme.textSecondary,
  },
  segmentTextActive: {
    color: 'white',
    fontWeight: '600',
  },
  footer: {
    padding: 20,
    paddingBottom: 34,
    backgroundColor: theme.background,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 12,
  },
  saveButton: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    flex: 1,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  expenseButton: {
    backgroundColor: theme.expense,
  },
  incomeButton: {
    backgroundColor: theme.income,
  },
  transferButton: {
    backgroundColor: theme.primary,
  },
  disabledButton: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: 'white',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
});
