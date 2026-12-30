import * as Haptics from 'expo-haptics';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  BackHandler,
  Dimensions,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type TextInput,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { Easing, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { disabledTint, tintFor } from '@/components/button';
import { Icon } from '@/components/icon';
import {
  closesOnTouch,
  keypadClosed,
  keysFor,
  left,
  markedIn,
  nextBox,
  opened,
  typed,
  typedByHand,
  type Keypad,
  type NumberKind,
  type Point,
  type Rect,
  type TypingKey,
} from '@/keypad';
import {
  maxFontScale,
  minTouch,
  quickMotion,
  radius,
  ripple,
  space,
  type,
  useAppTheme,
} from '@/theme';

export type { NumberKind } from '@/keypad';

// Notch's own number keypad (ADR 0006), drawn once below every screen, and
// the number boxes it types into. What a key does, where Next goes and when
// a tap closes it are decided in keypad.ts; this draws it and wires it to
// the boxes.

// A number box, as the keypad knows it.
type Box = {
  // The screen it's on, whose boxes a tap that closes the keypad is off,
  // and the form it's in, whose boxes Next moves among.
  screen: string;
  form: string;
  // Where it's drawn, label and all, measured for Next's order and for
  // whether a tap was on it.
  outline: RefObject<View | null>;
  input: RefObject<TextInput | null>;
  // What it holds and takes, and how to change it, as of its last render.
  latest: RefObject<LatestBox>;
};

type LatestBox = { text: string; kind: NumberKind; change: (text: string) => void };

type Host = {
  register: (id: string, box: Box) => () => void;
  focused: (id: string) => void;
  blurred: (id: string) => void;
  typedByHand: (id: string) => void;
  close: () => void;
};

const HostContext = createContext<Host | null>(null);
// Which box is open, for the boxes; whether one is, for all else.
const KeypadContext = createContext<Keypad>(keypadClosed);
const OpenContext = createContext(false);
const ScreenContext = createContext('screen');
const FormContext = createContext('screen');

// Whether the keypad is open, for what makes room for it: the bars it covers
// and the rest panel it slims.
export function useKeypadOpen(): boolean {
  return useContext(OpenContext);
}

// Closes the keypad, if it's open, as Done does: for a swipe that takes the
// box it types into off screen, and for what fills that box in.
export function useCloseKeypad(): () => void {
  const host = useContext(HostContext);
  return host?.close ?? noop;
}

function noop() {}

// The number boxes inside are one screen's, and one form, unless a
// KeypadForm inside makes some a form of their own.
export function KeypadScreen({ children }: { children: ReactNode }) {
  const screen = useId();
  return (
    <ScreenContext value={screen}>
      <FormContext value={screen}>{children}</FormContext>
    </ScreenContext>
  );
}

// The number boxes inside are a form of their own: Next moves among them
// and no further.
export function KeypadForm({ children }: { children: ReactNode }) {
  const form = useId();
  return <FormContext value={form}>{children}</FormContext>;
}

// How long a box that's lost focus waits for another number box to take it,
// before the keypad closes.
const handOverWait = 100;

// The screens, with the keypad docked below them while it's open: they
// shrink to make room for it.
export function KeypadHost({ children }: { children: ReactNode }) {
  const [keypad, setKeypad] = useState<Keypad>(keypadClosed);
  // The same, for handlers that run before the next render.
  const current = useRef(keypad);
  const boxes = useRef(new Map<string, Box>()).current;
  const touchStart = useRef<Point | null>(null);
  // A box that's just lost focus, waiting to see if another takes it.
  const handOver = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Whether Next has somewhere to go from a box, once its place is measured.
  const [nextFrom, setNextFrom] = useState<{ box: string; hasNext: boolean } | null>(null);

  const host = useMemo<Host>(() => {
    const set = (next: Keypad) => {
      current.current = next;
      setKeypad(next);
    };
    return {
      register: (id, box) => {
        boxes.set(id, box);
        return () => {
          boxes.delete(id);
          if (current.current.box === id) set(keypadClosed);
        };
      },
      focused: id => {
        clearTimeout(handOver.current);
        set(opened(id));
      },
      // Another box taking the focus is heard after this one lost it, or
      // before: either way the keypad stays open on that one.
      blurred: id => {
        clearTimeout(handOver.current);
        handOver.current = setTimeout(() => {
          const after = left(current.current, id);
          if (after !== current.current) set(after);
        }, handOverWait);
      },
      typedByHand: id => {
        if (current.current.box === id) set(typedByHand(current.current));
      },
      close: () => {
        const open = current.current.box;
        if (open === null) return;
        set(keypadClosed);
        // Ends the box's editing, so one that saves when it's left saves.
        boxes.get(open)?.input.current?.blur();
      },
    };
  }, [boxes]);

  // The boxes on the open box's screen, or in its form, where they are now.
  const placesBeside = async (open: string, among: 'screen' | 'form') => {
    const beside = boxes.get(open)?.[among];
    const ids = [...boxes].filter(([, box]) => box[among] === beside).map(([id]) => id);
    const rects = await Promise.all(ids.map(id => measured(boxes.get(id)!)));
    return ids
      .map((id, i) => ({ id, rect: rects[i] }))
      .filter((place): place is { id: string; rect: Rect } => place.rect !== null);
  };

  const nextAfter = async (open: string) => {
    const places = await placesBeside(open, 'form');
    return nextBox(
      places.map(({ id, rect }) => ({ box: id, x: rect.x, y: rect.y })),
      open,
      Dimensions.get('window').width,
    );
  };

  // Whether Next has somewhere to go, from the box just opened.
  useEffect(() => {
    const open = keypad.box;
    if (open === null) return;
    let stale = false;
    void nextAfter(open).then(next => {
      if (!stale) setNextFrom({ box: open, hasNext: next !== null });
    });
    return () => {
      stale = true;
    };
    // Measured as the box opens; nextAfter reads the boxes as they are then.
  }, [keypad.box]);

  // Back closes the keypad before it leaves the screen.
  const isOpen = keypad.box !== null;
  useEffect(() => {
    if (!isOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      host.close();
      return true;
    });
    return () => subscription.remove();
  }, [isOpen, host]);

  const press = (key: TypingKey) => {
    const open = current.current.box;
    const box = open === null ? undefined : boxes.get(open);
    if (!box) return;
    const { text, kind, change } = box.latest.current;
    const after = typed(current.current, key, { text, kind });
    if (after.keypad.replacing !== current.current.replacing) {
      current.current = after.keypad;
      setKeypad(after.keypad);
    }
    if (after.text !== text) {
      // Held until the box draws it, so a quick second key types after it.
      box.latest.current = { ...box.latest.current, text: after.text };
      change(after.text);
    }
  };

  const next = async () => {
    const open = current.current.box;
    if (open === null) return;
    const to = await nextAfter(open);
    // Moving on ends the box's editing, as tapping the next box would.
    if (to !== null && current.current.box === open) boxes.get(to)?.input.current?.focus();
  };

  // A tap anywhere on the screens but a number box closes the keypad; a
  // scroll doesn't.
  const onTouchStart = (event: GestureResponderEvent) => {
    touchStart.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
  };
  const onTouchEnd = (event: GestureResponderEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    const open = current.current.box;
    if (start === null || open === null) return;
    const end = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
    void placesBeside(open, 'screen').then(places => {
      // Closed meanwhile, or moved to another box.
      if (current.current.box !== open) return;
      if (closesOnTouch(start, end, places.map(place => place.rect))) host.close();
    });
  };
  const onTouchCancel = () => {
    touchStart.current = null;
  };

  const box = keypad.box === null ? undefined : boxes.get(keypad.box);
  // Until the box's place is measured, Next stays as it was; pressed with
  // nowhere to go, it does nothing.
  const hasNext = nextFrom?.box === keypad.box ? nextFrom.hasNext : true;

  return (
    <HostContext value={host}>
      <KeypadContext value={keypad}>
        <OpenContext value={isOpen}>
          <View
            style={styles.screens}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchCancel}
          >
            {children}
          </View>
          {box && (
            <KeypadPanel
              kind={box.latest.current.kind}
              hasNext={hasNext}
              onKey={press}
              onNext={next}
              onDone={host.close}
            />
          )}
        </OpenContext>
      </KeypadContext>
    </HostContext>
  );
}

function measured(box: Box): Promise<Rect | null> {
  return new Promise(resolve => {
    const view = box.outline.current;
    if (!view) {
      resolve(null);
      return;
    }
    view.measure((_x, _y, width, height, pageX, pageY) =>
      // Nothing drawn: a box that's gone, or hidden.
      resolve(width === 0 && height === 0 ? null : { x: pageX, y: pageY, width, height }),
    );
  });
}

type NumberBoxProps = Pick<
  TextInputProps,
  'showSoftInputOnFocus' | 'caretHidden' | 'selection' | 'pointerEvents' | 'onChangeText'
>;

type NumberBox = {
  // For the box as drawn, label and all.
  outline: RefObject<View | null>;
  // What its text box is given.
  textInput: NumberBoxProps;
  // A tap on the box.
  press: () => void;
  // For its text box's focus and blur.
  focused: () => void;
  blurred: () => void;
};

// What a text box that takes numbers needs to type from the keypad rather
// than the phone's keyboard. Nothing, for a box that takes words.
export function useNumberBox(
  kind: NumberKind | undefined,
  input: RefObject<TextInput | null>,
  { value, onChangeText }: Pick<TextInputProps, 'value' | 'onChangeText'>,
): NumberBox | null {
  const id = useId();
  const host = useContext(HostContext);
  const screen = useContext(ScreenContext);
  const form = useContext(FormContext);
  const keypad = useContext(KeypadContext);
  const outline = useRef<View>(null);
  const text = value ?? '';
  const drawn: LatestBox = { text, kind: kind ?? 'whole', change: onChangeText ?? noop };
  const latest = useRef(drawn);
  useLayoutEffect(() => {
    latest.current = drawn;
  });

  const joins = kind !== undefined && host !== null;
  useEffect(() => {
    if (!joins) return;
    return host.register(id, { screen, form, outline, input, latest });
  }, [joins, host, id, screen, form, input]);

  if (!joins) return null;
  return {
    outline,
    textInput: {
      showSoftInputOnFocus: false,
      // Keys type at the end, so there's no caret to move.
      caretHidden: true,
      selection: markedIn(keypad, id, text),
      // The box takes the tap, below.
      pointerEvents: 'none',
      // From a hardware keyboard.
      onChangeText: changed => {
        host.typedByHand(id);
        onChangeText?.(changed);
      },
    },
    press: () => {
      if (input.current?.isFocused()) return;
      // Put away the phone's keyboard, should a text box have it up: a box
      // that doesn't open it on focus doesn't close it either.
      Keyboard.dismiss();
      input.current?.focus();
    },
    focused: () => host.focused(id),
    blurred: () => host.blurred(id),
  };
}

// The keypad's keys: 48 high, as a touch target is, with a gap between.
const keyHeight = minTouch;
const keyGap = space.sm;

type PanelProps = {
  kind: NumberKind;
  hasNext: boolean;
  onKey: (key: TypingKey) => void;
  onNext: () => void;
  onDone: () => void;
};

// Four rows of keys: 1–9 as a phone's, then ".", 0 and "−", with delete at
// the top right and Next and Done below it. A key the box doesn't take leaves
// its place empty, so the keypad keeps its shape from box to box.
function KeypadPanel({ kind, hasNext, onKey, onNext, onDone }: PanelProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const shown = keysFor(kind);
  const digitRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ] as const;

  return (
    <Animated.View
      entering={SlideInDown.duration(quickMotion.duration).easing(slideEasing)}
      exiting={SlideOutDown.duration(quickMotion.duration).easing(slideEasing)}
      style={[
        styles.panel,
        { backgroundColor: colors.surfaceContainer, paddingBottom: keyGap + insets.bottom },
      ]}
    >
      <View style={styles.digits}>
        {digitRows.map(row => (
          <View key={row[0]} style={styles.row}>
            {row.map(digit => (
              <Key key={digit} label={digit} onPress={() => onKey(digit)} style={styles.cell} />
            ))}
          </View>
        ))}
        <View style={styles.row}>
          {shown.decimalPoint ? (
            <Key
              label="."
              accessibilityLabel="Decimal point"
              onPress={() => onKey('.')}
              style={styles.cell}
            />
          ) : (
            <View style={[styles.key, styles.cell]} />
          )}
          <Key label="0" onPress={() => onKey('0')} style={styles.cell} />
          {shown.minus ? (
            <Key
              label="−"
              accessibilityLabel="Minus"
              onPress={() => onKey('−')}
              style={styles.cell}
            />
          ) : (
            <View style={[styles.key, styles.cell]} />
          )}
        </View>
      </View>
      <View style={styles.side}>
        <Key
          icon="backspace"
          accessibilityLabel="Delete"
          onPress={() => onKey('delete')}
          onLongPress={() => onKey('clear')}
        />
        <Key label="Next" tone="next" disabled={!hasNext} onPress={onNext} />
        <Key label="Done" tone="done" tall onPress={onDone} />
      </View>
    </Animated.View>
  );
}

// The keypad slides in and out on Material's standard curve.
const slideEasing = Easing.bezier(...quickMotion.easing);

type KeyProps = {
  label?: string;
  icon?: 'backspace';
  accessibilityLabel?: string;
  // A digit's key, or Next's tonal one, or Done's filled in the accent.
  tone?: 'digit' | 'next' | 'done';
  // Two rows high.
  tall?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

function Key({
  label,
  icon,
  accessibilityLabel,
  tone = 'digit',
  tall = false,
  disabled = false,
  onPress,
  onLongPress,
  style,
}: KeyProps) {
  const { colors } = useAppTheme();
  // Next and Done as a tonal and a filled button are; a digit quieter still.
  const tint = disabled
    ? disabledTint(colors, 'tonal')
    : tone === 'done'
      ? tintFor(colors, 'filled', false)
      : tone === 'next'
        ? tintFor(colors, 'tonal', false)
        : { container: colors.surfaceContainerHighest, content: colors.onSurface };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      // A tick as a key goes down, as the phone's keyboard gives; it follows
      // the phone's touch feedback setting.
      onPressIn={() => {
        void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Keyboard_Tap).catch(noop);
      }}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={ripple(tint.content)}
      style={[styles.key, tall && styles.tall, { backgroundColor: tint.container }, style]}
    >
      {icon ? (
        <Icon name={icon} color={tint.content} />
      ) : (
        <Text
          maxFontSizeMultiplier={maxFontScale}
          numberOfLines={1}
          style={[tone === 'digit' ? type.titleLarge : type.labelLarge, { color: tint.content }]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screens: {
    flex: 1,
  },
  panel: {
    flexDirection: 'row',
    gap: keyGap,
    paddingHorizontal: keyGap,
    paddingTop: keyGap,
  },
  digits: {
    flex: 3,
    gap: keyGap,
  },
  row: {
    flexDirection: 'row',
    gap: keyGap,
  },
  side: {
    flex: 1,
    gap: keyGap,
  },
  // One of a row's three.
  cell: {
    flex: 1,
  },
  key: {
    height: keyHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  // Rounded corners rather than round ends, which on a key this tall make a
  // long pill.
  tall: {
    height: keyHeight * 2 + keyGap,
    borderRadius: radius.xxl,
  },
});
