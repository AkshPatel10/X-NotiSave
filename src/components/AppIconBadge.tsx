import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { getAccentForPackage, getMonogramForApp } from '@/utils/appPresentation';

interface AppIconBadgeProps {
  packageName: string;
  appName: string;
  iconUri?: string | null;
  size?: number;
}

export function AppIconBadge({
  packageName,
  appName,
  iconUri,
  size = 40,
}: AppIconBadgeProps) {
  const radius = Math.round(size * 0.26);

  if (iconUri) {
    return (
      <Image
        source={{ uri: iconUri }}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
        }}
        resizeMode="cover"
      />
    );
  }

  const accent = getAccentForPackage(packageName);
  const monogram = getMonogramForApp(appName, packageName);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: `${accent}1A`,
          borderColor: `${accent}38`,
        },
      ]}>
      <Text style={[styles.monogram, { color: accent, fontSize: size * 0.34 }]}>
        {monogram}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  monogram: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
