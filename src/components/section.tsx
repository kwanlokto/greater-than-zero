import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import type { IconName } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { space, textInset } from '@/theme';

export type SectionAction = {
  label: string;
  // Drawn as this icon alone, for TalkBack to say the label, e.g. the
  // calendar's arrows.
  icon?: IconName;
  onPress: () => void | Promise<void>;
};

type Props = {
  title: string;
  // A link beside the title, e.g. to manage what the section lists, or two.
  action?: SectionAction | SectionAction[];
  children: ReactNode;
};

// A titled part of a screen.
export function Section({ title, action, children }: Props) {
  return (
    <View style={styles.section}>
      <SectionHeader title={title} action={action} />
      {children}
    </View>
  );
}

// A section's title and its links, on its own for a list drawn a row at a
// time.
export function SectionHeader({ title, action }: Omit<Props, 'children'>) {
  const actions = action === undefined ? [] : [action].flat();

  return (
    <View style={styles.header}>
      <AppText accessibilityRole="header" variant="titleSmall" tone="muted" style={styles.title}>
        {title}
      </AppText>
      {actions.map((each, index) => {
        const last = index === actions.length - 1;
        return each.icon ? (
          <IconButton
            key={each.label}
            icon={each.icon}
            label={each.label}
            tone="muted"
            onPress={each.onPress}
            style={[styles.icon, last && styles.lastIcon]}
          />
        ) : (
          <Button
            key={each.label}
            variant="text"
            size="small"
            label={each.label}
            onPress={each.onPress}
            // Drawn 32 high to sit beside the title; touched like 48. Side by
            // side, they reach only up and down, so neither takes the other's
            // taps.
            hitSlop={actions.length === 1 ? 8 : { top: 8, bottom: 8 }}
            style={[styles.action, last && styles.lastAction]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    paddingHorizontal: textInset,
  },
  title: {
    flex: 1,
  },
  action: {
    minHeight: 32,
    paddingHorizontal: space.sm,
  },
  // The last one's label lines up with the cards' edge; the touch area runs
  // past it.
  lastAction: {
    marginRight: -space.sm,
  },
  // Its touch area runs past the title's row, above and below, so the row is
  // as high as with a link.
  icon: {
    marginVertical: -space.sm,
  },
  // The icon itself ends where a link's label does.
  lastIcon: {
    marginRight: -space.md,
  },
});
