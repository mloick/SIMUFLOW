import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import type { SharedProcess } from '@/backend/shared';
import { SymbolView } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useProcessList } from '@/data/process-list';
import { useAllProjects } from '@/data/project-view';
import { useSharedProcesses } from '@/data/shared-store';
import type { Process } from '@/domain';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Palette de commandes de la version web (refonte web, étape 6) : Ctrl K (ou
 * ⌘ K sur Mac) ou « Rechercher » dans le menu. On tape quelques lettres, et
 * elle propose les actions, les process et les projets qui correspondent.
 * Flèches pour choisir, Entrée pour ouvrir, Échap pour fermer. Ce fichier
 * n'est importé que par le cadre web (`web-shell.web.tsx`).
 */

export type PaletteEntry = {
  key: string;
  group: 'actions' | 'processes' | 'projects';
  label: string;
  detail?: string;
  icon: string;
  href: Href;
};

const NO_PROCESSES: Process[] = [];
const NO_SHARED: SharedProcess[] = [];
/** Nombre de résultats montrés au plus par groupe. */
const MAX_PER_GROUP = 6;

/** Texte sans majuscules ni accents, pour comparer « équipe » et « Equipe ». */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Les entrées qui contiennent tous les mots tapés (dans le libellé ou le détail), six au plus par groupe. */
export function paletteResults(query: string, entries: PaletteEntry[]): PaletteEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const counts = { actions: 0, processes: 0, projects: 0 };
  return entries.filter((entry) => {
    const haystack = normalize(`${entry.label} ${entry.detail ?? ''}`);
    if (!words.every((word) => haystack.includes(word))) return false;
    counts[entry.group] += 1;
    return counts[entry.group] <= MAX_PER_GROUP;
  });
}

/** Tout ce que la palette sait ouvrir : les actions, puis les process (les miens et ceux partagés avec moi), puis les projets. */
export function usePaletteEntries(): PaletteEntry[] {
  const t = useT();
  const p = t.webPalette;
  const list = useProcessList();
  const shared = useSharedProcesses();
  const projects = useAllProjects();

  return useMemo<PaletteEntry[]>(() => {
    const processes = list.status === 'ready' ? list.processes : NO_PROCESSES;
    const sharedReady = list.status === 'ready' ? shared : NO_SHARED;
    const actions: PaletteEntry[] = [
      { key: 'a-import', group: 'actions', label: p.newProcess, icon: 'add', href: '/import' },
      { key: 'a-project', group: 'actions', label: p.newProject, icon: 'create_new_folder', href: '/projet/nouveau' },
      { key: 'a-scanner', group: 'actions', label: p.scanner, icon: 'document_scanner', href: '/scanner' },
      { key: 'a-dashboard', group: 'actions', label: p.dashboard, icon: 'dashboard', href: '/' },
      { key: 'a-projects', group: 'actions', label: p.projectsTab, icon: 'folder', href: '/projets' },
      { key: 'a-forms', group: 'actions', label: p.forms, icon: 'description', href: '/formulaires' },
      { key: 'a-alerts', group: 'actions', label: p.alerts, icon: 'notifications', href: '/alertes' },
      { key: 'a-settings', group: 'actions', label: p.settings, icon: 'tune', href: '/reglages' },
      { key: 'a-profile', group: 'actions', label: p.profile, icon: 'person', href: '/mon-profil' },
    ];
    const processEntries: PaletteEntry[] = [
      ...processes.map((process) => ({ process, by: undefined as string | undefined })),
      ...sharedReady.map((entry) => ({ process: entry.process, by: entry.ownerName })),
    ].map(({ process, by }) => ({
      key: `p-${process.id}`,
      group: 'processes',
      label: process.name,
      detail: by,
      icon: 'account_tree',
      href: { pathname: '/process/[id]', params: { id: process.id } },
    }));
    const projectEntries: PaletteEntry[] = projects.map((view) => ({
      key: `j-${view.project.id}`,
      group: 'projects',
      label: view.project.name,
      detail: view.project.description ?? undefined,
      icon: 'folder',
      href: { pathname: '/projet/[id]', params: { id: view.project.id } },
    }));
    return [...actions, ...processEntries, ...projectEntries];
  }, [list, shared, projects, p]);
}

export function CommandPalette({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible && <PaletteBody onClose={onClose} />}
    </Modal>
  );
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const t = useT();
  const p = t.webPalette;
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const entries = usePaletteEntries();

  const results = useMemo(() => paletteResults(query, entries), [query, entries]);
  const current = Math.min(selected, Math.max(results.length - 1, 0));

  const open = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };

  const titles = { actions: p.actions, processes: p.processes, projects: p.projects };

  return (
    <View style={styles.backdrop}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={p.close}
      />
      <View
        role="dialog"
        aria-modal
        aria-label={p.title}
        style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.field, { borderBottomColor: theme.border }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} size={22} tintColor={theme.textSecondary} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setSelected(0);
            }}
            placeholder={p.placeholder}
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel={p.title}
            onKeyPress={(event) => {
              const key = event.nativeEvent.key;
              if (key === 'ArrowDown') setSelected((index) => Math.min(index + 1, results.length - 1));
              else if (key === 'ArrowUp') setSelected((index) => Math.max(index - 1, 0));
              else if (key === 'Escape') onClose();
              else return;
              event.preventDefault();
            }}
            onSubmitEditing={() => open(results[current])}
            style={[styles.input, { color: theme.text }]}
          />
        </View>
        <ScrollView style={styles.results} keyboardShouldPersistTaps="handled">
          {results.length === 0 && (
            <ThemedText themeColor="textSecondary" style={styles.empty}>
              {p.empty}
            </ThemedText>
          )}
          {results.map((entry, index) => {
            const first = index === 0 || results[index - 1].group !== entry.group;
            const active = index === current;
            return (
              <View key={entry.key}>
                {first && (
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.group}>
                    {titles[entry.group]}
                  </ThemedText>
                )}
                <Pressable
                  onPress={() => open(entry)}
                  onHoverIn={() => setSelected(index)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.row, active && { backgroundColor: theme.primaryBackground }]}>
                  <SymbolView
                    name={{ ios: 'circle', android: entry.icon as 'add' }}
                    size={20}
                    tintColor={active ? theme.link : theme.textSecondary}
                  />
                  <View style={styles.rowText}>
                    <ThemedText numberOfLines={1} style={active && { color: theme.link }}>
                      {entry.label}
                    </ThemedText>
                    {entry.detail && (
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {entry.detail}
                      </ThemedText>
                    )}
                  </View>
                  {active && (
                    <SymbolView
                      name={{ ios: 'return', android: 'keyboard_return' }}
                      size={16}
                      tintColor={theme.textSecondary}
                    />
                  )}
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
        <ThemedText type="small" themeColor="textSecondary" style={[styles.hint, { borderTopColor: theme.border }]}>
          {p.hint}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    paddingTop: '12%',
    paddingHorizontal: Spacing.four,
    backgroundColor: 'rgba(14, 27, 44, 0.35)',
  },
  panel: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '70%',
    borderRadius: Radius.large,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 30px 60px rgba(14, 27, 44, 0.3)',
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderBottomWidth: 1,
  },
  input: { flex: 1, minHeight: 56, fontSize: 17, outlineStyle: 'none' } as object,
  results: { padding: Spacing.two },
  empty: { padding: Spacing.three },
  group: { paddingHorizontal: Spacing.two, paddingTop: Spacing.two, paddingBottom: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
  },
  rowText: { flex: 1, minWidth: 0 },
  hint: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderTopWidth: 1 },
});
