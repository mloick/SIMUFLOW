import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ILLUSTRATION_HEIGHT, ILLUSTRATION_WIDTH, LaunchIllustration } from '@/components/launch-illustration';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { WIDE_SCREEN_MIN } from '@/components/web-rail';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Connexion, version web sur grand écran (refonte web, étape 7) : à gauche,
 * le chemin en S du logo qui se trace en grand, avec un jeton qui le parcourt
 * en boucle, et la phrase qui dit à quoi sert SimuFlow ; à droite, le
 * formulaire de connexion. Avec « Réduire les animations », le chemin est
 * dessiné d'un coup et le jeton reste au départ.
 */

/** La connexion s'affiche-t-elle en deux colonnes ? */
export function useWideSignIn(): boolean {
  return useWindowDimensions().width >= WIDE_SCREEN_MIN;
}

const RADIUS = 52;
const HALF_TURN = Math.PI * RADIUS;
/** Les morceaux du chemin en S (le même que `LaunchIllustration`), dans l'ordre. */
const SEGMENTS = [184, HALF_TURN, 134, HALF_TURN, 202];
const TOTAL = SEGMENTS.reduce((sum, length) => sum + length, 0);

/** Le point du chemin en S à la distance `distance` du départ (coordonnées du dessin). */
export function pointOnTrail(distance: number): { x: number; y: number } {
  'worklet';
  let d = Math.min(Math.max(distance, 0), TOTAL);
  if (d <= 184) return { x: 78 + d, y: 120 };
  d -= 184;
  if (d <= HALF_TURN) {
    const angle = -Math.PI / 2 + d / RADIUS;
    return { x: 262 + RADIUS * Math.cos(angle), y: 172 + RADIUS * Math.sin(angle) };
  }
  d -= HALF_TURN;
  if (d <= 134) return { x: 262 - d, y: 224 };
  d -= 134;
  if (d <= HALF_TURN) {
    const angle = -Math.PI / 2 - d / RADIUS;
    return { x: 128 + RADIUS * Math.cos(angle), y: 276 + RADIUS * Math.sin(angle) };
  }
  d -= HALF_TURN;
  return { x: 128 + d, y: 328 };
}

/** Grossissement du dessin selon la largeur de la fenêtre. */
function scaleFor(width: number): number {
  if (width >= 1380) return 1.3;
  if (width >= 1100) return 1.1;
  return 0.9;
}

const TOKEN = 18;

export function SignInHero() {
  const theme = useTheme();
  const t = useT();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const scale = scaleFor(width);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withDelay(
      1600,
      withRepeat(withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.quad) }), -1, false),
    );
  }, [progress, reduceMotion]);

  const token = useAnimatedStyle(() => {
    const { x, y } = pointOnTrail(progress.value * TOTAL);
    return { transform: [{ translateX: x - TOKEN / 2 }, { translateY: y - TOKEN / 2 }] };
  });

  return (
    <View style={[styles.hero, { backgroundColor: theme.primaryBackground }]}>
      <View style={[styles.glow, styles.glowTop, { backgroundColor: theme.primary }]} />
      <View style={[styles.glow, styles.glowBottom, { backgroundColor: theme.accent }]} />
      <View
        style={[styles.drawing, { transform: [{ scale }], marginVertical: ((scale - 1) * ILLUSTRATION_HEIGHT) / 2 }]}>
        <LaunchIllustration decor={false} />
        <Animated.View
          pointerEvents="none"
          style={[styles.token, { backgroundColor: theme.surface, borderColor: theme.primary }, token]}
        />
      </View>
      <View style={styles.text}>
        <ThemedText style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          {t.webSignIn.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.subtitle}>
          {t.webSignIn.text}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.five,
    padding: Spacing.five,
    overflow: 'hidden',
  },
  drawing: { width: ILLUSTRATION_WIDTH, height: ILLUSTRATION_HEIGHT },
  glow: { position: 'absolute', borderRadius: 9999 },
  glowTop: { width: 520, height: 520, top: -180, right: -160, opacity: 0.07 },
  glowBottom: { width: 380, height: 380, bottom: -140, left: -120, opacity: 0.1 },
  token: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: TOKEN,
    height: TOKEN,
    borderRadius: TOKEN / 2,
    borderWidth: 4,
    boxShadow: '0 4px 10px rgba(0, 95, 150, 0.35)',
  },
  text: { maxWidth: 520, gap: Spacing.two },
  title: { fontSize: 40, lineHeight: 46, fontWeight: 800, letterSpacing: -1 },
  subtitle: { fontSize: 17, lineHeight: 25 },
});
