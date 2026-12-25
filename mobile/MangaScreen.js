import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { apiRequest, assetUrl, firstError } from './api';
import { colors, fonts } from './theme';
import { useWallpaperScroll } from './Wallpaper';

export default function MangaScreen({ navigation, route, user }) {
  const onWallpaperScroll = useWallpaperScroll();
  const mangaId = route.params?.id;
  const [detail, setDetail] = useState(null);
  const [reading, setReading] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      const response = await apiRequest(`/api/manga/${mangaId}`);
      if (!active) return;
      if (!response.ok || !response.data) {
        setError(firstError(response.errors, 'Не удалось открыть тайтл.'));
        setLoading(false);
        return;
      }

      setDetail(response.data);
      setError('');
      if (response.data.manga?.title) {
        navigation.setOptions({ title: response.data.manga.title });
      }

      if (user) {
        const list = await apiRequest('/api/readings/my');
        if (active && list.ok && list.data) {
          setReading(
            (list.data.items || []).find(
              (item) => item.manga_id === Number(mangaId),
            ) || null,
          );
        }
      }

      if (active) setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [mangaId, navigation, reloadKey, user]);

  async function refresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  async function toggleFavorite() {
    if (!user || busy || !detail) return;
    setBusy(true);
    const nextFavorite = !(reading && reading.is_favorite);
    const response = await apiRequest('/api/readings', {
      method: 'POST',
      body: {
        manga_id: Number(mangaId),
        is_favorite: nextFavorite,
      },
    });
    setBusy(false);
    if (response.ok) {
      setReading((current) => ({
        ...(current || {}),
        manga_id: Number(mangaId),
        is_favorite: nextFavorite,
      }));
    }
  }

  function openChapter(chapter) {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    navigation.navigate('Reader', {
      id: chapter.id,
      mangaTitle: detail?.manga?.title,
    });
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Загрузка тайтла…</Text>
      </View>
    );
  }

  if (error || !detail) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error || 'Тайтл не найден.'}</Text>
        <Pressable
          testID="manga-retry"
          onPress={refresh}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

  const manga = detail.manga;
  const chapters = detail.chapters || [];
  const reviews = detail.reviews || [];
  const currentChapter = reading?.last_chapter || 0;
  const resumeChapter = chapters.find(
    (chapter) => chapter.chapter_number === currentChapter,
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScroll={onWallpaperScroll}
      scrollEventThrottle={16}
    >
      <View style={styles.hero}>
        {manga.cover_url ? (
          <Image
            source={{ uri: assetUrl(manga.cover_url) }}
            style={styles.cover}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.coverFallback}>
            <Text style={styles.coverFallbackText}>MANGA</Text>
          </View>
        )}
        <View style={styles.heroMain}>
          <Text style={styles.genre}>{manga.genre.toUpperCase()}</Text>
          <Text style={styles.title}>{manga.title}</Text>
          <Text style={styles.author}>
            {manga.author} · {manga.year}
          </Text>
          <Text style={styles.meta}>
            {manga.status_label || manga.status} · ★{' '}
            {Number(manga.rating || 0).toFixed(1)} · {manga.chapters_count} глав
          </Text>
        </View>
      </View>

      {manga.description ? (
        <Text style={styles.description}>{manga.description}</Text>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          testID="manga-favorite"
          accessibilityRole="button"
          disabled={busy}
          onPress={toggleFavorite}
          style={({ pressed }) => [
            styles.favoriteButton,
            reading?.is_favorite && styles.favoriteButtonActive,
            busy && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.favoriteText,
              reading?.is_favorite && styles.favoriteTextActive,
            ]}
          >
            {reading?.is_favorite ? '★ В ИЗБРАННОМ' : '☆ В ИЗБРАННОЕ'}
          </Text>
        </Pressable>
        {user ? null : (
          <Pressable
            testID="manga-login"
            accessibilityRole="button"
            onPress={() => navigation.navigate('Login')}
            style={styles.loginButton}
          >
            <Text style={styles.loginText}>Войти</Text>
          </Pressable>
        )}
      </View>

      {!user ? (
        <Text style={styles.warning}>
          Войдите, чтобы читать главы, сохранять прогресс и добавлять в
          избранное.
        </Text>
      ) : null}

      {resumeChapter ? (
        <Pressable
          testID="manga-resume"
          accessibilityRole="button"
          onPress={() => openChapter(resumeChapter)}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryText}>
            Продолжить с главы {resumeChapter.chapter_number}
          </Text>
        </Pressable>
      ) : null}

      <Text style={styles.sectionTitle}>ГЛАВЫ</Text>
      {chapters.length === 0 ? (
        <Text style={styles.muted}>Глав пока нет.</Text>
      ) : null}
      {chapters.map((chapter) => (
        <Pressable
          key={chapter.id}
          testID={`manga-chapter-${chapter.id}`}
          accessibilityRole="button"
          onPress={() => openChapter(chapter)}
          style={({ pressed }) => [styles.chapterRow, pressed && styles.pressed]}
        >
          <View style={styles.chapterNumber}>
            <Text style={styles.chapterNumberText}>
              {String(chapter.chapter_number).padStart(2, '0')}
            </Text>
          </View>
          <View style={styles.chapterMain}>
            <Text style={styles.chapterTitle}>{chapter.title}</Text>
            <Text style={styles.chapterMeta}>{chapter.pages_count} стр.</Text>
          </View>
          <Text style={styles.chapterRead}>Читать →</Text>
        </Pressable>
      ))}

      <Text style={styles.sectionTitle}>ОТЗЫВЫ</Text>
      {reviews.length === 0 ? (
        <Text style={styles.muted}>
          Отзывов пока нет. Средняя оценка: {Number(detail.average_rating || 0).toFixed(1)}.
        </Text>
      ) : null}
      {reviews.map((review) => (
        <View key={review.id} style={styles.review}>
          <Text style={styles.reviewHeader}>
            {review.username} · ★ {review.rating}
          </Text>
          <Text style={styles.reviewText}>{review.text}</Text>
        </View>
      ))}

      <Pressable
        testID="manga-refresh"
        accessibilityRole="button"
        onPress={refresh}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryText}>Обновить</Text>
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
  center: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  hero: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  cover: {
    backgroundColor: colors.surface,
    height: 176,
    width: 120,
  },
  coverFallback: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    height: 176,
    justifyContent: 'center',
    width: 120,
  },
  coverFallbackText: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  heroMain: {
    flex: 1,
    paddingLeft: 14,
    paddingTop: 4,
  },
  genre: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 35,
    marginBottom: 5,
    marginTop: 4,
  },
  author: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  meta: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 6,
  },
  description: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 16,
  },
  actions: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  favoriteButton: {
    borderColor: colors.border,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  favoriteButtonActive: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
  },
  favoriteText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    textAlign: 'center',
  },
  favoriteTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  loginButton: {
    borderColor: colors.red,
    borderWidth: 1,
    marginLeft: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  loginText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  warning: {
    color: colors.amber,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 14,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    marginBottom: 8,
    marginTop: 12,
    paddingVertical: 12,
  },
  primaryText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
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
  chapterRow: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingVertical: 11,
  },
  chapterNumber: {
    alignItems: 'center',
    borderColor: colors.border,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    marginRight: 12,
    width: 42,
  },
  chapterNumberText: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 11,
  },
  chapterMain: {
    flex: 1,
  },
  chapterTitle: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
  },
  chapterMeta: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    marginTop: 2,
  },
  chapterRead: {
    color: colors.cyan,
    fontFamily: fonts.mono,
    fontSize: 9,
  },
  review: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    paddingVertical: 10,
  },
  reviewHeader: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 10,
    marginBottom: 4,
  },
  reviewText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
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
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 14,
    textAlign: 'center',
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 16,
    paddingVertical: 10,
  },
  secondaryText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
