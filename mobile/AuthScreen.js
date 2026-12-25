import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, fonts } from './theme';

export default function AuthScreen({ navigation, auth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState(auth.apiUrl);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [showServer, setShowServer] = useState(false);

  const isLogin = mode === 'login';

  function switchMode(nextMode) {
    setMode(nextMode);
    setLocalError('');
    auth.clearAuthError();
  }

  async function applyServer() {
    if (submitting) return;
    try {
      setSubmitting(true);
      await auth.changeApiUrl(server);
      setLocalError('');
    } catch (error) {
      setLocalError(error.message || 'Не удалось сохранить адрес.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submit() {
    if (submitting) return;
    setLocalError('');

    if (isLogin) {
      if (!username.trim() || !password) {
        setLocalError('Введите логин и пароль.');
        return;
      }
    } else if (!username.trim() || !email.trim() || !password) {
      setLocalError('Заполните логин, email и пароль.');
      return;
    }

    setSubmitting(true);
    const ok = isLogin
      ? await auth.login(username.trim(), password)
      : await auth.register(username.trim(), email.trim(), password);
    setSubmitting(false);

    if (ok) {
      navigation.replace('Profile');
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>MANGA LIBRARY / ACCOUNT</Text>
        <Text style={styles.heading}>
          {isLogin ? 'Вход в аккаунт' : 'Регистрация'}
        </Text>
        <Text style={styles.subtitle}>
          Один аккаунт для сайта и приложения: профиль, чтение, избранное и
          история сохраняются на сервере.
        </Text>

        {auth.user ? (
          <View style={styles.note}>
            <Text style={styles.noteText}>
              Вы вошли как {auth.user.username}. Профиль доступен в разделе
              «Профиль».
            </Text>
          </View>
        ) : null}

        <View style={styles.modeRow}>
          <Pressable
            testID="auth-mode-login"
            accessibilityRole="button"
            onPress={() => switchMode('login')}
            style={[styles.modeButton, isLogin && styles.modeButtonActive]}
          >
            <Text
              style={[styles.modeText, isLogin && styles.modeTextActive]}
            >
              Вход
            </Text>
          </Pressable>
          <Pressable
            testID="auth-mode-register"
            accessibilityRole="button"
            onPress={() => switchMode('register')}
            style={[styles.modeButton, !isLogin && styles.modeButtonActive]}
          >
            <Text
              style={[styles.modeText, !isLogin && styles.modeTextActive]}
            >
              Регистрация
            </Text>
          </Pressable>
        </View>

        <Text style={styles.label}>{isLogin ? 'ЛОГИН ИЛИ EMAIL' : 'ЛОГИН'}</Text>
        <TextInput
          testID="auth-username"
          value={username}
          editable={!submitting}
          onChangeText={(value) => {
            setUsername(value);
            setLocalError('');
            auth.clearAuthError();
          }}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="reader"
          placeholderTextColor={colors.dim}
          style={styles.input}
        />

        {!isLogin ? (
          <>
            <Text style={styles.label}>EMAIL</Text>
            <TextInput
              testID="auth-email"
              value={email}
              editable={!submitting}
              onChangeText={(value) => {
                setEmail(value);
                setLocalError('');
                auth.clearAuthError();
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="reader@example.com"
              placeholderTextColor={colors.dim}
              style={styles.input}
            />
          </>
        ) : null}

        <Text style={styles.label}>ПАРОЛЬ</Text>
        <TextInput
          testID="auth-password"
          value={password}
          editable={!submitting}
          onChangeText={(value) => {
            setPassword(value);
            setLocalError('');
            auth.clearAuthError();
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="••••••"
          placeholderTextColor={colors.dim}
          style={styles.input}
        />

        <Text style={styles.message}>
          {localError || auth.authError || ''}
        </Text>

        <Pressable
          testID="auth-submit"
          accessibilityRole="button"
          disabled={submitting}
          onPress={submit}
          style={({ pressed }) => [
            styles.primaryButton,
            submitting && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryText}>
            {submitting
              ? 'Подождите…'
              : isLogin
                ? 'Войти'
                : 'Зарегистрироваться'}
          </Text>
        </Pressable>

        <Pressable
          testID="auth-settings-toggle"
          accessibilityRole="button"
          onPress={() => setShowServer((value) => !value)}
          style={styles.settingsToggle}
        >
          <Text style={styles.settingsToggleText}>
            {showServer ? 'Скрыть адрес сайта' : 'Настройки подключения'}
          </Text>
        </Pressable>

        {showServer ? (
          <View style={styles.serverBox}>
            <Text style={styles.label}>АДРЕС САЙТА</Text>
            <TextInput
              testID="auth-server"
              value={server}
              editable={!submitting}
              onChangeText={setServer}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://127.0.0.1:5000"
              placeholderTextColor={colors.dim}
              style={styles.input}
            />
            <Pressable
              testID="auth-server-save"
              accessibilityRole="button"
              disabled={submitting}
              onPress={applyServer}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryText}>Применить адрес</Text>
            </Pressable>
            <Text style={styles.hint}>
              Для компьютера — http://127.0.0.1:5000. Для телефона укажите
              адрес компьютера в локальной сети, например
              http://192.168.1.10:5000.
            </Text>
          </View>
        ) : null}

        <Text style={styles.footer}>Демо: reader / reader123 · admin / admin123</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  content: {
    paddingBottom: 40,
    paddingHorizontal: 18,
    paddingTop: 20,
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
    fontSize: 36,
    fontWeight: '800',
    lineHeight: 40,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 20,
    marginTop: 6,
  },
  note: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    marginBottom: 16,
    padding: 12,
  },
  noteText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  modeRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  modeButton: {
    borderColor: colors.border,
    borderWidth: 1,
    marginRight: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  modeButtonActive: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  modeText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  modeTextActive: {
    color: colors.ink,
    fontWeight: '700',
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
  message: {
    color: colors.red,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
    minHeight: 18,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    marginTop: 8,
    paddingVertical: 12,
  },
  primaryText: {
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  settingsToggle: {
    marginTop: 20,
    paddingVertical: 6,
  },
  settingsToggleText: {
    color: colors.cyan,
    fontFamily: fonts.mono,
    fontSize: 10,
  },
  serverBox: {
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: 8,
    padding: 12,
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
  hint: {
    color: colors.dim,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  footer: {
    color: colors.dim,
    fontFamily: fonts.mono,
    fontSize: 10,
    marginTop: 26,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
