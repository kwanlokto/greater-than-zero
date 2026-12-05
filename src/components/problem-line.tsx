import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { supportingInset } from '@/theme';

type Props = {
  problem: string;
  // Level with the text in a box or a button above it, as a box's own help
  // line is; otherwise at the edge, as in a card.
  inset?: boolean;
  // Kept to one line, its text shrinking a little to fit, where it stands in
  // the place of a line that's one line tall.
  oneLine?: boolean;
};

// Why what's typed can't be saved yet, in the warning colour and the size of
// a box's help line. Every form shows it the same way, and where it can't
// push what's under the lifter's thumb out of the way: under the form's
// button, or in place of a line that's there already.
export function ProblemLine({ problem, inset = false, oneLine = false }: Props) {
  return (
    <AppText
      variant="bodySmall"
      tone="danger"
      accessibilityLiveRegion="polite"
      numberOfLines={oneLine ? 1 : undefined}
      adjustsFontSizeToFit={oneLine}
      minimumFontScale={0.8}
      style={inset && styles.inset}
    >
      {problem}
    </AppText>
  );
}

const styles = StyleSheet.create({
  inset: {
    paddingHorizontal: supportingInset,
  },
});
