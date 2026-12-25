import { StatusBar } from 'expo-status-bar';
import {
  FlatList,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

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

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>СПИСОК ЧТЕНИЯ</Text>
        <Text style={styles.sectionCount}>{total} записей</Text>
      </View>
      <View style={styles.rule} />
    </View>
  );
}

function EmptyList() {
  return (
    <View style={styles.empty} testID="empty-state">
      <Text style={styles.emptyNumber}>00</Text>
      <Text style={styles.emptyTitle}>СПИСОК ПУСТ</Text>
      <Text style={styles.emptyText}>
        Добавьте мангу в data.json — карточки появятся здесь.
      </Text>
    </View>
  );
}

export default function App() {
  const total = initialData.length;
  const completed = initialData.filter((item) => item.completed).length;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.screen}>
        <FlatList
          testID="manga-list"
          data={initialData}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <MangaCard item={item} />}
          ListHeaderComponent={<Header total={total} completed={completed} />}
          ListEmptyComponent={<EmptyList />}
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
    marginBottom: 26,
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
  sectionHead: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  sectionCount: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  rule: {
    backgroundColor: colors.red,
    height: 2,
    width: 64,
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
    paddingVertical: 48,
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
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  emptyText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
});
