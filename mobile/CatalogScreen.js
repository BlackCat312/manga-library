import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { apiRequest, assetUrl, firstError } from './api';
import { colors, fonts } from './theme';
import { useWallpaperScroll } from './Wallpaper';

export default function CatalogScreen({ navigation }) {
  const onWallpaperScroll = useWallpaperScroll();
  const [items, setItems] = useState([]);
  const [genres, setGenres] = useState([]);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      const response = await apiRequest('/api/manga?per_page=100');
      if (!active) return;
      if (response.ok && response.data) {
        setItems(response.data.items || []);
        setGenres(response.data.genres || []);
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
  }, [reloadKey]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (genre && item.genre !== genre) return false;
      if (!needle) return true;
      return (
        item.title.toLowerCase().includes(needle) ||
        (item.author || '').toLowerCase().includes(needle)
      );
    });
  }, [items, query, genre]);

  function refresh() {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  return (
    <FlatList
      style={styles.screen}
      data={filtered}
      onScroll={onWallpaperScroll}
      scrollEventThrottle={16}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <>
          <View style={styles.introRow}>
            <View style={styles.introText}>
              <Text style={styles.eyebrow}>SITE CATALOGUE</Text>
              <Text style={styles.heading}>Каталог</Text>
              <Text style={styles.subtitle}>
                {filtered.length} из {items.length} тайтлов
              </Text>
            </View>
            <Pressable
              testID="catalog-refresh"
              accessibilityRole="button"
              onPress={refresh}
              style={styles.refreshButton}
            >
              <Text style={styles.refreshText}>Обновить</Text>
            </Pressable>
          </View>

          <TextInput
            testID="catalog-search"
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск по названию или автору"
            placeholderTextColor={colors.dim}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.search}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.genreRow}
          >
            <Pressable
              testID="catalog-genre-all"
              onPress={() => setGenre('')}
              style={[styles.genreChip, !genre && styles.genreChipActive]}
            >
              <Text
                style={[styles.genreText, !genre && styles.genreTextActive]}
              >
                Все жанры
              </Text>
            </Pressable>
            {genres.map((value) => (
              <Pressable
                key={value}
                testID={`catalog-genre-${value}`}
                onPress={() => setGenre(value)}
                style={[styles.genreChip, genre === value && styles.genreChipActive]}
              >
                <Text
                  style={[
                    styles.genreText,
                    genre === value && styles.genreTextActive,
                  ]}
                >
                  {value}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {loading ? <Text style={styles.muted}>Загрузка каталога…</Text> : null}
          {!loading && !error && filtered.length === 0 ? (
            <Text style={styles.muted}>Ничего не найдено.</Text>
          ) : null}
        </>
      }
      renderItem={({ item }) => (
        <Pressable
          testID={`catalog-item-${item.id}`}
          accessibilityRole="button"
          onPress={() => navigation.navigate('Manga', { id: item.id })}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        >
          {item.cover_url ? (
            <Image
              source={{ uri: assetUrl(item.cover_url) }}
              style={styles.cover}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.coverFallback}>
              <Text style={styles.coverFallbackText}>MANGA</Text>
            </View>
          )}
          <View style={styles.cardMain}>
            <Text style={styles.cardGenre}>{item.genre.toUpperCase()}</Text>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.cardAuthor}>
              {item.author} · {item.year}
            </Text>
            <Text style={styles.cardMeta}>
              ★ {Number(item.rating || 0).toFixed(1)} · {item.chapters_count} глав
            </Text>
          </View>
        </Pressable>
      )}
    />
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
    marginBottom: 14,
  },
  introText: {
    flex: 1,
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
    fontSize: 38,
    fontWeight: '800',
    lineHeight: 42,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    marginTop: 2,
  },
  refreshButton: {
    borderColor: colors.border,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  refreshText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 9,
  },
  search: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: 2,
    borderWidth: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  genreRow: {
    paddingRight: 18,
  },
  genreChip: {
    borderColor: colors.border,
    borderWidth: 1,
    marginBottom: 8,
    marginRight: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  genreChipActive: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  genreText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 9,
  },
  genreTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  error: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 12,
    marginBottom: 8,
  },
  muted: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    marginBottom: 10,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderLeftColor: colors.red,
    borderLeftWidth: 3,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 12,
    minHeight: 116,
  },
  cover: {
    backgroundColor: colors.surface,
    height: 116,
    width: 82,
  },
  coverFallback: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    height: 116,
    justifyContent: 'center',
    width: 82,
  },
  coverFallbackText: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
  },
  cardMain: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 28,
    marginBottom: 4,
    marginTop: 3,
  },
  cardAuthor: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 12,
  },
  cardMeta: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    marginTop: 5,
  },
  pressed: {
    opacity: 0.7,
  },
});
