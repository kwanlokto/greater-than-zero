import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { useNumberBox, type NumberKind } from '@/components/keypad';
import { ProblemLine } from '@/components/problem-line';
import {
  alpha,
  fonts,
  maxFontScale,
  minTouch,
  radius,
  space,
  supportingInset,
  type,
  useAppTheme,
} from '@/theme';

type Props = Omit<TextInputProps, 'style'> & {
  // What the box is for, set in its outline. A labelled box belongs on the
  // screen itself, whose colour the label's gap in the outline is.
  label?: string;
  // A line of help under it.
  hint?: string;
  // Why what's typed is refused, once it is: said in the hint's place, with
  // the box's outline and label in the warning colour. A box given a hint
  // keeps the same height when its error shows.
  error?: string;
  // What the number is in, shown inside the box after it, e.g. "kg".
  suffix?: string;
  // An icon inside the box before the text, e.g. for a search.
  icon?: IconName;
  // Shows a button that empties the box while there's text in it.
  onClear?: () => void;
  align?: 'left' | 'center' | 'right';
  // Heavier text, for a name.
  strong?: boolean;
  // Larger, heavier figures, for a number being logged.
  numeral?: boolean;
  // 48 high rather than 56, for a box in a row of them.
  compact?: boolean;
  // A search bar: a filled pill, with no outline.
  search?: boolean;
  // A box for a number, and which kind: typed from Notch's own keypad rather
  // than the phone's keyboard.
  keypad?: NumberKind;
  // The box's place among its neighbours: its width or how it flexes.
  style?: StyleProp<ViewStyle>;
  // The text box inside, e.g. to focus it once its screen has come in.
  ref?: Ref<TextInput>;
};

// The app's text box: outlined, 56 high, and the whole box takes the tap,
// including its suffix. Its outline thickens in the accent while it's typed in.
export function Input({
  label,
  hint,
  error,
  suffix,
  icon,
  onClear,
  align = 'left',
  strong = false,
  numeral = false,
  compact = false,
  search = false,
  keypad,
  style,
  ref,
  ...props
}: Props) {
  const { colors } = useAppTheme();
  const input = useRef<TextInput>(null);
  useImperativeHandle(ref, () => input.current as TextInput, []);
  const [focused, setFocused] = useState(false);
  const numberBox = useNumberBox(keypad, input, props);
  const ring = focused && !search;
  // The outline's and the label's colour: the warning's while what's typed is
  // refused, the accent's while it's typed in.
  const accent = error ? colors.error : ring ? colors.primary : undefined;

  return (
    // All of it is the box to the number keypad, label and help line too.
    <View ref={numberBox?.outline} style={[label !== undefined && styles.labelled, style]}>
      <Pressable
        // The text box inside is what screen readers land on.
        accessible={false}
        onPress={numberBox?.press ?? (() => input.current?.focus())}
        style={[
          styles.box,
          search
            ? [styles.search, { backgroundColor: colors.surfaceContainerHigh }]
            : { borderColor: accent ?? colors.outline },
          compact && styles.compact,
          // The thicker outline takes its room from the padding, so nothing moves.
          ring && (compact ? styles.compactRing : styles.ring),
          props.multiline && styles.multiline,
        ]}
      >
        {icon && <Icon name={icon} color={colors.onSurfaceVariant} />}
        <TextInput
          ref={input}
          maxFontSizeMultiplier={maxFontScale}
          placeholderTextColor={colors.onSurfaceVariant}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          {...props}
          {...numberBox?.textInput}
          // Its label names it, unless it's given a fuller name of its own.
          accessibilityLabel={props.accessibilityLabel ?? label}
          onFocus={event => {
            setFocused(true);
            numberBox?.focused();
            props.onFocus?.(event);
          }}
          onBlur={event => {
            setFocused(false);
            numberBox?.blurred();
            props.onBlur?.(event);
          }}
          style={[
            styles.input,
            { color: colors.onSurface, textAlign: align },
            strong && styles.strong,
            numeral && styles.numeral,
            props.multiline && styles.multilineInput,
          ]}
        />
        {suffix !== undefined && (
          <Text
            maxFontSizeMultiplier={maxFontScale}
            numberOfLines={1}
            style={[type.bodyLarge, { color: colors.onSurfaceVariant }]}
          >
            {suffix}
          </Text>
        )}
        {onClear && !!props.value && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear"
            hitSlop={clearSlop}
            android_ripple={{
              color: alpha(colors.onSurfaceVariant, 0.12),
              borderless: true,
              radius: minTouch / 2,
            }}
            onPress={onClear}
          >
            <Icon name="cancel" filled color={colors.onSurfaceVariant} />
          </Pressable>
        )}
        {label !== undefined && (
          <Text
            maxFontSizeMultiplier={maxFontScale}
            numberOfLines={1}
            // The text box says it, as its own label.
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={[
              type.bodySmall,
              styles.label,
              ring && styles.labelRing,
              {
                color: accent ?? colors.onSurfaceVariant,
                backgroundColor: colors.surface,
              },
            ]}
          >
            {label}
          </Text>
        )}
      </Pressable>
      {error ? (
        <View style={styles.supporting}>
          <ProblemLine problem={error} inset />
        </View>
      ) : (
        hint !== undefined && (
          <AppText variant="bodySmall" tone="muted" style={[styles.supporting, styles.hint]}>
            {hint}
          </AppText>
        )
      )}
    </View>
  );
}

// The clear button's icon is 24, and its touch 48.
const clearSlop = (minTouch - 24) / 2;

// The label's top, inside the outline, that centres it on the outline.
const labelTop = -type.bodySmall.lineHeight / 2 - 1;

const styles = StyleSheet.create({
  // Room for the label, which stands half above the outline it sits in.
  labelled: {
    paddingTop: space.sm,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    borderWidth: 1,
    borderRadius: radius.xs,
    paddingHorizontal: space.lg,
  },
  ring: {
    borderWidth: 2,
    paddingHorizontal: space.lg - 1,
  },
  // Tighter inside too, as such a row is short of room.
  compact: {
    gap: space.xs,
    minHeight: 48,
    paddingHorizontal: space.sm,
  },
  compactRing: {
    borderWidth: 2,
    paddingHorizontal: space.sm - 1,
  },
  search: {
    borderWidth: 0,
    borderRadius: radius.full,
  },
  multiline: {
    alignItems: 'flex-start',
    paddingVertical: space.lg,
  },
  // No line height: Android would set the text off-centre in its box.
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.regular,
    fontSize: type.bodyLarge.fontSize,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  strong: {
    fontFamily: fonts.medium,
  },
  numeral: {
    fontFamily: fonts.medium,
    fontSize: type.numeral.fontSize,
  },
  multilineInput: {
    minHeight: 24,
    textAlignVertical: 'top',
  },
  // Sits in the outline, over a gap the colour of the screen.
  label: {
    position: 'absolute',
    top: labelTop,
    left: space.md,
    paddingHorizontal: space.xs,
  },
  // The thicker outline moves the inside in by 1, so the label keeps its place.
  labelRing: {
    top: labelTop - 1,
    left: space.md - 1,
  },
  // The line under the box: its help, or why what's typed is refused.
  supporting: {
    paddingTop: space.xs,
  },
  hint: {
    paddingHorizontal: supportingInset,
  },
});
