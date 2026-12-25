import { ImageBackground, StyleSheet, View } from 'react-native';

import { colors } from './theme';

const WALLPAPER = require('./assets/wallpaper.jpg');

export default function Wallpaper({ children }) {
  return (
    <ImageBackground
      source={WALLPAPER}
      style={styles.base}
      imageStyle={styles.image}
      blurRadius={2}
      resizeMode="cover"
    >
      <View pointerEvents="none" style={styles.overlay} />
      <View style={styles.content}>{children}</View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.background,
    flex: 1,
  },
  image: {
    opacity: 0.92,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 6, 7, 0.80)',
  },
  content: {
    flex: 1,
  },
});
