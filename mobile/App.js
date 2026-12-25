import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import FilterBar from './components/FilterBar';
import MangaCard from './components/MangaCard';
import initialData from './data.json';
import { colors, fonts } from './theme';

function Header({ total, completed }) {
  return (
    <View style={styles.header} testID="screen-header">
      <Text style={styles.eyebrow}>MANGA SHELF / 01</Text>
      <Text style={styles.heading}>МАНГА-ПОЛКА</Text>
      <Text style={styles.subtitle}>Личный список чтения</Text>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{total}</Text>
          <Text style={styles.statLabel}>ТАЙТЛОВ</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{completed}</Text>
          <Text style={styles.statLabel}>ПРОЧИТАНО</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{total - completed}</Text>
          <Text style={styles.statLabel}>В ПЛАНАХ</Text>
        </View>
      </View>
    </View>
  );
}

function EmptyState({ code, title, message, testID, onReset }) {
  return (
    <View style={styles.empty} testID={testID}>
      <Text style={styles.emptyNumber}>{code}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{message}</Text>
      {onReset ? (
        <Pressable
          accessibilityRole="button"
          onPress={onReset}
          style={({ pressed }) => [styles.emptyReset, pressed && styles.emptyResetPressed]}
        >
          <Text style={styles.emptyResetText}>Сбросить</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function EmptyList() {
  return (
    <EmptyState
      code="00"
      title="Список пуст"
      message="Добавьте мангу в data.json — карточки появятся здесь."
      testID="empty-state"
    />
  );
}

function NotFound({ onReset }) {
  return (
    <EmptyState
      code="0"
      title="Ничего не найдено"
      message="Измените запрос или сбросьте фильтры."
      testID="not-found-state"
      onReset={onReset}
    />
  );
}

export default function App() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [sortMode, setSortMode] = useState('original');

  const total = initialData.length;
  const completed = initialData.filter((item) => item.completed).length;

  const categories = useMemo(() => {
    const unique = Array.from(new Set(initialData.map((item) => item.subject)))
      .sort((a, b) => a.localeCompare(b, 'ru'));
    return [
      { value: 'all', label: 'Все категории' },
      ...unique.map((subject) => ({ value: subject, label: subject })),
    ];
  }, []);

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = initialData.filter((item) => {
      if (
        normalizedQuery &&
        !item.title.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }
      if (category !== 'all' && item.subject !== category) return false;
      if (status === 'done' && !item.completed) return false;
      if (status === 'not-done' && item.completed) return false;
      return true;
    });

    if (sortMode === 'original') return filtered;

    const sorted = [...filtered];
    const compareTitle = (a, b) => a.title.localeCompare(b.title, 'ru', { sensitivity: 'base' });

    if (sortMode === 'title-asc') {
      sorted.sort(compareTitle);
    } else if (sortMode === 'title-desc') {
      sorted.sort((a, b) => compareTitle(b, a));
    } else if (sortMode === 'hours-asc') {
      sorted.sort(
        (a, b) => a.estimatedHours - b.estimatedHours || compareTitle(a, b),
      );
    } else if (sortMode === 'hours-desc') {
      sorted.sort(
        (a, b) => b.estimatedHours - a.estimatedHours || compareTitle(a, b),
      );
    }

    return sorted;
  }, [query, category, status, sortMode]);

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setStatus('all');
    setSortMode('original');
  };

  const listEmpty =
    initialData.length === 0 ? <EmptyList /> : <NotFound onReset={resetFilters} />;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.screen}>
        <FlatList
          testID="manga-list"
          data={visible}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <MangaCard item={item} />}
          ListHeaderComponent={
            <>
              <Header total={total} completed={completed} />
              <FilterBar
                query={query}
                onChangeQuery={setQuery}
                categories={categories}
                category={category}
                onChangeCategory={setCategory}
                status={status}
                onChangeStatus={setStatus}
                sortMode={sortMode}
                onChangeSortMode={setSortMode}
                onReset={resetFilters}
                foundCount={visible.length}
                totalCount={total}
              />
            </>
          }
          ListEmptyComponent={listEmpty}
          ListFooterComponent={
            <Text style={styles.footer}>data.json · локальные данные</Text>
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: colors.background,
    flex: 1,
  },
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  listContent: {
    paddingBottom: 34,
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'web' ? 26 : 10,
  },
  header: {
    paddingBottom: 12,
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.6,
    marginBottom: 14,
  },
  heading: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 43,
    fontWeight: '800',
    letterSpacing: 0.2,
    lineHeight: 46,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 15,
    marginBottom: 26,
    marginTop: 4,
  },
  stats: {
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    marginBottom: 22,
    paddingVertical: 15,
  },
  stat: {
    flex: 1,
  },
  statValue: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 33,
    fontWeight: '800',
    lineHeight: 35,
  },
  statLabel: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1,
    marginTop: 3,
  },
  separator: {
    height: 12,
  },
  footer: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 0.8,
    paddingTop: 22,
    textAlign: 'center',
  },
  empty: {
    alignItems: 'center',
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1,
    marginTop: 8,
    paddingHorizontal: 24,
    paddingVertical: 42,
  },
  emptyNumber: {
    color: colors.red,
    fontFamily: fonts.display,
    fontSize: 64,
    fontWeight: '800',
    lineHeight: 68,
  },
  emptyTitle: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  emptyText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  emptyReset: {
    borderColor: colors.red,
    borderWidth: 1,
    marginTop: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  emptyResetPressed: {
    opacity: 0.7,
  },
  emptyResetText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
