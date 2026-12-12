import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Switch,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { AmountInput } from '../components/AmountInput';
import { CategoryChip } from '../components/CategoryChip';
import { SegmentedControl } from '../components/SegmentedControl';
import { Chip } from '../components/Chip';
import { FormScrollView } from '../components/FormScrollView';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import {
  parseAmount,
  formatDateLong,
  formatAmountForInput,
  localeForLanguage,
  toLocalNoonISO,
} from '../utils/formatters';
import { useSubmitLock } from '../hooks/useSubmitLock';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';
import { RecurrenceFrequency, TransactionScope, TransactionType } from '../types';

type RouteProps = RouteProp<RootStackParamList, 'AddRecurring'>;

const FREQUENCIES: RecurrenceFrequency[] = ['weekly', 'monthly', 'quarterly', 'yearly'];

export const AddRecurringScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation();
  const route = useRoute<RouteProps>();
  const ruleId = route.params?.ruleId;
  const isEditing = !!ruleId;

  const recurringRules = useStore((state) => state.recurringRules);
  const addRecurringRule = useStore((state) => state.addRecurringRule);
  const updateRecurringRule = useStore((state) => state.updateRecurringRule);
  const deleteRecurringRule = useStore((state) => state.deleteRecurringRule);
  const categories = useStore((state) => state.categories);
  const bankAccounts = useStore((state) => state.bankAccounts);
  const settings = useStore((state) => state.settings);
  const locale = localeForLanguage(settings.language);
  const { run, locked } = useSubmitLock();

  const existingRule = useMemo(
    () => recurringRules.find((r) => r.id === ruleId),
    [recurringRules, ruleId]
  );

  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [fromAccountId, setFromAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState<string>(toLocalNoonISO());
  const [active, setActive] = useState(true);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const initializedRef = useRef(false);
  useEffect(() => {
    if (existingRule && !initializedRef.current) {
      initializedRef.current = true;
      setName(existingRule.name);
      setType(existingRule.template.type);
      setAmount(formatAmountForInput(existingRule.template.amount, settings.language));
      setConcept(existingRule.template.concept);
      setScope(existingRule.template.scope);
      setSelectedCategoryId(existingRule.template.categoryId ?? null);
      setSelectedSubcategoryId(existingRule.template.subcategoryId ?? null);
      if (existingRule.template.type === 'transfer') {
        setFromAccountId(existingRule.template.accountId ?? null);
        setToAccountId(existingRule.template.toAccountId ?? null);
      } else {
        setSelectedAccountId(existingRule.template.accountId ?? null);
      }
      setFrequency(existingRule.frequency);
      setNextDueDate(existingRule.nextDueDate);
      setActive(existingRule.active);
    }
  }, [existingRule, settings.language]);

  const isTransfer = type === 'transfer';
  const isExpense = type === 'expense';

  const activeAccounts = useMemo(
    () => bankAccounts.filter((a) => !a.archived),
    [bankAccounts]
  );

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId),
    [categories, selectedCategoryId]
  );

  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    setSelectedCategoryId(null);
    setSelectedSubcategoryId(null);
    setSelectedAccountId(null);
    setFromAccountId(null);
    setToAccountId(null);
  };

  const handleCategorySelect = (categoryId: string) => {
    Haptics.selectionAsync();
    setSelectedCategoryId(categoryId);
    setSelectedSubcategoryId(null);
  };

  const handleSubcategorySelect = (subcategoryId: string) => {
    Haptics.selectionAsync();
    setSelectedSubcategoryId(subcategoryId);
  };

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (event.type === 'dismissed') return;
    if (selectedDate) {
      // Mediodía local: evita que el día cambie al convertir entre zonas horarias.
      setNextDueDate(toLocalNoonISO(selectedDate));
    }
  };

  const handleSave = () => {
    const trimmedName = name.trim();
    const parsedAmount = parseAmount(amount);

    if (!trimmedName) {
      Alert.alert(t('common.error'), t('recurring.errors.name'));
      return false;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert(t('common.error'), t('recurring.errors.amount'));
      return false;
    }

    if (isTransfer) {
      if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
        Alert.alert(t('common.error'), t('recurring.errors.accounts'));
        return false;
      }
    } else if (!selectedCategoryId) {
      Alert.alert(t('common.error'), t('recurring.errors.category'));
      return false;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const template = {
      type,
      amount: parsedAmount,
      concept: concept.trim() || trimmedName,
      categoryId: !isTransfer ? selectedCategoryId ?? undefined : undefined,
      subcategoryId: !isTransfer ? selectedSubcategoryId ?? undefined : undefined,
      accountId: isTransfer ? fromAccountId ?? undefined : selectedAccountId ?? undefined,
      toAccountId: isTransfer ? toAccountId ?? undefined : undefined,
      scope: isTransfer ? ('personal' as TransactionScope) : scope,
    };

    if (isEditing && ruleId) {
      updateRecurringRule(ruleId, {
        name: trimmedName,
        template,
        frequency,
        nextDueDate: toLocalNoonISO(nextDueDate),
        active,
      });
    } else {
      addRecurringRule({
        name: trimmedName,
        template,
        frequency,
        nextDueDate: toLocalNoonISO(nextDueDate),
        active,
      });
    }

    navigation.goBack();
  };

  const handleDelete = () => {
    if (!ruleId) return;
    Alert.alert(t('common.delete'), t('recurring.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          deleteRecurringRule(ruleId);
          navigation.goBack();
        },
      },
    ]);
  };

  const canSave =
    name.trim().length > 0 &&
    parseAmount(amount) > 0 &&
    (isTransfer
      ? !!fromAccountId && !!toAccountId && fromAccountId !== toAccountId
      : !!selectedCategoryId);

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
            hitSlop={4}
          >
            <Ionicons name="close" size={28} color={theme.text} />
          </Pressable>
          <Text style={styles.title}>
            {isEditing ? t('recurring.editTitle') : t('recurring.addTitle')}
          </Text>
          <View style={styles.closeButton} />
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Name */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('recurring.name')}</Text>
            <TextInput
              style={styles.textInput}
              value={name}
              onChangeText={setName}
              placeholder={t('recurring.namePlaceholder')}
              placeholderTextColor={theme.textSecondary}
            />
          </View>

          {/* Type */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('recurring.type')}</Text>
            <SegmentedControl
              value={type}
              onChange={handleTypeChange}
              options={[
                { value: 'expense', label: t('recurring.typeExpense') },
                { value: 'income', label: t('recurring.typeIncome') },
                { value: 'transfer', label: t('recurring.typeTransfer') },
              ]}
            />
          </View>

          {/* Amount */}
          <AmountInput
            value={amount}
            onChangeText={setAmount}
            type={type === 'income' ? 'income' : 'expense'}
          />

          {/* Concept */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('recurring.concept')}</Text>
            <TextInput
              style={styles.textInput}
              value={concept}
              onChangeText={setConcept}
              placeholder={t('recurring.conceptPlaceholder')}
              placeholderTextColor={theme.textSecondary}
            />
          </View>

          {!isTransfer && (
            <>
              {/* Scope */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('recurring.scope')}</Text>
                <SegmentedControl
                  value={scope}
                  onChange={setScope}
                  options={[
                    { value: 'personal', label: t('recurring.scopePersonal') },
                    { value: 'business', label: t('recurring.scopeBusiness') },
                  ]}
                />
              </View>

              {/* Category */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('recurring.category')}</Text>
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

              {/* Subcategory */}
              {selectedCategory && selectedCategory.subcategories.length > 0 && (
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>{t('recurring.subcategory')}</Text>
                  <View style={styles.chipContainer}>
                    {selectedCategory.subcategories.map((sub) => (
                      <Chip
                        key={sub.id}
                        label={settings.language === 'es' ? sub.name : sub.nameEn}
                        selected={selectedSubcategoryId === sub.id}
                        onPress={() => handleSubcategorySelect(sub.id)}
                        color={selectedCategory.color}
                      />
                    ))}
                  </View>
                </View>
              )}

              {/* Account */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('recurring.account')}</Text>
                <View style={styles.chipContainer}>
                  <Chip
                    label={t('recurring.noAccount')}
                    selected={selectedAccountId === null}
                    onPress={() => setSelectedAccountId(null)}
                  />
                  {activeAccounts.map((account) => (
                    <Chip
                      key={account.id}
                      label={account.name}
                      selected={selectedAccountId === account.id}
                      onPress={() => setSelectedAccountId(account.id)}
                    />
                  ))}
                </View>
              </View>
            </>
          )}

          {isTransfer && (
            <>
              {activeAccounts.length < 2 && (
                <Text style={styles.warningText}>{t('recurring.needTwoAccounts')}</Text>
              )}

              {/* From Account */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('recurring.fromAccount')}</Text>
                <View style={styles.chipContainer}>
                  {activeAccounts
                    .filter((account) => account.id !== toAccountId)
                    .map((account) => (
                      <Chip
                        key={account.id}
                        label={account.name}
                        selected={fromAccountId === account.id}
                        onPress={() => setFromAccountId(account.id)}
                      />
                    ))}
                </View>
              </View>

              {/* To Account */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('recurring.toAccount')}</Text>
                <View style={styles.chipContainer}>
                  {activeAccounts
                    .filter((account) => account.id !== fromAccountId)
                    .map((account) => (
                      <Chip
                        key={account.id}
                        label={account.name}
                        selected={toAccountId === account.id}
                        onPress={() => setToAccountId(account.id)}
                      />
                    ))}
                </View>
              </View>
            </>
          )}

          {/* Frequency */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('recurring.frequency.label')}</Text>
            <View style={styles.chipContainer}>
              {FREQUENCIES.map((freq) => (
                <Chip
                  key={freq}
                  label={t(`recurring.frequency.${freq}`)}
                  selected={frequency === freq}
                  onPress={() => setFrequency(freq)}
                />
              ))}
            </View>
          </View>

          {/* Next due date */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('recurring.nextDueDate')}</Text>
            <Pressable
              style={styles.dateInput}
              accessibilityRole="button"
              accessibilityLabel={`${t('recurring.nextDueDate')}: ${formatDateLong(nextDueDate, locale)}`}
              onPress={() => {
                Haptics.selectionAsync();
                setShowDatePicker((prev) => !prev);
              }}
            >
              <Text style={styles.dateText}>{formatDateLong(nextDueDate, locale)}</Text>
              <Ionicons name="calendar-outline" size={20} color={theme.textSecondary} />
            </Pressable>
            {showDatePicker && (
              <View style={Platform.OS === 'ios' ? styles.iosPickerContainer : undefined}>
                <DateTimePicker
                  value={new Date(nextDueDate)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={handleDateChange}
                />
                {Platform.OS === 'ios' && (
                  <Pressable
                    style={styles.doneButton}
                    onPress={() => setShowDatePicker(false)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.doneButtonText}>{t('recurring.done')}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>

          {/* Active */}
          <View style={[styles.inputContainer, styles.activeRow]}>
            <Text style={styles.label}>{t('recurring.active')}</Text>
            <Switch
              value={active}
              onValueChange={(value) => {
                Haptics.selectionAsync();
                setActive(value);
              }}
              trackColor={{ false: theme.border, true: theme.primaryLight }}
              thumbColor={active ? theme.primary : '#f4f3f4'}
              accessibilityLabel={t('recurring.active')}
            />
          </View>
        </ScrollView>

        {/* Save Button */}
        <View style={styles.footer}>
          <Pressable
            style={[
              styles.saveButton,
              isExpense
                ? styles.expenseButton
                : isTransfer
                  ? styles.transferButton
                  : styles.incomeButton,
              (!canSave || locked) && styles.disabledButton,
            ]}
            onPress={() => run(handleSave)}
            disabled={!canSave || locked}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave || locked }}
          >
            <Text style={styles.saveButtonText}>{t('common.save')}</Text>
          </Pressable>
          {isEditing && existingRule && (
            <Pressable
              style={styles.deleteButton}
              onPress={handleDelete}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={18} color={theme.expense} />
              <Text style={styles.deleteButtonText}>{t('common.delete')}</Text>
            </Pressable>
          )}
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
    paddingBottom: 40,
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
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  warningText: {
    fontSize: 13,
    color: theme.warning,
    marginBottom: 16,
  },
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  dateText: {
    fontSize: 16,
    color: theme.text,
  },
  iosPickerContainer: {
    backgroundColor: theme.card,
    borderRadius: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  doneButton: {
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  doneButtonText: {
    color: theme.primary,
    fontWeight: '600',
    fontSize: 16,
  },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footer: {
    padding: 20,
    paddingBottom: 34,
    backgroundColor: theme.background,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  saveButton: {
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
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
    fontSize: 18,
    fontWeight: '700',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    minHeight: 44,
  },
  deleteButtonText: {
    color: theme.expense,
    fontSize: 16,
    fontWeight: '600',
  },
});
