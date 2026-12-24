import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { space, type, useAppTheme } from '@/theme';

type Props = {
  text: string;
  // Kept to one line, its text shrinking a little to fit, where the line's
  // length changes from Set to Set and nothing under it may move.
  oneLine?: boolean;
};

// What came of it last time, to beat, under what's being done.
export function HistoryLine({ text, oneLine = false }: Props) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.line}>
      <View style={styles.icon}>
        <Icon name="history" size={18} color={colors.onSurfaceVariant} />
      </View>
      <AppText
        variant="bodyMedium"
        tone="muted"
        numberOfLines={oneLine ? 1 : undefined}
        adjustsFontSizeToFit={oneLine}
        minimumFontScale={0.8}
        style={styles.text}
      >
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    gap: space.sm,
  },
  // Level with the first line of the text beside it: an 18 icon in its line.
  icon: {
    paddingTop: (type.bodyMedium.lineHeight - 18) / 2,
  },
  text: {
    flex: 1,
  },
});
