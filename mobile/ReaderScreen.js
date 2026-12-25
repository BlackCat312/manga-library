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

export default function ReaderScreen({ navigation, route, user }) {
  const onWallpaperScroll = useWallpaperScroll();
  const chapterId = route.params?.id;
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    async function load() {
      const response = await apiRequest(`/api/chapters/${chapterId}`);
      if (!active) return;
      if (!response.ok || !response.data) {
        setError(firstError(response.errors, 'Не удалось открыть главу.'));
        setLoading(false);
        return;
      }

      setDetail(response.data);
      setError('');
      const chapter = response.data.chapter;
      navigation.setOptions({
        title: `Глава ${chapter.chapter_number}`,
      });

      await apiRequest('/api/readings', {
        method: 'POST',
        body: {
          manga_id: Number(chapter.manga_id),
          last_chapter: Number(chapter.chapter_number),
        },
      });
      if (active) setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [chapterId, navigation, user]);

  if (!user) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerTitle}>Нужен аккаунт</Text>
        <Text style={styles.muted}>
          Войдите, чтобы читать главы и сохранять прогресс на сайте.
        </Text>
        <Pressable
          testID="reader-login"
          accessibilityRole="button"
          onPress={() => navigation.navigate('Login')}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryText}>Войти</Text>
        </Pressable>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Загрузка главы…</Text>
      </View>
    );
  }

  if (error || !detail) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error || 'Глава не найдена.'}</Text>
        <Pressable
          testID="reader-back"
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>Назад</Text>
        </Pressable>
      </View>
    );
  }

  const chapter = detail.chapter;
  const paragraphs = detail.paragraphs || [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScroll={onWallpaperScroll}
      scrollEventThrottle={16}
    >
      <Text style={styles.eyebrow}>
        {String(chapter.manga_title || route.params?.mangaTitle || '').toUpperCase()}
      </Text>
      <Text testID="reader-chapter-title" style={styles.title}>
        {chapter.title}
      </Text>
      <Text style={styles.meta}>
        Глава {chapter.chapter_number} из {detail.chapter_count} ·{' '}
        {detail.word_count} слов · {detail.reading_minutes} мин
      </Text>

      <View style={styles.paper}>
        {paragraphs.map((paragraph, index) => (
          <Text key={index} style={styles.paragraph}>
            {paragraph}
          </Text>
        ))}
      </View>

      <View style={styles.navRow}>
        {detail.previous_chapter ? (
          <Pressable
            testID="reader-previous"
            accessibilityRole="button"
            onPress={() =>
              navigation.replace('Reader', {
                id: detail.previous_chapter.id,
                mangaTitle: chapter.manga_title,
              })
            }
            style={styles.navButton}
          >
            <Text style={styles.navText}>
              ← Глава {detail.previous_chapter.chapter_number}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.navButton} />
        )}
        {detail.next_chapter ? (
          <Pressable
            testID="reader-next"
            accessibilityRole="button"
            onPress={() =>
              navigation.replace('Reader', {
                id: detail.next_chapter.id,
                mangaTitle: chapter.manga_title,
              })
            }
            style={styles.navButton}
          >
            <Text style={styles.navText}>
              Глава {detail.next_chapter.chapter_number} →
            </Text>
          </Pressable>
        ) : (
          <View style={styles.navButton} />
        )}
      </View>

      <Pressable
        testID="reader-back"
        accessibilityRole="button"
        onPress={() => navigation.goBack()}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryText}>Назад к тайтлу</Text>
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
  centerTitle: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 30,
    fontWeight: '800',
    marginBottom: 8,
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 34,
    fontWeight: '800',
    lineHeight: 38,
  },
  meta: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    lineHeight: 15,
    marginBottom: 18,
    marginTop: 6,
  },
  paper: {
    backgroundColor: colors.paper,
    paddingHorizontal: 18,
    paddingVertical: 22,
  },
  paragraph: {
    color: colors.ink,
    fontFamily: 'serif',
    fontSize: 16,
    lineHeight: 26,
    marginBottom: 16,
  },
  navRow: {
    flexDirection: 'row',
    marginTop: 16,
  },
  navButton: {
    borderColor: colors.border,
    borderWidth: 1,
    flex: 1,
    marginHorizontal: 3,
    paddingVertical: 10,
  },
  navText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 9,
    textAlign: 'center',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    marginTop: 18,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  primaryText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 12,
    paddingVertical: 10,
  },
  secondaryText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  muted: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 12,
    textAlign: 'center',
  },
  error: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 14,
    textAlign: 'center',
  },
});
