import { useEffect, useState } from 'react';
import { Animated, Image, View } from 'react-native';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** Shown while the app reads the stored session (status "booting"); the AuthGate moves on from here. */
export default function Splash() {
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1100, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 40 }}>
      <Image source={require('../../assets/icon.png')} style={{ width: 96, height: 96, borderRadius: 24 }} accessibilityIgnoresInvertColors accessibilityLabel="Growtize" />
      <View style={{ alignItems: 'center', gap: 6 }}>
        <T v="h1" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 36 }}>Growtize Pulse</T>
        <T v="sm" muted>Your business, at a glance</T>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ width: 120, height: 4, borderRadius: 2, backgroundColor: '#E6EDE8', overflow: 'hidden', marginTop: 24 }}>
        <Animated.View
          style={{ width: 54, height: 4, borderRadius: 2, backgroundColor: colors.accent, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-54, 120] }) }] }}
        />
      </View>
    </View>
  );
}
