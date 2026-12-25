import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '../theme';

const priorityColors = {
  1: colors.red,
  2: colors.cyan,
  3: colors.dim,
};

const priorityLabels = {
  1: 'P1',
  2: 'P2',
  3: 'P3',
};

export default function MangaCard({ item, onOpen, onDelete, disabled }) {
  const accent = priorityColors[item.priority] || colors.dim;
  const priority = priorityLabels[item.priority] || `P${item.priority}`;

  return (
    <View
      testID="manga-card"
      style={[styles.card, { borderLeftColor: accent }]}
    >
      <Pressable
        testID={`open-${item.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}, ${item.subject}, приоритет ${item.priority}`}
        disabled={disabled}
        onPress={() => onOpen(item)}
        style={({ pressed }) => [
          styles.cardMain,
          disabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.topRow}>
          <Text style={styles.number}>No. {String(item.id).padStart(2, '0')}</Text>
          <View style={[styles.priorityBadge, { borderColor: accent }]}>
            <Text style={[styles.priorityText, { color: accent }]}>{priority}</Text>
          </View>
        </View>

        <Text style={styles.subject}>{item.subject.toUpperCase()}</Text>
        <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
          {item.title}
        </Text>

        <View style={styles.bottomRow}>
          <Text style={styles.hours}>{item.estimatedHours.toFixed(1)} ч</Text>
          <View
            style={[
              styles.statusBadge,
              item.completed ? styles.statusDone : styles.statusPlanned,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                item.completed ? styles.statusTextDone : styles.statusTextPlanned,
              ]}
            >
              {item.completed ? '✓ ПРОЧИТАНО' : 'В ПЛАНАХ'}
            </Text>
          </View>
        </View>
      </Pressable>

      <View style={styles.actions}>
        <Pressable
          testID={`open-action-${item.id}`}
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => onOpen(item)}
          style={({ pressed }) => [
            styles.actionButton,
            disabled && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.actionText}>Подробнее</Text>
        </Pressable>
        <Pressable
          testID={`delete-${item.id}`}
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => onDelete(item)}
          style={({ pressed }) => [
            styles.actionButton,
            disabled && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.deleteText}>Удалить</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderRadius: 2,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardMain: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  number: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  priorityBadge: {
    alignItems: 'center',
    borderWidth: 1,
    minWidth: 38,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  priorityText: {
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  subject: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 7,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: 0.2,
    lineHeight: 30,
    marginBottom: 16,
  },
  bottomRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  hours: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 12,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statusDone: {
    backgroundColor: colors.paper,
  },
  statusPlanned: {
    borderColor: colors.border,
    borderWidth: 1,
  },
  statusText: {
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  statusTextDone: {
    color: colors.ink,
  },
  statusTextPlanned: {
    color: colors.muted,
  },
  actions: {
    borderColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  actionButton: {
    marginRight: 18,
  },
  pressed: {
    opacity: 0.7,
  },
  actionDisabled: {
    opacity: 0.35,
  },
  disabled: {
    opacity: 0.4,
  },
  actionText: {
    color: colors.cyan,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  deleteText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 0.4,
  },
});
