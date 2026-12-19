import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
  type SharedValue,
  useSharedValue,
} from 'react-native-reanimated';

import type { SharedProcess } from '@/backend/shared';
import { FilterChips, type FilterChip } from '@/components/filter-chips';
import { StateMessage } from '@/components/state-message';
import { SymbolView } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useProcessList } from '@/data/process-list';
import { useAllProjects, type ProjectView } from '@/data/project-view';
import { useSharedProcesses } from '@/data/shared-store';
import type { Process } from '@/domain';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Onglet Projets, version web sur grand écran (refonte web, étape 4). Ce
 * fichier n'est importé que par `src/app/(tabs)/projets.web.tsx`.
 *
 * Les projets sont des cartes en grille. Chaque carte montre ses process en
 * couches empilées (une par process, trois au plus) qui se séparent au survol
 * de la souris. « Nouveau projet » est en haut à droite, à la place du bouton
 * flottant du téléphone.
 */

const NO_PROCESSES: Process[] = [];
const NO_SHARED: SharedProcess[] = [];
/** Largeur minimale d'une carte : la grille met autant de colonnes qu'il en tient. */
const CARD_MIN_WIDTH = 300;
/** Nombre de couches dessinées au plus sur une carte. */
const MAX_LAYERS = 3;

type Filter = 'all' | 'chef' | 'collaborateur';
type WebPressState = { pressed: boolean; hovered?: boolean };

/** Nombre de couches à dessiner pour un projet de `count` process (au moins une, pour un projet vide). */
export function layerCount(count: number): number {
  return Math.max(1, Math.min(MAX_LAYERS, count));
}

export function WebProjects() {
  const theme = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const projects = useAllProjects();
  const list = useProcessList();
  const shared = useSharedProcesses();
  const [filter, setFilter] = useState<Filter>('all');

  const processes = list.status === 'ready' ? list.processes : NO_PROCESSES;
  const sharedReady = list.status === 'ready' ? shared : NO_SHARED;
  const all = [...processes, ...sharedReady.map((entry) => entry.process)];
  const countOf = (id: string) => all.filter((process) => process.projectId === id).length;

  const led = projects.filter((view) => view.role === 'chef');
  const joined = projects.filter((view) => view.role !== 'chef');
  const chips: FilterChip<Filter>[] = [
    { id: 'all', label: t.projects.filterAll, count: projects.length },
    { id: 'chef', label: t.projects.filterChef, count: led.length },
    { id: 'collaborateur', label: t.projects.filterCollaborator, count: joined.length },
  ];
  const shown = filter === 'chef' ? led : filter === 'collaborateur' ? joined : [...led, ...joined];
  const openNew = () => router.push('/projet/nouveau');

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <View style={styles.headerText}>
          <ThemedText type="small" themeColor="textSecondary">
            {t.projects.tabIntro}
          </ThemedText>
          <ThemedText type="title" accessibilityRole="header" style={styles.title}>
            {t.projects.tabTitle}
          </ThemedText>
        </View>
        {projects.length > 0 && (
          <Pressable
            onPress={openNew}
            accessibilityRole="button"
            accessibilityLabel={t.projects.new}
            style={(state) => [
              styles.newButton,
              { backgroundColor: theme.primary },
              (state as WebPressState).hovered && styles.lift,
            ]}>
            <SymbolView name={{ ios: 'plus', android: 'add' }} size={18} weight="bold" tintColor={theme.onPrimary} />
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              {t.projects.new}
            </ThemedText>
          </Pressable>
        )}
      </View>

      {projects.length === 0 ? (
        <StateMessage
          icon={{ ios: 'folder.badge.plus', android: 'create_new_folder' }}
          tone="primary"
          title={t.projects.emptyTitle}
          message={t.projects.emptyText}
          action={{ label: t.projects.new, onPress: openNew }}
        />
      ) : (
        <>
          <FilterChips chips={chips} current={filter} onChange={setFilter} />
          <View style={styles.grid}>
            {shown.map((view, index) => (
              <Animated.View
                key={view.project.id}
                style={styles.cell}
                entering={reduceMotion ? undefined : FadeInDown.delay(Math.min(index, 8) * 60).duration(300)}>
                <ProjectTile view={view} count={countOf(view.project.id)} />
              </Animated.View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

/** Une carte de projet : les couches de ses process, son nom, le nombre de process, le rôle. */
export function ProjectTile({ view, count }: { view: ProjectView; count: number }) {
  const theme = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const spread = useSharedValue(0);
  const { project, role, chefName } = view;
  const isChef = role === 'chef';
  const badge = isChef ? t.projects.chefBadge : t.projects.collaboratorBadge;
  const meta = [t.projects.count(count), !isChef && chefName ? t.projects.chefLine(chefName) : null]
    .filter(Boolean)
    .join(' · ');
  const hover = (on: boolean) => {
    spread.value = reduceMotion ? (on ? 1 : 0) : withSpring(on ? 1 : 0, { damping: 16, stiffness: 180 });
  };
  const layers = layerCount(count);
  const colors = [theme.primary, theme.primaryBackground, theme.warningBackground];

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/projet/[id]', params: { id: project.id } })}
      onHoverIn={() => hover(true)}
      onHoverOut={() => hover(false)}
      accessibilityRole="button"
      accessibilityLabel={`${project.name}, ${meta}, ${badge}`}
      accessibilityHint={t.projects.openHint}
      style={(state) => [
        styles.tile,
        { backgroundColor: theme.surface, borderColor: theme.border },
        (state as WebPressState).hovered && styles.lift,
      ]}>
      <View style={styles.stack} aria-hidden>
        {Array.from({ length: layers }, (_, depth) => (
          <Layer key={depth} depth={depth} total={layers} color={colors[depth]} spread={spread} />
        ))}
      </View>
      <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
        {project.name}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
        {meta}
      </ThemedText>
      <View style={[styles.badge, { backgroundColor: isChef ? theme.link : theme.surfaceMuted }]}>
        <ThemedText type="smallBold" style={{ color: isChef ? theme.background : theme.text }}>
          {badge}
        </ThemedText>
      </View>
    </Pressable>
  );
}

/**
 * Une couche de la pile : la première (devant) est la plus basse et la plus
 * large. Au survol, les couches du fond remontent et s'écartent.
 */
function Layer({
  depth,
  total,
  color,
  spread,
}: {
  depth: number;
  total: number;
  color: string;
  spread: SharedValue<number>;
}) {
  const fromFront = depth;
  const animated = useAnimatedStyle(() => ({
    transform: [
      { translateY: -fromFront * (14 + spread.value * 18) },
      { scale: 1 - fromFront * 0.08 },
      { perspective: 600 },
      { rotateX: `${28 - spread.value * 10}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.layer,
        { backgroundColor: color, zIndex: total - depth },
        depth === 0 && styles.frontLayer,
        animated,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.three, padding: Spacing.four, paddingBottom: Spacing.six },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.three },
  headerText: { gap: Spacing.one, flexShrink: 1 },
  title: { fontWeight: 800, letterSpacing: -0.8 },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    height: 44,
    borderRadius: Radius.pill,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cell: { flexBasis: CARD_MIN_WIDTH, flexGrow: 1, maxWidth: 520 },
  tile: {
    gap: Spacing.one,
    padding: Spacing.four,
    borderRadius: Radius.large,
    borderWidth: 1,
    boxShadow: '0 8px 24px rgba(14, 27, 44, 0.06)',
  },
  lift: { transform: [{ translateY: -3 }], boxShadow: '0 16px 32px rgba(14, 27, 44, 0.12)' },
  stack: { height: 110, justifyContent: 'flex-end', alignItems: 'center', marginBottom: Spacing.two },
  layer: { position: 'absolute', bottom: 8, width: '62%', height: 58, borderRadius: 14 },
  frontLayer: { boxShadow: '0 18px 28px -14px rgba(0, 95, 150, 0.7)' },
  name: { fontSize: 18 },
  badge: {
    alignSelf: 'flex-start',
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
});
