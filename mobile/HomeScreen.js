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
import MangaFormModal from './components/MangaFormModal';
import { colors, fonts } from './theme';
import { useWallpaperScroll } from './Wallpaper';

function Header({ total, completed, onAdd, saving }) {
  return (
    <View style={styles.header} testID="screen-header">
      <View style={styles.eyebrowRow}>
        <Text style={styles.eyebrow}>MANGA SHELF / 01</Text>
        <Pressable
          testID="add-button"
          accessibilityRole="button"
          disabled={saving}
          onPress={onAdd}
          style={({ pressed }) => [
            styles.addButton,
            saving && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.addText}>＋ Добавить</Text>
        </Pressable>
      </View>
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

function AccountBar({
  user,
  authLoading,
  navigation,
  accountBusy,
  onLogout,
  onSwitchAccount,
}) {
  const isAdmin = user && user.role === 'admin';
  return (
    <>
      <View style={styles.accountBar} testID="account-bar">
        <View style={styles.accountIdentity}>
        <Text style={styles.accountEyebrow}>
          {user ? 'АККАУНТ' : 'ГОСТЬ'}
        </Text>
        <Text
          testID="account-name"
          style={styles.accountName}
          numberOfLines={1}
        >
          {authLoading
            ? 'Проверка…'
            : user
              ? user.username
              : 'Вход не выполнен'}
        </Text>
        {user ? (
          <Text style={styles.accountRole}>
            {isAdmin ? 'Администратор' : 'Читатель'}
          </Text>
        ) : null}
      </View>
      <View style={styles.accountActions}>
        <Pressable
          testID="account-catalog"
          accessibilityRole="button"
          onPress={() => navigation.navigate('Catalog')}
          style={styles.accountButton}
        >
          <Text style={styles.accountButtonText}>Каталог</Text>
        </Pressable>
        <Pressable
          testID={user ? 'account-profile' : 'account-login'}
          accessibilityRole="button"
          onPress={() => navigation.navigate(user ? 'Profile' : 'Login')}
          style={styles.accountButton}
        >
          <Text style={styles.accountButtonText}>
            {user ? 'Профиль' : 'Войти'}
          </Text>
        </Pressable>
        {!user ? (
          <Pressable
            testID="account-register"
            accessibilityRole="button"
            onPress={() => navigation.navigate('Register')}
            style={styles.accountButton}
          >
            <Text style={styles.accountButtonText}>Регистрация</Text>
          </Pressable>
        ) : null}
        {isAdmin ? (
          <Pressable
            testID="account-admin"
            accessibilityRole="button"
            onPress={() => navigation.navigate('Admin')}
            style={[styles.accountButton, styles.accountButtonAdmin]}
          >
            <Text style={styles.accountAdminText}>Админка</Text>
          </Pressable>
        ) : null}
        </View>
      </View>
      {user ? (
        <View style={styles.accountSwitchRow}>
          <Pressable
            testID="account-switch"
            accessibilityRole="button"
            disabled={accountBusy}
            onPress={onSwitchAccount}
            style={({ pressed }) => [
              styles.accountSwitchButton,
              accountBusy && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.accountSwitchText}>Сменить аккаунт</Text>
          </Pressable>
          <Pressable
            testID="account-logout"
            accessibilityRole="button"
            disabled={accountBusy}
            onPress={onLogout}
            style={({ pressed }) => [
              styles.accountLogoutButton,
              accountBusy && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.accountLogoutText}>Выйти</Text>
          </Pressable>
        </View>
      ) : null}
    </>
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
          style={({ pressed }) => [styles.emptyReset, pressed && styles.pressed]}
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
      message="Нажмите «+ Добавить», чтобы создать первую запись."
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

export default function HomeScreen({
  navigation,
  books,
  saveBooks,
  saving,
  saveError,
  user,
  authLoading,
  auth,
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [sortMode, setSortMode] = useState('original');

  const [formVisible, setFormVisible] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [accountBusy, setAccountBusy] = useState(false);
  const onWallpaperScroll = useWallpaperScroll();
  const webViewportHeight =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.innerHeight
      : undefined;

  const total = books.length;
  const completed = books.filter((item) => item.completed).length;

  const categories = useMemo(() => {
    const unique = Array.from(new Set(books.map((item) => item.subject))).sort(
      (a, b) => a.localeCompare(b, 'ru'),
    );
    return [
      { value: 'all', label: 'Все категории' },
      ...unique.map((subject) => ({ value: subject, label: subject })),
    ];
  }, [books]);

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = books.filter((item) => {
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
    const compareTitle = (a, b) =>
      a.title.localeCompare(b.title, 'ru', { sensitivity: 'base' });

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
  }, [books, query, category, status, sortMode]);

  async function logoutAccount() {
    if (accountBusy) return;
    setAccountBusy(true);
    await auth.logout();
    setAccountBusy(false);
    navigation.navigate('Home');
  }

  async function switchAccount() {
    if (accountBusy) return;
    setAccountBusy(true);
    await auth.logout();
    setAccountBusy(false);
    navigation.reset({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'Login' }],
    });
  }

  function openAdd() {
    if (saving) return;
    setFormSession((session) => session + 1);
    setFormVisible(true);
  }

  function closeForm() {
    if (saving) return;
    setFormVisible(false);
  }

  async function handleAdd(values) {
    const nextId =
      books.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
    const saved = await saveBooks([...books, { id: nextId, ...values }]);
    if (saved) setFormVisible(false);
    return saved;
  }

  async function handleDelete(item) {
    const nextBooks = books.filter((candidate) => candidate.id !== item.id);
    await saveBooks(nextBooks);
  }

  function resetFilters() {
    setQuery('');
    setCategory('all');
    setStatus('all');
    setSortMode('original');
  }

  const listEmpty =
    books.length === 0 ? <EmptyList /> : <NotFound onReset={resetFilters} />;

  return (
    <SafeAreaView
      testID="home-screen"
      style={[
        styles.safeArea,
        Platform.OS === 'web'
          ? {
              flexGrow: 0,
              flexShrink: 0,
              flexBasis: 'auto',
              height: webViewportHeight,
            }
          : null,
      ]}
    >
      <View style={styles.screen}>
        <FlatList
          testID="manga-list"
          style={styles.list}
          onScroll={onWallpaperScroll}
          scrollEventThrottle={16}
          data={visible}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <MangaCard
              item={item}
              disabled={saving}
              onOpen={(selected) =>
                navigation.navigate('Details', { id: selected.id })
              }
              onDelete={handleDelete}
            />
          )}
          ListHeaderComponent={
            <>
              <Header
                total={total}
                completed={completed}
                onAdd={openAdd}
                saving={saving}
              />
              <AccountBar
                user={user}
                authLoading={authLoading}
                navigation={navigation}
                accountBusy={accountBusy}
                onLogout={logoutAccount}
                onSwitchAccount={switchAccount}
              />
              <Pressable
                testID="home-read"
                accessibilityRole="button"
                onPress={() => navigation.navigate('Catalog')}
                style={({ pressed }) => [
                  styles.readButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.readButtonText}>ЧИТАТЬ МАНГУ →</Text>
                <Text style={styles.readButtonHint}>
                  каталог сайта: главы, отзывы, прогресс
                </Text>
              </Pressable>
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
              {saveError ? (
                <Text testID="save-error" style={styles.saveError}>
                  {saveError}
                </Text>
              ) : null}
            </>
          }
          ListEmptyComponent={listEmpty}
          ListFooterComponent={
            <Text style={styles.footer}>AsyncStorage · локальные данные</Text>
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      </View>

      <MangaFormModal
        key={formSession}
        visible={formVisible}
        item={null}
        defaultSubject={category !== 'all' ? category : ''}
        onClose={closeForm}
        onSave={handleAdd}
        saving={saving}
        saveError={saveError}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  screen: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    paddingBottom: 34,
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'web' ? 26 : 10,
  },
  header: {
    paddingBottom: 12,
  },
  accountBar: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 12,
  },
  accountIdentity: {
    flex: 1,
    paddingRight: 8,
  },
  accountEyebrow: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 8,
    letterSpacing: 1,
  },
  accountName: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  accountRole: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 8,
    marginTop: 2,
  },
  accountActions: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  accountButton: {
    borderColor: colors.border,
    borderWidth: 1,
    marginLeft: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  accountButtonAdmin: {
    borderColor: colors.red,
  },
  accountButtonText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 8,
  },
  accountAdminText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 8,
    fontWeight: '700',
  },
  accountSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 16,
    marginTop: -8,
  },
  accountSwitchButton: {
    borderColor: colors.border,
    borderWidth: 1,
    marginRight: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  accountSwitchText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 8,
  },
  accountLogoutButton: {
    borderColor: colors.red,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  accountLogoutText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 8,
    fontWeight: '700',
  },
  readButton: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    marginBottom: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  readButtonText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  readButtonHint: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 8,
    marginTop: 4,
    opacity: 0.65,
  },
  eyebrowRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.6,
  },
  addButton: {
    borderColor: colors.red,
    borderRadius: 2,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  addText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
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
  saveError: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 10,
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
  emptyResetText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
