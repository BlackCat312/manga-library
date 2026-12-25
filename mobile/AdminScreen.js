import { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AdminMangaFormModal from './components/AdminMangaFormModal';
import { apiRequest, firstError } from './api';
import { colors, fonts } from './theme';
import { useWallpaperScroll } from './Wallpaper';

export default function AdminScreen({ user }) {
  const onWallpaperScroll = useWallpaperScroll();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [formVisible, setFormVisible] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'admin') return undefined;
    let active = true;

    async function load() {
      const response = await apiRequest('/api/manga?per_page=100');
      if (!active) return;
      if (response.ok && response.data) {
        setItems(response.data.items || []);
        setError('');
      } else {
        setError(firstError(response.errors, 'Не удалось загрузить каталог.'));
      }
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [reloadKey, user]);

  function refresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  function openAdd() {
    if (saving) return;
    setSaveError('');
    setEditing(null);
    setFormSession((session) => session + 1);
    setFormVisible(true);
  }

  function openEdit(item) {
    if (saving) return;
    setSaveError('');
    setEditing(item);
    setFormSession((session) => session + 1);
    setFormVisible(true);
  }

  async function handleSave(values) {
    setSaving(true);
    setSaveError('');
    const response = await apiRequest(
      editing ? `/api/manga/${editing.id}` : '/api/manga',
      {
        method: editing ? 'PUT' : 'POST',
        body: values,
      },
    );
    setSaving(false);

    if (!response.ok) {
      setSaveError(firstError(response.errors, 'Не удалось сохранить мангу.'));
      return false;
    }

    setFormVisible(false);
    setEditing(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
    return true;
  }

  async function handleDelete(item) {
    if (saving) return;
    setSaving(true);
    const response = await apiRequest(`/api/manga/${item.id}`, {
      method: 'DELETE',
    });
    setSaving(false);
    if (!response.ok) {
      setError(firstError(response.errors, 'Не удалось удалить мангу.'));
      return;
    }
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  if (!user || user.role !== 'admin') {
    return (
      <View style={styles.denied}>
        <Text style={styles.deniedTitle}>Доступ запрещён</Text>
        <Text style={styles.deniedText}>
          Управление каталогом доступно только аккаунту с ролью
          «Администратор».
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={items}
        onScroll={onWallpaperScroll}
        scrollEventThrottle={16}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <View style={styles.introRow}>
              <View style={styles.introText}>
                <Text style={styles.eyebrow}>ADMIN / CATALOGUE</Text>
                <Text style={styles.heading}>Управление каталогом</Text>
                <Text style={styles.subtitle}>{items.length} тайтлов</Text>
              </View>
              <Pressable
                testID="admin-add"
                accessibilityRole="button"
                disabled={saving}
                onPress={openAdd}
                style={styles.addButton}
              >
                <Text style={styles.addText}>＋ Добавить</Text>
              </Pressable>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {loading ? <Text style={styles.muted}>Загрузка…</Text> : null}
          </>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardMain}>
              <Text style={styles.cardGenre}>{item.genre.toUpperCase()}</Text>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardMeta}>
                {item.author} · {item.year} · {item.status_label}
              </Text>
            </View>
            <View style={styles.actions}>
              <Pressable
                testID={`admin-edit-${item.id}`}
                accessibilityRole="button"
                disabled={saving}
                onPress={() => openEdit(item)}
                style={styles.actionButton}
              >
                <Text style={styles.editText}>Изменить</Text>
              </Pressable>
              <Pressable
                testID={`admin-delete-${item.id}`}
                accessibilityRole="button"
                disabled={saving}
                onPress={() => handleDelete(item)}
                style={styles.actionButton}
              >
                <Text style={styles.deleteText}>Удалить</Text>
              </Pressable>
            </View>
          </View>
        )}
        ListFooterComponent={
          <Pressable
            testID="admin-refresh"
            accessibilityRole="button"
            onPress={refresh}
            style={styles.refreshButton}
          >
            <Text style={styles.refreshText}>Обновить каталог</Text>
          </Pressable>
        }
      />

      <AdminMangaFormModal
        key={formSession}
        visible={formVisible}
        item={editing}
        onClose={() => {
          if (!saving) {
            setFormVisible(false);
            setEditing(null);
            setSaveError('');
          }
        }}
        onSave={handleSave}
        saving={saving}
        saveError={saveError}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  content: {
    paddingBottom: 36,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  introRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  introText: {
    flex: 1,
    paddingRight: 10,
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 6,
  },
  heading: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 35,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    marginTop: 2,
  },
  addButton: {
    borderColor: colors.red,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  addText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderLeftColor: colors.cyan,
    borderLeftWidth: 3,
    borderWidth: 1,
    marginBottom: 10,
    padding: 12,
  },
  cardMain: {
    marginBottom: 9,
  },
  cardGenre: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1,
  },
  cardTitle: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 27,
    marginBottom: 3,
    marginTop: 3,
  },
  cardMeta: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
  },
  actions: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingTop: 8,
  },
  actionButton: {
    marginRight: 18,
  },
  editText: {
    color: colors.cyan,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  deleteText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  refreshButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 8,
    paddingVertical: 10,
  },
  refreshText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  error: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 8,
  },
  muted: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    marginBottom: 8,
  },
  denied: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  deniedTitle: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 30,
    fontWeight: '800',
    marginBottom: 8,
  },
  deniedText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
});
