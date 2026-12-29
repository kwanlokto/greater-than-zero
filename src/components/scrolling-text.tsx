import { useIsFocused } from 'expo-router';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText, type TextTone } from '@/components/app-text';
import { cutBy, fadesAt, scrollCycle, scrolledAt, scrolls, wordsOf } from '@/text-scroll';
import { alpha, space, type TextVariant } from '@/theme';
import { useAnimationsOff } from '@/use-animations-off';

type Props = Omit<TextProps, 'children' | 'numberOfLines' | 'onLayout' | 'style'> & {
  children: string;
  variant?: TextVariant;
  tone?: TextTone;
  // The colour the line stands on, which its text fades into where it's cut.
  on: string;
  // How the text looks: its colour, digits or alignment.
  style?: StyleProp<TextStyle>;
  // The line's place in its row, such as how much of it it takes.
  lineStyle?: StyleProp<ViewStyle>;
};

// Whether the part of the screen a line is on is the one in view: the Pager
// says so of each of its pages.
export const InView = createContext(true);

// Whether the phone's animations are off is minded by the line itself, as it is
// now. Reanimated goes by what it was when the app was opened.
const reduceMotion = ReduceMotion.Never;

// In ms, longer than another screen takes to cover this one.
const coverTime = 500;

// In ms, how often a cut line looks whether it's been scrolled into view.
const lookAgain = 500;

// Text kept to one line that scrolls along when it doesn't fit, over and over
// while its screen is open, for the lifter to read all of it. It moves within
// its own room and nothing around it does (see ADR 0004, "a line too long
// scrolls"). It starts over as it's come back to, and as its words change.
// text-scroll.ts has the timing.
//
// With the phone's animations off it stays still and is cut with "…", where
// `ellipsizeMode` says. Buttons, tabs and boxes don't take it: what's about to
// be pressed keeps still.
export function ScrollingText({
  children,
  variant,
  tone,
  on,
  style,
  lineStyle,
  ...props
}: Props) {
  const line = useRef<View>(null);
  const [room, setRoom] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const animationsOff = useAnimationsOff();
  const cut = animationsOff ? 0 : cutBy(textWidth, room);

  // The line again, as long as its text is.
  const whole = (
    <AppText
      variant={variant}
      tone={tone}
      numberOfLines={1}
      onLayout={event => setTextWidth(event.nativeEvent.layout.width)}
      style={style}
    >
      {children}
    </AppText>
  );

  return (
    <View
      ref={line}
      onLayout={event => setRoom(event.nativeEvent.layout.width)}
      style={[styles.line, lineStyle]}
    >
      {/* The line as it would be without scrolling. It gives the line its
          size, and TalkBack reads it whole; while it's cut, the copy over it
          is what's seen. */}
      <AppText
        variant={variant}
        tone={tone}
        numberOfLines={1}
        {...props}
        style={[style, cut > 0 && styles.clear]}
      >
        {children}
      </AppText>
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, styles.window, cut === 0 && styles.unseen]}
      >
        {/* A list can have a hundred lines, few of them cut, so one that fits
            is only measured. */}
        {cut > 0 ? (
          <Scrolling line={line} cut={cut} words={wordsOf(children)} on={on}>
            {whole}
          </Scrolling>
        ) : (
          <View style={styles.strip}>{whole}</View>
        )}
      </View>
    </View>
  );
}

type ScrollingProps = {
  line: RefObject<View | null>;
  // How much of the line there's no room for.
  cut: number;
  // What it says, which it starts over for a change of.
  words: string;
  on: string;
  children: ReactNode;
};

// A line that's cut, moving along behind its fades.
function Scrolling({ line, cut, words, on, children }: ScrollingProps) {
  const inView = useContext(InView);
  const open = useIsFocused() && inView;
  const shown = useOnScreen(line, open) && open;
  const moves = scrolls(cut);
  // In ms, how far into its cycle the line is.
  const time = useSharedValue(0);
  // What it has said since it last set off, or null while it's out of view.
  const saying = useRef<string | null>(null);

  useEffect(() => {
    if (!shown) {
      saying.current = null;
      // It stands where it is while the screen is covered or its page turned,
      // then goes back out of sight, so it's never seen jumping.
      time.value = withDelay(coverTime, withTiming(0, { duration: 0, reduceMotion }), reduceMotion);
    } else {
      // A clock in the line makes it longer as it gains a digit, at 10:00 say:
      // it goes on from where it is, to its new end.
      const from = saying.current === words ? time.value : 0;
      saying.current = words;
      time.value = from;
      if (moves) {
        const cycle = scrollCycle(cut);
        const along = (start: number) =>
          withTiming(cycle, {
            duration: Math.max(0, cycle - start),
            easing: Easing.linear,
            reduceMotion,
          });
        const back = withTiming(0, { duration: 0, reduceMotion });
        const round = withRepeat(along(0), -1, false, undefined, reduceMotion);
        time.value = from === 0 ? round : withSequence(reduceMotion, along(from), back, round);
      }
    }
    return () => cancelAnimation(time);
  }, [shown, moves, cut, words, time]);

  const scrolled = useDerivedValue(() => (moves ? scrolledAt(time.value, cut) : 0));
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: -scrolled.value }] }));
  const startFade = useAnimatedStyle(() => ({ opacity: fadesAt(scrolled.value, cut).start }));
  const endFade = useAnimatedStyle(() => ({ opacity: fadesAt(scrolled.value, cut).end }));

  return (
    <>
      <Animated.View style={[styles.strip, moved]}>{children}</Animated.View>
      <Animated.View style={[styles.fade, styles.atStart, fadeFrom(on, 'right'), startFade]} />
      <Animated.View style={[styles.fade, styles.atEnd, fadeFrom(on, 'left'), endFade]} />
    </>
  );
}

// Whether a line is within the window, as a list runs on below it: a line down
// there starts once it's scrolled to, for the lifter to read from its start.
// One just behind the bar at the top, or a panel at the foot, counts as within.
function useOnScreen(line: RefObject<View | null>, open: boolean): boolean {
  const { height } = useWindowDimensions();
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    if (!open) return;
    const look = () =>
      line.current?.measureInWindow((x, y, width, lineHeight) =>
        setOnScreen(y + lineHeight > 0 && y < height),
      );
    look();
    const looking = setInterval(look, lookAgain);
    return () => clearInterval(looking);
  }, [line, open, height]);

  return onScreen;
}

// From the colour a line stands on to nothing.
function fadeFrom(color: string, towards: 'left' | 'right'): ViewStyle {
  return {
    experimental_backgroundImage: `linear-gradient(to ${towards}, ${color}, ${alpha(color, 0)})`,
  };
}

const styles = StyleSheet.create({
  // A centred line would otherwise be as wide as its text.
  line: {
    maxWidth: '100%',
  },
  clear: {
    color: 'transparent',
  },
  unseen: {
    opacity: 0,
  },
  window: {
    overflow: 'hidden',
  },
  // Wider than any line, so its text is as wide as it would like to be.
  strip: {
    position: 'absolute',
    flexDirection: 'row',
    width: 10000,
  },
  fade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: space.lg,
  },
  atStart: {
    left: 0,
  },
  atEnd: {
    right: 0,
  },
});
