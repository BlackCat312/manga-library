import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, fonts } from '../theme';

const STATUS_OPTIONS = [
  { value: 'ongoing', label: 'Выходит' },
  { value: 'completed', label: 'Завершено' },
  { value: 'hiatus', label: 'Пауза' },
];

export default function AdminMangaFormModal({
  visible,
  item,
  onClose,
  onSave,
  saving,
  saveError,
}) {
  const isEdit = Boolean(item);
  const [title, setTitle] = useState(item?.title || '');
  const [author, setAuthor] = useState(item?.author || '');
  const [genre, setGenre] = useState(item?.genre || '');
  const [year, setYear] = useState(item?.year ? String(item.year) : '');
  const [status, setStatus] = useState(item?.status || 'ongoing');
  const [description, setDescription] = useState(item?.description || '');
  const [coverUrl, setCoverUrl] = useState(item?.cover_url || '');
  const [formError, setFormError] = useState('');

  async function submit() {
    if (saving) return;
    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    const cleanGenre = genre.trim();
    const yearValue = Number(year);
    const currentYear = new Date().getFullYear();

    if (!cleanTitle || !cleanAuthor || !cleanGenre) {
      setFormError('Укажите название, автора и жанр.');
      return;
    }
    if (
      !Number.isInteger(yearValue) ||
      yearValue < 1900 ||
      yearValue > currentYear + 1
    ) {
      setFormError(`Год должен быть от 1900 до ${currentYear + 1}.`);
      return;
    }

    setFormError('');
    await onSave({
      title: cleanTitle,
      author: cleanAuthor,
      genre: cleanGenre,
      year: yearValue,
      status,
      description: description.trim(),
      cover_url: coverUrl.trim(),
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!saving) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.eyebrow}>
              {isEdit ? 'ADMIN / EDIT' : 'ADMIN / NEW'}
            </Text>
            <Text style={styles.heading}>
              {isEdit ? 'Редактировать мангу' : 'Новая манга'}
            </Text>

            <Text style={styles.label}>НАЗВАНИЕ</Text>
            <TextInput
              testID="admin-form-title"
              value={title}
              editable={!saving}
              onChangeText={setTitle}
              style={styles.input}
            />

            <Text style={styles.label}>АВТОР</Text>
            <TextInput
              testID="admin-form-author"
              value={author}
              editable={!saving}
              onChangeText={setAuthor}
              style={styles.input}
            />

            <Text style={styles.label}>ЖАНР</Text>
            <TextInput
              testID="admin-form-genre"
              value={genre}
              editable={!saving}
              onChangeText={setGenre}
              style={styles.input}
            />

            <Text style={styles.label}>ГОД</Text>
            <TextInput
              testID="admin-form-year"
              value={year}
              editable={!saving}
              keyboardType="number-pad"
              onChangeText={setYear}
              style={styles.input}
            />

            <Text style={styles.label}>СТАТУС</Text>
            <View style={styles.statusRow}>
              {STATUS_OPTIONS.map((option) => {
                const active = status === option.value;
                return (
                  <Pressable
                    key={option.value}
                    testID={`admin-form-status-${option.value}`}
                    disabled={saving}
                    onPress={() => setStatus(option.value)}
                    style={[styles.statusChip, active && styles.statusChipActive]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        active && styles.statusTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>ОПИСАНИЕ</Text>
            <TextInput
              testID="admin-form-description"
              value={description}
              editable={!saving}
              multiline
              textAlignVertical="top"
              onChangeText={setDescription}
              style={[styles.input, styles.textarea]}
            />

            <Text style={styles.label}>ССЫЛКА НА ОБЛОЖКУ</Text>
            <TextInput
              testID="admin-form-cover"
              value={coverUrl}
              editable={!saving}
              onChangeText={setCoverUrl}
              placeholder="/cover/1.svg или https://…"
              placeholderTextColor={colors.dim}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />

            {formError || saveError ? (
              <Text style={styles.error}>{formError || saveError}</Text>
            ) : null}

            <View style={styles.buttons}>
              <Pressable
                testID="admin-form-cancel"
                disabled={saving}
                onPress={() => {
                  if (!saving) onClose();
                }}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </Pressable>
              <Pressable
                testID="admin-form-save"
                disabled={saving}
                onPress={submit}
                style={[styles.saveButton, saving && styles.disabled]}
              >
                <Text style={styles.saveText}>
                  {saving ? 'Сохранение…' : 'Сохранить'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgba(3, 3, 4, 0.82)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderTopWidth: 1,
    maxHeight: '94%',
    paddingHorizontal: 18,
    paddingTop: 20,
  },
  eyebrow: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  heading: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 30,
    fontWeight: '800',
    marginBottom: 6,
  },
  label: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1.2,
    marginBottom: 6,
    marginTop: 14,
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
  textarea: {
    minHeight: 80,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  statusChip: {
    borderColor: colors.border,
    borderWidth: 1,
    marginBottom: 8,
    marginRight: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  statusChipActive: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  statusText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  statusTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  error: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 22,
    marginTop: 18,
  },
  cancelButton: {
    borderColor: colors.border,
    borderWidth: 1,
    marginRight: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  cancelText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  saveButton: {
    backgroundColor: colors.paper,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  saveText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.4,
  },
});
