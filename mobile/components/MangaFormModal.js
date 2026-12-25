import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, fonts } from '../theme';

const PRIORITIES = [1, 2, 3];

export default function MangaFormModal({
  visible,
  item,
  defaultSubject,
  onClose,
  onSave,
  saving,
  saveError,
}) {
  const isEdit = Boolean(item);
  const [title, setTitle] = useState(item?.title ?? '');
  const [subject, setSubject] = useState(item?.subject ?? defaultSubject ?? '');
  const [priority, setPriority] = useState(item?.priority ?? 1);
  const [hours, setHours] = useState(
    item ? String(item.estimatedHours) : '1.0',
  );
  const [completed, setCompleted] = useState(Boolean(item?.completed));
  const [formError, setFormError] = useState('');

  function handleClose() {
    if (!saving) onClose();
  }

  async function handleSave() {
    if (saving) return;

    const nextTitle = title.trim();
    const nextSubject = subject.trim();
    const hoursValue = Number(hours.replace(',', '.'));

    if (!nextTitle) {
      setFormError('Введите название.');
      return;
    }
    if (nextTitle.length > 100) {
      setFormError('Название должно быть не длиннее 100 символов.');
      return;
    }
    if (!nextSubject) {
      setFormError('Введите категорию.');
      return;
    }
    if (!Number.isFinite(hoursValue) || hoursValue <= 0) {
      setFormError('Время чтения должно быть числом больше 0.');
      return;
    }

    setFormError('');
    await onSave({
      title: nextTitle,
      subject: nextSubject,
      priority,
      estimatedHours: Math.round(hoursValue * 10) / 10,
      completed,
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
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
              {isEdit ? 'EDIT / RECORD' : 'NEW / RECORD'}
            </Text>
            <Text style={styles.heading}>
              {isEdit ? 'Редактировать запись' : 'Новая запись'}
            </Text>

            <Text style={styles.label}>НАЗВАНИЕ</Text>
            <TextInput
              testID="form-title"
              value={title}
              onChangeText={setTitle}
              editable={!saving}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Например, Dorohedoro"
              placeholderTextColor={colors.dim}
              style={styles.input}
            />

            <Text style={styles.label}>КАТЕГОРИЯ</Text>
            <TextInput
              testID="form-subject"
              value={subject}
              onChangeText={setSubject}
              editable={!saving}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Жанр"
              placeholderTextColor={colors.dim}
              style={styles.input}
            />

            <Text style={styles.label}>ПРИОРИТЕТ</Text>
            <View style={styles.priorityRow}>
              {PRIORITIES.map((value) => {
                const active = priority === value;
                return (
                  <Pressable
                    key={value}
                    testID={`form-priority-${value}`}
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={() => setPriority(value)}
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
              testID="form-hours"
              value={hours}
              onChangeText={setHours}
              editable={!saving}
              keyboardType="decimal-pad"
              placeholder="3.5"
              placeholderTextColor={colors.dim}
              style={styles.input}
            />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Прочитано</Text>
              <Switch
                testID="form-completed"
                value={completed}
                onValueChange={setCompleted}
                disabled={saving}
                activeTrackColor={colors.red}
                activeThumbColor={colors.paper}
                trackColor={{ false: colors.border, true: colors.red }}
                thumbColor={completed ? colors.paper : colors.muted}
              />
            </View>

            {formError ? (
              <Text testID="form-error" style={styles.error}>
                {formError}
              </Text>
            ) : null}
            {saveError ? (
              <Text testID="form-save-error" style={styles.error}>
                {saveError}
              </Text>
            ) : null}

            <View style={styles.buttons}>
              <Pressable
                testID="form-cancel"
                accessibilityRole="button"
                disabled={saving}
                onPress={handleClose}
                style={({ pressed }) => [
                  styles.cancelButton,
                  saving && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </Pressable>
              <Pressable
                testID="form-save"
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
                  {saving ? 'Сохранение…' : isEdit ? 'Сохранить' : 'Добавить'}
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
    marginTop: 20,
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
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
