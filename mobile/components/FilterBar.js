import { useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, fonts } from '../theme';

const STATUS_OPTIONS = [
  { value: 'all', label: 'Все' },
  { value: 'done', label: 'Прочитано' },
  { value: 'not-done', label: 'Не прочитано' },
];

const SORT_OPTIONS = [
  { value: 'original', label: 'Исходный' },
  { value: 'title-asc', label: 'Название А–Я' },
  { value: 'title-desc', label: 'Название Я–А' },
  { value: 'hours-asc', label: 'Время чтения ↑' },
  { value: 'hours-desc', label: 'Время чтения ↓' },
];

function Chip({ label, active, onPress, testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        pressed && styles.chipPressed,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.chipText, active && styles.chipTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ChipRow({ children, scrollRef }) {
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.chips}
    >
      {children}
    </ScrollView>
  );
}

function ChipWrap({ children }) {
  return <View style={styles.chipsWrap}>{children}</View>;
}

export default function FilterBar({
  query,
  onChangeQuery,
  categories,
  category,
  onChangeCategory,
  status,
  onChangeStatus,
  sortMode,
  onChangeSortMode,
  onReset,
  foundCount,
  totalCount,
}) {
  const categoryRowRef = useRef(null);

  useEffect(() => {
    if (category === 'all') {
      categoryRowRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [category]);

  return (
    <View style={styles.container}>
      <View style={styles.resultRow}>
        <View style={styles.resultTitle}>
          <Text style={styles.sectionTitle}>СПИСОК ЧТЕНИЯ</Text>
          <Text testID="found-count" style={styles.count}>
            Найдено: {foundCount} из {totalCount}
          </Text>
        </View>
        <Pressable
          testID="reset-button"
          accessibilityRole="button"
          onPress={onReset}
          style={({ pressed }) => [styles.resetButton, pressed && styles.chipPressed]}
        >
          <Text style={styles.resetText}>Сбросить</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>ПОИСК</Text>
      <TextInput
        testID="search-input"
        value={query}
        onChangeText={onChangeQuery}
        placeholder="Поиск по названию"
        placeholderTextColor={colors.dim}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        selectionColor={colors.red}
        style={styles.searchInput}
      />

      <Text style={styles.label}>КАТЕГОРИЯ</Text>
      <ChipRow scrollRef={categoryRowRef}>
        {categories.map((option) => (
          <Chip
            key={option.value}
            testID={`category-${option.value}`}
            label={option.label}
            active={category === option.value}
            onPress={() => onChangeCategory(option.value)}
          />
        ))}
      </ChipRow>

      <Text style={styles.label}>СТАТУС</Text>
      <ChipRow>
        {STATUS_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            testID={`status-${option.value}`}
            label={option.label}
            active={status === option.value}
            onPress={() => onChangeStatus(option.value)}
          />
        ))}
      </ChipRow>

      <Text style={styles.label}>СОРТИРОВКА</Text>
      <ChipWrap>
        {SORT_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            testID={`sort-${option.value}`}
            label={option.label}
            active={sortMode === option.value}
            onPress={() => onChangeSortMode(option.value)}
          />
        ))}
      </ChipWrap>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 8,
  },
  resultRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  resultTitle: {
    flex: 1,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  count: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    marginTop: 4,
  },
  resetButton: {
    borderColor: colors.red,
    borderRadius: 2,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  resetText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  label: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1.2,
    marginBottom: 6,
    marginTop: 12,
  },
  searchInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 2,
    borderWidth: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chips: {
    paddingRight: 18,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderColor: colors.border,
    borderRadius: 2,
    borderWidth: 1,
    marginBottom: 8,
    marginRight: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  chipPressed: {
    opacity: 0.7,
  },
  chipText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  chipTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
});
