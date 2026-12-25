import 'react-native-gesture-handler';

import { StatusBar } from 'expo-status-bar';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

import AdminScreen from './AdminScreen';
import AuthScreen from './AuthScreen';
import CatalogScreen from './CatalogScreen';
import DetailsScreen from './DetailsScreen';
import HomeScreen from './HomeScreen';
import MangaScreen from './MangaScreen';
import ProfileScreen from './ProfileScreen';
import ReaderScreen from './ReaderScreen';
import { colors, fonts } from './theme';
import useAuth from './useAuth';
import useBooks from './useBooks';
import Wallpaper from './Wallpaper';

const Stack = createStackNavigator();

const NAV_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    primary: colors.red,
    notification: colors.red,
  },
};

export default function App() {
  const { books, loadError, retryLoad, saveBooks, saving, saveError } = useBooks();
  const auth = useAuth();

  if (books === null) {
    return (
      <Wallpaper>
        <SafeAreaView style={styles.loadingScreen}>
          <StatusBar style="light" />
          <View style={styles.loadingBox}>
            <Text testID="loading-state" style={styles.loadingText}>
              {loadError || 'Загрузка списка…'}
            </Text>
            {loadError ? (
              <Pressable
                testID="retry-load"
                accessibilityRole="button"
                onPress={retryLoad}
                style={styles.retryButton}
              >
                <Text style={styles.retryText}>Повторить</Text>
              </Pressable>
            ) : null}
          </View>
        </SafeAreaView>
      </Wallpaper>
    );
  }

  function updateBook(id, changes) {
    const nextBooks = books.map((book) =>
      book.id === id ? { ...book, ...changes } : book,
    );
    return saveBooks(nextBooks);
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="light" />
      <SafeAreaProvider>
        <NavigationContainer theme={NAV_THEME}>
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{
              cardStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              headerStyle: { backgroundColor: colors.background },
              headerTintColor: colors.text,
              headerTitleStyle: {
                fontFamily: fonts.mono,
                fontSize: 13,
                fontWeight: '700',
              },
            }}
          >
            <Stack.Screen name="Home" options={{ headerShown: false }}>
              {(props) => (
                <Wallpaper>
                  <HomeScreen
                    {...props}
                    books={books}
                    saveBooks={saveBooks}
                    saving={saving}
                    saveError={saveError}
                    user={auth.user}
                    authLoading={auth.loading}
                    auth={auth}
                  />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Details"
              options={{
                title: 'Подробности',
                headerBackTitle: 'Назад',
                gestureEnabled: true,
                gestureDirection: 'horizontal',
              }}
            >
              {(props) => (
                <Wallpaper>
                  <DetailsScreen
                    {...props}
                    books={books}
                    onSave={updateBook}
                    saving={saving}
                    saveError={saveError}
                  />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Login"
              options={{ title: 'Вход', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <AuthScreen {...props} auth={auth} mode="login" />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Register"
              options={{ title: 'Регистрация', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <AuthScreen {...props} auth={auth} mode="register" />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Profile"
              options={{ title: 'Профиль', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <ProfileScreen {...props} auth={auth} />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Catalog"
              options={{ title: 'Каталог', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <CatalogScreen {...props} />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Manga"
              options={{ title: 'Тайтл', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <MangaScreen {...props} user={auth.user} />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Reader"
              options={{ title: 'Чтение', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <ReaderScreen {...props} user={auth.user} />
                </Wallpaper>
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Admin"
              options={{ title: 'Админка', headerBackTitle: 'Назад' }}
            >
              {(props) => (
                <Wallpaper>
                  <AdminScreen {...props} user={auth.user} />
                </Wallpaper>
              )}
            </Stack.Screen>
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loadingScreen: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  loadingBox: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 12,
    textAlign: 'center',
  },
  retryButton: {
    borderColor: colors.red,
    borderWidth: 1,
    marginTop: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  retryText: {
    color: colors.red,
    fontFamily: fonts.mono,
    fontSize: 10,
    fontWeight: '700',
  },
});
