import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, fonts } from './theme';
import { useWallpaperScroll } from './Wallpaper';

const PRIORITIES = [1, 2, 3];

export default function DetailsScreen({
  route,
  navigation,
  books,
  onSave,
  saving,
  saveError,
}) {
  const onWallpaperScroll = useWallpaperScroll();
  const book = books.find((item) => item.id === route.params?.id);

  if (!book) {
    return (
      <ScrollView
        contentContainerStyle={styles.notFound}
        onScroll={onWallpaperScroll}
        scrollEventThrottle={16}
      >
        <Text style={styles.notFoundText}>Запись не найдена.</Text>
        <Pressable
          testID="details-back"
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>Назад</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <DetailsForm
      key={book.id}
      book={book}
      navigation={navigation}
      onSave={onSave}
      saving={saving}
      saveError={saveError}
    />
  );
}

function DetailsForm({ book, navigation, onSave, saving, saveError }) {
  const onWallpaperScroll = useWallpaperScroll();
  const [title, setTitle] = useState(book.title);
  const [subject, setSubject] = useState(book.subject);
  const [priority, setPriority] = useState(book.priority);
  const [hours, setHours] = useState(String(book.estimatedHours));
  const [completed, setCompleted] = useState(Boolean(book.completed));
  const [formError, setFormError] = useState('');
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaved(false);

    const cleanTitle = title.trim();
    const cleanSubject = subject.trim();
    const hoursValue = Number(hours.replace(',', '.'));

    if (!cleanTitle || !cleanSubject) {
      setFormError('Укажите название и категорию.');
      return;
    }
    if (cleanTitle.length > 100) {
      setFormError('Название должно быть не длиннее 100 символов.');
      return;
    }
    if (!Number.isFinite(hoursValue) || hoursValue <= 0) {
      setFormError('Время чтения должно быть числом больше 0.');
      return;
    }

    setFormError('');
    const success = await onSave(book.id, {
      title: cleanTitle,
      subject: cleanSubject,
      priority,
      estimatedHours: Math.round(hoursValue * 10) / 10,
      completed,
    });
    if (success) setSaved(true);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScroll={onWallpaperScroll}
      scrollEventThrottle={16}
    >
      <Text style={styles.eyebrow}>RECORD / No. {String(book.id).padStart(2, '0')}</Text>
      <Text testID="details-title" style={styles.heading}>
        {book.title}
      </Text>
      <Text testID="details-subject" style={styles.subject}>
        {book.subject.toUpperCase()}
      </Text>

      <Text style={styles.label}>ID</Text>
      <Text testID="details-id" style={styles.readOnly}>
        {book.id}
      </Text>

      <Text style={styles.label}>НАЗВАНИЕ</Text>
      <TextInput
        testID="details-title-input"
        value={title}
        editable={!saving}
        onChangeText={(value) => {
          setTitle(value);
          setSaved(false);
          setFormError('');
        }}
        style={styles.input}
      />

      <Text style={styles.label}>КАТЕГОРИЯ</Text>
      <TextInput
        testID="details-subject-input"
        value={subject}
        editable={!saving}
        onChangeText={(value) => {
          setSubject(value);
          setSaved(false);
          setFormError('');
        }}
        style={styles.input}
      />

      <Text style={styles.label}>ПРИОРИТЕТ</Text>
      <View style={styles.priorityRow}>
        {PRIORITIES.map((value) => {
          const active = priority === value;
          return (
            <Pressable
              key={value}
              testID={`details-priority-${value}`}
              accessibilityRole="button"
              disabled={saving}
              onPress={() => {
                setPriority(value);
                setSaved(false);
              }}
              style={({ pressed }) => [
                styles.priorityChip,
                active && styles.priorityChipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.priorityChipText,
                  active && styles.priorityChipTextActive,
                ]}
              >
                P{value}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>ВРЕМЯ ЧТЕНИЯ, Ч</Text>
      <TextInput
        testID="details-hours-input"
        value={hours}
        editable={!saving}
        keyboardType="decimal-pad"
        onChangeText={(value) => {
          setHours(value);
          setSaved(false);
          setFormError('');
        }}
        style={styles.input}
      />

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Прочитано</Text>
        <Switch
          testID="details-completed"
          value={completed}
          disabled={saving}
          onValueChange={(value) => {
            setCompleted(value);
            setSaved(false);
          }}
          activeTrackColor={colors.red}
          activeThumbColor={colors.paper}
          trackColor={{ false: colors.border, true: colors.red }}
          thumbColor={completed ? colors.paper : colors.muted}
        />
      </View>

      {formError || saveError || saved ? (
        <Text
          testID={formError || saveError ? 'details-error' : 'details-saved'}
          style={[
            styles.message,
            formError || saveError ? styles.errorText : styles.savedText,
          ]}
        >
          {formError || saveError || 'Изменения сохранены.'}
        </Text>
      ) : null}

      <Pressable
        testID="details-save"
        accessibilityRole="button"
        disabled={saving}
        onPress={handleSave}
        style={({ pressed }) => [
          styles.saveButton,
          saving && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.saveText}>
          {saving ? 'Сохранение…' : 'Сохранить'}
        </Text>
      </Pressable>

      <Pressable
        testID="details-back"
        accessibilityRole="button"
        disabled={saving}
        onPress={() => navigation.goBack()}
        style={({ pressed }) => [
          styles.backButton,
          saving && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.backText}>Назад</Text>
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
    paddingBottom: 36,
    paddingHorizontal: 18,
    paddingTop: 20,
  },
  notFound: {
    backgroundColor: 'transparent',
    flexGrow: 1,
    padding: 24,
  },
  notFoundText: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
    marginBottom: 20,
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  heading: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 38,
    fontWeight: '800',
    lineHeight: 42,
  },
  subject: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 10,
    marginTop: 4,
  },
  label: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1.2,
    marginBottom: 6,
    marginTop: 18,
  },
  readOnly: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 12,
  },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: 2,
    borderWidth: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  priorityRow: {
    flexDirection: 'row',
  },
  priorityChip: {
    borderColor: colors.border,
    borderRadius: 2,
    borderWidth: 1,
    marginRight: 8,
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  priorityChipActive: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  priorityChipText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    textAlign: 'center',
  },
  priorityChipTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  switchLabel: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 16,
  },
  errorText: {
    color: colors.red,
  },
  savedText: {
    color: colors.cyan,
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    marginTop: 20,
    paddingVertical: 12,
  },
  saveText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  backButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 12,
    paddingVertical: 11,
  },
  backText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 11,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
