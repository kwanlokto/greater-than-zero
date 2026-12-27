import type { ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/icon';
import { maxFontScale, type, type TextVariant } from '@/theme';

type Props = ComponentProps<typeof Icon> & {
  // The first line's size, in the text the icon stands beside.
  variant: TextVariant;
};

// An icon beside text that may take several lines, in a row aligned to its
// top: level with the middle of the first line, at any font size.
export function FirstLineIcon({ variant, ...icon }: Props) {
  const { fontScale } = useWindowDimensions();
  const height = type[variant].lineHeight * Math.min(fontScale, maxFontScale);

  return (
    <View style={[styles.line, { height }]}>
      <Icon {...icon} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    justifyContent: 'center',
  },
});
