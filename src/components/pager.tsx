import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { settleCurve } from '@/settle-curve';
import { motion } from '@/theme';

type Page = { key: string };

type Props<P extends Page> = {
  // The pages a swipe can reach, in order. A swipe goes one page either way.
  pages: P[];
  // The page the data says is on screen. When it changes, the pager slides to
  // it: leftwards when it comes later in the order, or when the page that was
  // on screen is gone, and rightwards when it comes earlier.
  shownKey: string;
  renderPage: (page: P) => ReactNode;
  // Moves the data to the page a swipe is bringing in, the moment the finger
  // lets go, so the data has moved by the time the page lands. Resolves false
  // when that was refused, and the pager slides back to the page the data
  // still shows.
  onSwipe: (page: P) => Promise<boolean>;
  // A swipe has begun.
  onSwipeStart?: () => void;
  // Holds the page on screen: a swipe gives at either side, as past the
  // first page or the last, and springs back.
  locked?: boolean;
};

// A slide that's under way: the page coming in, which way it comes, and
// whether a swipe brought it, its slide already under way on the UI thread.
// 1 is forward: it comes in from the right as the page on screen leaves left.
type Incoming = { key: string; dir: 1 | -1; swiped: boolean };

// How far a finger moves sideways before the pages follow it, and up or down
// before it's scrolling instead.
const swipeSlop = 16;
const scrollSlop = 10;
// A swipe turns the page once it's this share of the way across, or flung
// faster than this (dp a second).
const turnShare = 0.25;
const flingSpeed = 500;
// Past the first page or the last, the page gives this much under the finger,
// then springs back.
const edgeGive = 0.2;

// A page the app moves slides in from rest, on Material's curve.
const slideTiming = {
  duration: motion.duration,
  easing: Easing.bezier(...motion.easing),
};

// A page a finger lets go of carries on at the finger's speed and settles
// without a bounce, in as long as a slide takes (see settle-curve.ts): the
// curve above starts from rest, so the page would stop under the finger before
// sliding on.
function settle(from: number, to: number, velocity: number, done?: () => void) {
  'worklet';
  const { duration } = motion;
  return withTiming(to, { duration, easing: settleCurve(to - from, velocity, duration) }, done);
}

// Pages side by side, swiped between, one on screen at a time; any change of
// the page shown slides it in the same way.
//
// Three slots hold the page on screen and the one either side of it, and
// stand side by side. Which slot is in the middle is kept on the UI thread,
// so a slide can end, its new page taking the middle and its offset going
// back to nothing, in one frame. React learns of it afterwards, and each slot
// still holds the same page, so nothing is drawn afresh.
//
// A swipe that turns the page tells React as the finger lets go, not once
// the page has landed: the data moves while the page slides, and the next
// swipe can start as soon as it lands.
export function Pager<P extends Page>({
  pages,
  shownKey,
  renderPage,
  onSwipe,
  onSwipeStart,
  locked = false,
}: Props<P>) {
  const window = useWindowDimensions();
  const width = useSharedValue(window.width);
  // How far the pages are moved sideways from where they rest.
  const drag = useSharedValue(0);
  // Which slot is in the middle: on the UI thread, and as React last heard.
  const center = useSharedValue(1);
  const [centerSlot, setCenterSlot] = useState(1);
  // While a swipe's last stretch plays out, before React hears of it.
  const settling = useSharedValue(false);
  // Whether the swipe under way has hold of the pages, and where the finger
  // would have started for them to stand where it took hold: at nothing,
  // unless it caught them springing back or took hold part way through.
  const holding = useSharedValue(false);
  const grabbed = useSharedValue(0);
  // After a swipe, until the data has moved: the page the data showed before.
  const [awaiting, setAwaiting] = useState<string | null>(null);
  const [displayed, setDisplayed] = useState(shownKey);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  // The same, for a slide's end, which comes from the UI thread: as last drawn,
  // or as a swipe has just set it, as a slide can end before that's drawn (at
  // once, with the phone's animations off).
  const landing = useRef(incoming);
  landing.current = incoming;

  // Each page as last seen, so one that's gone can still slide out.
  const seen = useRef(new Map<string, P>());
  for (const page of pages) seen.current.set(page.key, page);

  const indexOf = (key: string) => pages.findIndex(page => page.key === key);
  const at = indexOf(displayed);
  const prev =
    incoming?.dir === -1 ? seen.current.get(incoming.key) : at > 0 ? pages[at - 1] : undefined;
  const next =
    incoming?.dir === 1
      ? seen.current.get(incoming.key)
      : at !== -1 && at < pages.length - 1
        ? pages[at + 1]
        : undefined;
  const neighbours = useRef({ prev, next, shownKey });
  neighbours.current = { prev, next, shownKey };
  const still = incoming === null && awaiting === null;

  // Once the data shows another page than the screen, slide to it.
  useEffect(() => {
    if (awaiting !== null) {
      // The swipe's move is on its way; once it's made, the data shows the
      // page the swipe brought in, which needs no slide.
      if (shownKey !== awaiting) setAwaiting(null);
      return;
    }
    if (incoming) return;
    if (shownKey === displayed) return;
    const from = indexOf(displayed);
    const to = indexOf(shownKey);
    setIncoming({ key: shownKey, dir: from === -1 || to > from ? 1 : -1, swiped: false });
  });

  // The page coming in is now in its slot, off screen: slide it in. A swipe's
  // page is already sliding.
  useEffect(() => {
    if (!incoming || incoming.swiped) return;
    const { dir } = incoming;
    drag.value = withTiming(-dir * width.value, slideTiming, () => {
      center.value = (center.value + dir + 3) % 3;
      drag.value = 0;
      scheduleOnRN(landed, dir);
    });
  }, [incoming]);

  function landed(dir: 1 | -1) {
    setCenterSlot(slot => (slot + dir + 3) % 3);
    const key = landing.current?.key;
    if (key !== undefined) setDisplayed(key);
    setIncoming(null);
  }

  // A swipe has let go far enough to turn the page, which slides on to land.
  function turning(dir: 1 | -1) {
    const { prev, next, shownKey } = neighbours.current;
    const page = dir === 1 ? next : prev;
    if (!page) return;
    landing.current = { key: page.key, dir, swiped: true };
    setIncoming(landing.current);
    setAwaiting(shownKey);
    void onSwipe(page).then(moved => {
      if (!moved) setAwaiting(null);
    });
  }

  // Whether a swipe can start, and which ways it can go, where the gesture
  // reads them on the UI thread. The gesture is made once and never switched
  // off: it ignores what comes while the pager isn't still.
  const ready = useSharedValue(still);
  const canBack = useSharedValue(!locked && prev !== undefined);
  const canForward = useSharedValue(!locked && next !== undefined);
  useEffect(() => {
    ready.value = still;
    canBack.value = !locked && prev !== undefined;
    canForward.value = !locked && next !== undefined;
  });
  // What the gesture calls back on the JS thread, as last drawn.
  const calls = useRef({ turning, landed, onSwipeStart });
  calls.current = { turning, landed, onSwipeStart };

  const pan = useMemo(() => {
    const turn = (dir: 1 | -1) => calls.current.turning(dir);
    const land = (dir: 1 | -1) => calls.current.landed(dir);
    const start = () => calls.current.onSwipeStart?.();
    // Takes hold of the pages where they stand, once the finger is `moved`
    // from where it started: caught springing back, they stop there.
    const takeHold = (moved: number) => {
      'worklet';
      const at = drag.value;
      cancelAnimation(drag);
      grabbed.value = ((at < 0 ? !canForward.value : !canBack.value) ? at / edgeGive : at) - moved;
      holding.value = true;
      scheduleOnRN(start);
    };
    return Gesture.Pan()
      .activeOffsetX([-swipeSlop, swipeSlop])
      .failOffsetY([-scrollSlop, scrollSlop])
      .onStart(() => {
        holding.value = false;
        if (ready.value && !settling.value) takeHold(0);
      })
      .onUpdate(event => {
        if (!ready.value || settling.value) {
          holding.value = false;
          return;
        }
        // Begun before the last page landed: the pages follow the finger from
        // here on, rather than jump to it.
        if (!holding.value) takeHold(event.translationX);
        const x = grabbed.value + event.translationX;
        const blocked = x < 0 ? !canForward.value : !canBack.value;
        drag.value = blocked ? x * edgeGive : x;
      })
      .onEnd((event, finished) => {
        if (!ready.value || settling.value) return;
        // Let go just as the last page landed, it turns the page all the same.
        if (!holding.value) takeHold(0);
        const x = grabbed.value + event.translationX;
        const dir = x < 0 ? 1 : -1;
        const allowed = dir === 1 ? canForward.value : canBack.value;
        // How fast the page moves: as fast as the finger, or slower where it
        // only gives.
        const speed = allowed ? event.velocityX : event.velocityX * edgeGive;
        const flung =
          Math.abs(event.velocityX) > flingSpeed && Math.sign(event.velocityX) === Math.sign(x);
        if (!finished || !allowed || (Math.abs(x) < width.value * turnShare && !flung)) {
          // Cut short, or not far enough: back to the page it left.
          drag.value = settle(drag.value, 0, speed);
          return;
        }
        settling.value = true;
        scheduleOnRN(turn, dir);
        drag.value = settle(drag.value, -dir * width.value, speed, () => {
          center.value = (center.value + dir + 3) % 3;
          drag.value = 0;
          settling.value = false;
          scheduleOnRN(land, dir);
        });
      });
  }, []);

  // The page in each slot, by where the slot stands from the middle.
  const pageFor = (role: number) =>
    role === 0 ? (pages[at] ?? seen.current.get(displayed)) : role < 0 ? prev : next;

  return (
    <GestureDetector gesture={pan}>
      <View
        pointerEvents={incoming ? 'none' : 'auto'}
        onLayout={event => {
          width.value = event.nativeEvent.layout.width;
        }}
        style={styles.pager}
      >
        {[0, 1, 2].map(slot => {
          const role = roleOf(slot, centerSlot);
          const page = pageFor(role);
          return (
            <Slot key={slot} slot={slot} center={center} drag={drag} width={width} onScreen={role === 0}>
              {page && <PageContent key={page.key} page={page} render={renderPage} />}
            </Slot>
          );
        })}
      </View>
    </GestureDetector>
  );
}

// A page as renderPage draws it. A swipe changes the pager three times, as
// it lets go, as the data moves and as the page lands, but none of the pages:
// they're drawn again only when the page or renderPage changes.
const PageContent = memo(function PageContent({
  page,
  render,
}: {
  page: Page;
  // A method, so a renderPage for a narrower kind of page fits.
  render(page: Page): ReactNode;
}) {
  return <>{render(page)}</>;
});

// Where a slot stands from the middle one: -1 before it, 0, or 1 after it.
function roleOf(slot: number, center: number): number {
  'worklet';
  return ((slot - center + 4) % 3) - 1;
}

type SlotProps = {
  slot: number;
  center: SharedValue<number>;
  drag: SharedValue<number>;
  width: SharedValue<number>;
  onScreen: boolean;
  children: ReactNode;
};

// One of the three places a page can be: on screen, or beside it, out of
// sight and out of TalkBack's reach until a swipe brings it in.
function Slot({ slot, center, drag, width, onScreen, children }: SlotProps) {
  const placed = useAnimatedStyle(() => ({
    transform: [{ translateX: roleOf(slot, center.value) * width.value + drag.value }],
  }));

  return (
    <Animated.View
      pointerEvents={onScreen ? 'auto' : 'none'}
      importantForAccessibility={onScreen ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!onScreen}
      style={[StyleSheet.absoluteFill, placed]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pager: {
    flex: 1,
    overflow: 'hidden',
  },
});
