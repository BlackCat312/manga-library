import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { colors } from './theme';

const WALLPAPER = require('./assets/wallpaper.jpg');
const IMAGE_ASPECT = 736 / 1308;
const PARALLAX_SPEED = 0.35;

const WallpaperScrollContext = createContext(null);

export function useWallpaperScroll() {
  const scrollY = useContext(WallpaperScrollContext);
  return useCallback(
    (event) => {
      if (scrollY) {
        scrollY.setValue(event.nativeEvent.contentOffset.y);
      }
    },
    [scrollY],
  );
}

export default function Wallpaper({ children }) {
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height);
  const scrollY = useRef(new Animated.Value(0)).current;

  const coverHeight = Math.max(height, window.width / IMAGE_ASPECT);
  const layerHeight = coverHeight * 1.35;
  const extra = layerHeight - height;
  const maxScroll = Math.max(1, extra / PARALLAX_SPEED);

  const translateY = useMemo(
    () =>
      scrollY.interpolate({
        inputRange: [0, maxScroll],
        outputRange: [0, -extra],
        extrapolate: 'clamp',
      }),
    [extra, maxScroll, scrollY],
  );

  return (
    <View
      style={styles.base}
      onLayout={(event) => {
        const nextHeight = Math.round(event.nativeEvent.layout.height);
        if (nextHeight > 0 && nextHeight !== height) setHeight(nextHeight);
      }}
    >
      <Animated.Image
        source={WALLPAPER}
        resizeMode="cover"
        blurRadius={2}
        style={[
          styles.image,
          { height: layerHeight, transform: [{ translateY }] },
        ]}
      />
      <View pointerEvents="none" style={styles.overlay} />
      <WallpaperScrollContext.Provider value={scrollY}>
        <View style={styles.content}>{children}</View>
      </WallpaperScrollContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.background,
    flex: 1,
    overflow: 'hidden',
  },
  image: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 6, 7, 0.80)',
  },
  content: {
    flex: 1,
  },
});
