import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, ripple, space, useAppTheme, type Palette } from '@/theme';

// surface: a card like any other. The others are the status colours (see
// palette.ts): notStarted, what's yet to start; inProgress, the Workout in
// progress; done, what's been finished.
export type CardTone = 'surface' | 'notStarted' | 'inProgress' | 'done';

type Props = {
  children: ReactNode;
  tone?: CardTone;
  // Rounder, for the card a screen leads with. Its padding is every card's,
  // so the text in it lines up with the cards around it.
  prominent?: boolean;
  // Makes the whole card a button.
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

// A card's colour, and the colour of the text and icons on it. Text on a
// coloured card is given `content` itself, as it has no muted form.
export function cardColors(
  colors: Palette,
  tone: CardTone,
): { container: string; content: string } {
  switch (tone) {
    case 'notStarted':
      return { container: colors.notStarted, content: colors.onNotStarted };
    case 'inProgress':
      return { container: colors.primaryContainer, content: colors.onPrimaryContainer };
    case 'done':
      return { container: colors.tertiaryContainer, content: colors.onTertiaryContainer };
    default:
      return { container: colors.surfaceContainerLow, content: colors.onSurface };
  }
}

// A panel that groups related things on the screen: a tonal container, with
// no outline and no shadow.
export function Card({
  children,
  tone = 'surface',
  prominent = false,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
}: Props) {
  const { colors } = useAppTheme();
  const { container, content } = cardColors(colors, tone);
  const look = [styles.card, prominent && styles.prominent, { backgroundColor: container }];

  if (!onPress) return <View style={[look, style]}>{children}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      android_ripple={ripple(content)}
      style={[look, style]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.sm,
    overflow: 'hidden',
  },
  prominent: {
    borderRadius: radius.xxl,
  },
});
