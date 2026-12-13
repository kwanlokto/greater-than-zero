import type { ComponentRef, Ref } from 'react';
import { Text, type TextProps } from 'react-native';

import { maxFontScale, type, useAppTheme, type Palette, type TextVariant } from '@/theme';

// default: text. muted: what supports it. primary: a link, or a label in the
// accent. done: something finished. danger: a warning.
export type TextTone = 'default' | 'muted' | 'primary' | 'done' | 'danger';

type Props = TextProps & {
  variant?: TextVariant;
  tone?: TextTone;
  // The text on screen, to move TalkBack's focus to it.
  ref?: Ref<ComponentRef<typeof Text>>;
};

function toneColor(colors: Palette, tone: TextTone): string {
  switch (tone) {
    case 'muted':
      return colors.onSurfaceVariant;
    case 'primary':
      return colors.primary;
    case 'done':
      return colors.tertiary;
    case 'danger':
      return colors.error;
    default:
      return colors.onSurface;
  }
}

// Text in one of the type scale's sizes and one of the app's colours. On a
// coloured container, pass the container's own text colour in `style`.
export function AppText({ variant = 'bodyLarge', tone = 'default', style, ...props }: Props) {
  const { colors } = useAppTheme();

  return (
    <Text
      maxFontSizeMultiplier={maxFontScale}
      {...props}
      style={[type[variant], { color: toneColor(colors, tone) }, style]}
    />
  );
}
