import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import type { SharedProcess } from '@/backend/shared';
import { ResumeCard } from '@/components/resume-card';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { splitExamples } from '@/data/examples';
import { useProcessList } from '@/data/process-list';
import { useAllProjects } from '@/data/project-view';
import { useShareAlerts } from '@/data/share-alerts-store';
import { useSharedProcesses } from '@/data/shared-store';
import { useTrackings } from '@/data/tracking-store';
import { summarize, type Process } from '@/domain';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import type { Tracking } from '@/tracking/tracking';

/**
 * Tableau de bord de la version web (refonte web, étape 2), à droite de la
 * liste des process sur grand écran (voir `src/app/(tabs)/index.web.tsx`).
 * Ce fichier n'est importé que par la version web.
 *
 * Il lit les mêmes données que la liste, sans rien changer : les chiffres
 * clés, la demande à reprendre, les alertes du partage et les projets.
 */

/** Largeur du panneau, en points. */
export const DASHBOARD_WIDTH = 360;

const NO_PROCESSES: Process[] = [];
const NO_SHARED: SharedProcess[] = [];
/** Nombre de projets montrés dans le panneau ; les autres sont dans l'onglet Projets. */
const PROJECTS_SHOWN = 3;

type MaterialIcon = NonNullable<Extract<SymbolViewProps['name'], object>['android']>;
type WebPressState = { pressed: boolean; hovered?: boolean };

export function WebDashboard() {
  const theme = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const list = useProcessList();
  const shared = useSharedProcesses();
  const trackings = useTrackings();
  const projects = useAllProjects();
  const { unread } = useShareAlerts();

  const processes = list.status === 'ready' ? list.processes : NO_PROCESSES;
  const sharedReady = list.status === 'ready' ? shared : NO_SHARED;
  const { own } = splitExamples(processes);
  const mine = [...own, ...sharedReady.map((entry) => entry.process)];
  const toFix = mine.filter((process) => {
    const summary = summarize(process);
    return summary.errorCount + summary.warningCount > 0;
  }).length;
  const running = trackings.filter((tracking) => !tracking.finishedAt);
  const allProcesses = [...processes, ...sharedReady.map((entry) => entry.process)];
  const resume = running
    .map((tracking) => ({ tracking, process: allProcesses.find((item) => item.id === tracking.processId) }))
    .find((entry): entry is { tracking: Tracking; process: Process } => !!entry.process);

  const countFor = (projectId: string) =>
    own.filter((process) => process.projectId === projectId).length +
    sharedReady.filter((entry) => entry.process.projectId === projectId).length;

  const appear = (index: number) => (reduceMotion ? undefined : FadeInDown.duration(380).delay(60 * index));

  const tiles: { value: number; label: string; tone?: 'warning' | 'success' }[] = [
    { value: mine.length, label: t.webDashboard.processes },
    { value: toFix, label: t.webDashboard.toFix, tone: toFix > 0 ? 'warning' : 'success' },
    { value: sharedReady.length, label: t.webDashboard.shared },
    { value: running.length, label: t.webDashboard.tracked },
  ];

  return (
    <ScrollView
      accessibilityRole="summary"
      accessibilityLabel={t.webDashboard.region}
      style={[styles.panel, { borderLeftColor: theme.border }]}
      contentContainerStyle={styles.content}>
      <ThemedText type="subtitle" accessibilityRole="header">
        {t.webDashboard.title}
      </ThemedText>

      <View style={styles.tiles}>
        {tiles.map((tile, index) => (
          <Animated.View
            key={tile.label}
            entering={appear(index)}
            style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ThemedText
              style={[
                styles.tileValue,
                tile.tone === 'warning' && { color: theme.warning },
                tile.tone === 'success' && { color: theme.success },
              ]}>
              {tile.value}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {tile.label}
            </ThemedText>
          </Animated.View>
        ))}
      </View>

      {unread > 0 && (
        <Animated.View entering={appear(4)}>
          <PanelLink
            icon="notifications"
            label={t.webDashboard.alerts(unread)}
            hint={t.webDashboard.alertsHint}
            tone="warning"
            onPress={() => router.push('/alertes')}
          />
        </Animated.View>
      )}

      {resume && (
        <Animated.View entering={appear(5)}>
          <ResumeCard tracking={resume.tracking} process={resume.process} />
        </Animated.View>
      )}

      <Animated.View entering={appear(6)} style={styles.section}>
        <View style={styles.sectionHead}>
          <ThemedText type="smallBold" accessibilityRole="header">
            {t.webDashboard.projects}
          </ThemedText>
          {projects.length > 0 && (
            <Pressable accessibilityRole="link" onPress={() => router.navigate('/projets')} hitSlop={8}>
              <ThemedText type="smallBold" themeColor="link">
                {t.webDashboard.allProjects}
              </ThemedText>
            </Pressable>
          )}
        </View>
        {projects.length === 0 ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.webDashboard.noProject}
            </ThemedText>
            <PanelLink
              icon="create_new_folder"
              label={t.webDashboard.newProject}
              onPress={() => router.push('/projet/nouveau')}
            />
          </>
        ) : (
          projects
            .slice(0, PROJECTS_SHOWN)
            .map(({ project, role }) => (
              <PanelLink
                key={project.id}
                icon="folder"
                label={project.name}
                detail={`${t.webDashboard.projectCount(countFor(project.id))} · ${
                  role === 'chef' ? t.webDashboard.chef : t.webDashboard.collaborator
                }`}
                onPress={() => router.push({ pathname: '/projet/[id]', params: { id: project.id } })}
              />
            ))
        )}
      </Animated.View>
    </ScrollView>
  );
}

/** Une ligne cliquable du panneau : icône, libellé, détail, flèche. Se soulève au survol. */
function PanelLink({
  icon,
  label,
  detail,
  hint,
  tone,
  onPress,
}: {
  icon: MaterialIcon;
  label: string;
  detail?: string;
  hint?: string;
  tone?: 'warning';
  onPress: () => void;
}) {
  const theme = useTheme();
  const tint = tone === 'warning' ? theme.warning : theme.link;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityHint={hint}
      style={(state) => [
        styles.link,
        {
          backgroundColor: tone === 'warning' ? theme.warningBackground : theme.surface,
          borderColor: theme.border,
          shadowColor: theme.text,
        },
        (state as WebPressState).hovered && styles.hovered,
        state.pressed && styles.pressed,
      ]}>
      <View
        style={[styles.linkIcon, { backgroundColor: tone === 'warning' ? theme.surface : theme.primaryBackground }]}>
        <SymbolView name={{ ios: 'circle', android: icon }} size={20} tintColor={tint} />
      </View>
      <View style={styles.linkText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {label}
        </ThemedText>
        {detail && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {detail}
          </ThemedText>
        )}
      </View>
      <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} size={18} tintColor={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { width: DASHBOARD_WIDTH, flexGrow: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  content: { padding: Spacing.four, gap: Spacing.three },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  tile: {
    flexBasis: '45%',
    flexGrow: 1,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  tileValue: { fontSize: 30, lineHeight: 36, fontWeight: 800, letterSpacing: -0.5 },
  section: { gap: Spacing.two + 2 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    padding: Spacing.three - 4,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  hovered: { transform: [{ translateY: -2 }], shadowOpacity: 0.1 },
  pressed: { opacity: 0.85 },
  linkIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  linkText: { flex: 1, gap: 1 },
});
