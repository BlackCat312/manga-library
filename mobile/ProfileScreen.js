import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { apiRequest, firstError } from './api';
import { colors, fonts } from './theme';
import { useWallpaperScroll } from './Wallpaper';

const ROLE_LABELS = {
  admin: 'Администратор',
  user: 'Читатель',
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ru-RU');
}

export default function ProfileScreen({ navigation, auth }) {
  const onWallpaperScroll = useWallpaperScroll();
  const { user } = auth;
  const [readings, setReadings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    async function load() {
      const response = await apiRequest('/api/readings/my');
      if (!active) return;
      if (response.ok && response.data) {
        setReadings(response.data);
        setError('');
      } else {
        setError(firstError(response.errors, 'Не удалось загрузить чтения.'));
      }
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [user]);

  async function refresh() {
    setLoading(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const response = await apiRequest('/api/readings/my');
    if (response.ok && response.data) {
      setReadings(response.data);
      setError('');
    } else {
      setError(firstError(response.errors, 'Не удалось загрузить чтения.'));
    }
    setLoading(false);
  }

  async function logout() {
    await auth.logout();
    navigation.navigate('Home');
  }

  async function switchAccount() {
    await auth.logout();
    navigation.reset({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'Login' }],
    });
  }

  if (!user) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Вы не вошли</Text>
        <Text style={styles.emptyText}>
          Войдите в аккаунт, чтобы увидеть профиль, чтения и избранное.
        </Text>
        <Pressable
          testID="profile-login"
          accessibilityRole="button"
          onPress={() => navigation.navigate('Login')}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryText}>Войти</Text>
        </Pressable>
        <Pressable
          testID="profile-register"
          accessibilityRole="button"
          onPress={() => navigation.navigate('Register')}
          style={styles.registerButton}
        >
          <Text style={styles.registerText}>Регистрация</Text>
        </Pressable>
      </View>
    );
  }

  const items = readings?.items || [];
  const stats = readings?.stats;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScroll={onWallpaperScroll}
      scrollEventThrottle={16}
    >
      <Text style={styles.eyebrow}>ACCOUNT / {ROLE_LABELS[user.role] || user.role}</Text>
      <Text testID="profile-username" style={styles.username}>
        {user.username}
      </Text>
      <Text style={styles.email}>{user.email}</Text>

      <View style={styles.infoGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.infoLabel}>РОЛЬ</Text>
          <Text style={styles.infoValue}>
            {ROLE_LABELS[user.role] || user.role}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.infoLabel}>С НАМИ С</Text>
          <Text style={styles.infoValue}>{formatDate(user.created_at)}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{stats?.total ?? 0}</Text>
          <Text style={styles.statLabel}>В СПИСКЕ</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{stats?.completed_count ?? 0}</Text>
          <Text style={styles.statLabel}>ПРОЧИТАНО</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{stats?.favorite_count ?? 0}</Text>
          <Text style={styles.statLabel}>ИЗБРАННЫХ</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>МОИ ЧТЕНИЯ НА САЙТЕ</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <Text style={styles.muted}>Загрузка…</Text> : null}
      {!loading && items.length === 0 ? (
        <Text style={styles.muted}>
          Пока нет чтений. Откройте «Каталог» и начните читать.
        </Text>
      ) : null}
      {items.map((item) => (
        <View key={item.manga_id} style={styles.readingRow}>
          <View style={styles.readingMain}>
            <Text style={styles.readingTitle}>{item.title}</Text>
            <Text style={styles.readingMeta}>
              {item.genre} · глава {item.last_chapter} из {item.max_chapter}
            </Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.min(100, item.progress_percent || 0)}%` },
                ]}
              />
            </View>
          </View>
          <View style={styles.readingSide}>
            <Text style={styles.percent}>{item.progress_percent}%</Text>
            {item.is_favorite ? (
              <Text style={styles.favorite}>★</Text>
            ) : null}
          </View>
        </View>
      ))}

      <Pressable
        testID="profile-refresh"
        accessibilityRole="button"
        onPress={refresh}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryText}>Обновить</Text>
      </Pressable>
      <Pressable
        testID="profile-catalog"
        accessibilityRole="button"
        onPress={() => navigation.navigate('Catalog')}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryText}>Открыть каталог</Text>
      </Pressable>
      {user.role === 'admin' ? (
        <Pressable
          testID="profile-admin"
          accessibilityRole="button"
          onPress={() => navigation.navigate('Admin')}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>Админка каталога</Text>
        </Pressable>
      ) : null}
      <Pressable
        testID="profile-switch"
        accessibilityRole="button"
        onPress={switchAccount}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryText}>Сменить аккаунт</Text>
      </Pressable>
      <Pressable
        testID="profile-logout"
        accessibilityRole="button"
        onPress={logout}
        style={styles.logoutButton}
      >
        <Text style={styles.logoutText}>Выйти из аккаунта</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  content: {
    paddingBottom: 40,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  empty: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  emptyTitle: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 30,
    fontWeight: '800',
  },
  emptyText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 22,
    marginTop: 8,
    textAlign: 'center',
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  username: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 38,
    fontWeight: '800',
    lineHeight: 42,
  },
  email: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    marginBottom: 18,
    marginTop: 2,
  },
  infoGrid: {
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    paddingVertical: 14,
  },
  infoCell: {
    flex: 1,
  },
  infoLabel: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  infoValue: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  statsRow: {
    borderBottomWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    paddingVertical: 16,
  },
  stat: {
    flex: 1,
  },
  statValue: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 30,
    fontWeight: '800',
  },
  statLabel: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 8,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginBottom: 8,
    marginTop: 22,
  },
  readingRow: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingVertical: 12,
  },
  readingMain: {
    flex: 1,
    paddingRight: 10,
  },
  readingTitle: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
  },
  readingMeta: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    marginTop: 3,
  },
  progressTrack: {
    backgroundColor: colors.border,
    height: 3,
    marginTop: 8,
    width: '100%',
  },
  progressFill: {
    backgroundColor: colors.red,
    height: 3,
  },
  readingSide: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
  },
  percent: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  favorite: {
    color: colors.amber,
    fontSize: 14,
    marginTop: 2,
  },
  muted: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 8,
  },
  error: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 12,
    marginBottom: 8,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  primaryText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
  },
  registerButton: {
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 10,
    paddingHorizontal: 24,
    paddingVertical: 11,
  },
  registerText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 10,
    paddingVertical: 10,
  },
  secondaryText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  logoutButton: {
    alignItems: 'center',
    borderColor: colors.red,
    borderWidth: 1,
    marginTop: 12,
    paddingVertical: 10,
  },
  logoutText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
});
