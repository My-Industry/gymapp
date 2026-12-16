// The opening screen: the Gym Manager logo. The phone's own splash screen shows the gold figure on navy; this
// continues from exactly that picture. The figure moves up, "GYM" swipes in from the left, "MANAGER" from the
// right, then the tagline fades in. It stays until the app knows whether you are signed in, then fades away.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as SplashScreen from 'expo-splash-screen';
import {
  EMBLEM_XML, GYM_RATIO, GYM_XML, MANAGER_RATIO, MANAGER_XML, SPACE_RATIO, TAGLINE_RATIO, TAGLINE_XML,
} from '@/components/logoXml';

const NAVY = '#060816';
const EMBLEM_BOX = 200; // same size as the phone's splash image (app.json: imageWidth)
const MIN_SHOW_MS = 2300; // the animation always gets to finish
const MAX_SHOW_MS = 7000; // never hold up the app longer than this
const FADE_MS = 350;

SplashScreen.preventAutoHideAsync().catch(() => {});

const run = (value, toValue, duration, delay = 0, easing = Easing.out(Easing.cubic)) =>
  Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: true });

/** `ready`: the app has something to show underneath. `onDone`: the splash is finished and can be removed. */
export default function AnimatedSplash({ ready, onDone }) {
  const { width: screenWidth } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState(null); // null until we know
  const [minTimePassed, setMinTimePassed] = useState(false);
  const [maxTimePassed, setMaxTimePassed] = useState(false);

  const lift = useRef(new Animated.Value(0)).current; // 0 = figure in the middle, 1 = moved up
  const left = useRef(new Animated.Value(0)).current; // "GYM"
  const right = useRef(new Animated.Value(0)).current; // "MANAGER"
  const tagline = useRef(new Animated.Value(0)).current;
  const overall = useRef(new Animated.Value(1)).current; // the whole splash, for the fade out
  const started = useRef(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduceMotion(Boolean(on))).catch(() => alive && setReduceMotion(false));
    return () => { alive = false; };
  }, []);

  // Start once we know about reduced motion.
  useEffect(() => {
    if (reduceMotion === null || started.current) return undefined;
    started.current = true;
    SplashScreen.hideAsync().catch(() => {}); // our picture is already underneath, so there's no flash
    if (reduceMotion) {
      [lift, left, right, tagline].forEach((v) => v.setValue(1));
    } else {
      Animated.parallel([
        run(lift, 1, 650, 250, Easing.inOut(Easing.cubic)),
        run(left, 1, 700, 450, Easing.out(Easing.exp)),
        run(right, 1, 700, 450, Easing.out(Easing.exp)),
        run(tagline, 1, 500, 1050),
      ]).start();
    }
    const min = setTimeout(() => setMinTimePassed(true), reduceMotion ? 900 : MIN_SHOW_MS);
    const max = setTimeout(() => setMaxTimePassed(true), MAX_SHOW_MS);
    return () => { clearTimeout(min); clearTimeout(max); };
  }, [reduceMotion, lift, left, right, tagline]);

  const leaving = useRef(false);
  useEffect(() => {
    if (leaving.current || !((ready && minTimePassed) || maxTimePassed)) return;
    leaving.current = true;
    run(overall, 0, FADE_MS, 0, Easing.in(Easing.quad)).start(() => onDone());
  }, [ready, minTimePassed, maxTimePassed, overall, onDone]);

  // Sizes: the words are as wide as the screen allows, up to 330.
  const textHeight = Math.min(330, screenWidth - 48) / ((GYM_RATIO + SPACE_RATIO + MANAGER_RATIO));
  const gap = textHeight * SPACE_RATIO;
  const taglineWidth = Math.min(320, screenWidth - 48);
  const taglineHeight = taglineWidth / TAGLINE_RATIO;
  // Everything under the figure. The figure starts centred and moves up by half of it.
  const below = textHeight + 8 + taglineHeight + 14;
  const slide = screenWidth * 0.6;

  const fromLeft = left.interpolate({ inputRange: [0, 1], outputRange: [-slide, 0] });
  const fromRight = right.interpolate({ inputRange: [0, 1], outputRange: [slide, 0] });
  const lifted = lift.interpolate({ inputRange: [0, 1], outputRange: [below / 2, 0] });

  return (
    <Animated.View style={[styles.root, { opacity: overall }]} pointerEvents="auto" accessibilityLabel="Gym Manager" accessible>
      <View style={styles.column}>
        <Animated.View style={{ transform: [{ translateY: lifted }] }}>
          <SvgXml xml={EMBLEM_XML} width={EMBLEM_BOX} height={EMBLEM_BOX} />
        </Animated.View>

        <View style={[styles.words, { height: textHeight, gap, marginTop: 8 }]}>
          <Animated.View style={{ opacity: left, transform: [{ translateX: fromLeft }] }}>
            <SvgXml xml={GYM_XML} width={textHeight * GYM_RATIO} height={textHeight} />
          </Animated.View>
          <Animated.View style={{ opacity: right, transform: [{ translateX: fromRight }] }}>
            <SvgXml xml={MANAGER_XML} width={textHeight * MANAGER_RATIO} height={textHeight} />
          </Animated.View>
        </View>

        <Animated.View style={{ marginTop: 14, opacity: tagline, transform: [{ translateY: tagline.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
          <SvgXml xml={TAGLINE_XML} width={taglineWidth} height={taglineHeight} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  column: { alignItems: 'center' },
  words: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
