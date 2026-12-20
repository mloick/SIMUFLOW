import * as DocumentPicker from 'expo-document-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnonymizeOption } from '@/components/anonymize-option';
import { Badge } from '@/components/badge';
import { diagnosticBadge } from '@/components/process-card';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { ColumnPicker } from '@/components/column-picker';
import { SituationList } from '@/components/situation-list';
import { TextSource } from '@/components/text-source';
import { WorkbookPreview } from '@/components/workbook-preview';
import { fontFaceFor, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { readFormBundle, sameWorkbookWorkflow } from '@/data/form-chain';
import { kindOfDroppedFile, useDroppedFiles } from '@/data/dropped-files';
import { showForm } from '@/data/form-store';
import { addImportedProcess, setProcessProject } from '@/data/process-store';
import { createProject, useProjects } from '@/data/project-store';
import { addReadingRules, applyReadingRules, getLearnedHeaders } from '@/data/rules-store';
import { anonymizeProcess, parseHiddenWords, summarize } from '@/domain';
import {
  ImportError,
  importProcessFile,
  learnColumnRules,
  parseProcessText,
  parseVisio,
  type ImportResult,
} from '@/import';
import {
  describeWorkbook,
  fulfillmentWorkflows,
  readFormTemplate,
  readTableFile,
  sheetGrid,
  sheetToProcessWithColumns,
  situationFamilies,
  situationsToProcesses,
  TABLE_FILE_TYPES,
  workbookToProcesses,
  workbookToSituations,
  type ColumnChoice,
  type FormTemplate,
  type Situation,
  type Workbook,
  type WorkbookReport,
} from '@/import/tableau';
import { useTheme } from '@/hooks/use-theme';
import { readPickedBytes, readPickedFile } from '@/utils/read-file';
import { getT, useT } from '@/i18n';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
/** Un classeur peut contenir des images, qui ne sont pas lues : on accepte plus gros. */
const MAX_TABLE_SIZE = 20 * 1024 * 1024;

type FileKind = 'drawio' | 'bpmn' | 'visio' | 'json' | 'tableau' | 'formulaire' | 'texte';

/** Préfixe unique des identifiants d'un import. */
const newImportId = () => `import-${Date.now()}`;
/** `applied` : les règles de lecture apprises qui ont corrigé la lecture. */
type Picked = {
  fileName: string;
  result: ImportResult;
  applied: string[];
  /** Index du premier process tiré d'une situation (workflow avec SLA et OLA), s'il y en a. */
  situationsFrom?: number;
};
/** Tableau Excel ou CSV lu : ce que l'app y a reconnu. */
type PickedTable = {
  fileName: string;
  workbook: Workbook;
  report: WorkbookReport;
  warnings: string[];
  /** Le formulaire décrit, quand le classeur est un template de formulaire. */
  form: FormTemplate | null;
  /** Les situations des onglets « SLA / OLA » : chacune devient un process, après ceux des onglets « process ». */
  situations: Situation[];
  /** Lignes de situation pas encore décrites (ni SLA ni étape). */
  skipped: number;
  /** Le workflow du template (situations, sinon Fulfillment flow), à importer seul, sans le formulaire. */
  workflowOnly: ImportResult | null;
};

/**
 * Modale « Nouveau process » (maquette, écran 5) : choisir un fichier draw.io
 * ou JSON, voir ce qui a été lu, puis l'ajouter à la liste. Un tableau Excel
 * ou CSV est décrit onglet par onglet ; ses onglets « process » s'importent
 * comme les pages d'un draw.io.
 */
export default function ImportScreen() {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  // « Partir de zéro » (menu Nouveau de la version web) ouvre directement la source Texte.
  const { source } = useLocalSearchParams<{ source?: string }>();
  const [kind, setKind] = useState<FileKind | null>(source === 'texte' ? 'texte' : null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [table, setTable] = useState<PickedTable | null>(null);
  /** Onglet dont on choisit les colonnes à la main (index), s'il y en a un. */
  const [choosing, setChoosing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [name, setName] = useState('');
  const [nameMissing, setNameMissing] = useState(false);

  const [anonymous, setAnonymous] = useState(false);
  const [hiddenWords, setHiddenWords] = useState('');
  /** Texte collé ou lu dans un .txt (source « Texte »). */
  const [text, setText] = useState('');

  /** Les process décochés (pas importés), pour le fichier lu en ce moment. */
  const [unchecked, setUnchecked] = useState<{ of: Picked | null; indexes: number[] }>({ of: null, indexes: [] });
  const skippedPages = unchecked.of === picked ? unchecked.indexes : [];
  const toggleImported = (index: number) =>
    setUnchecked({
      of: picked,
      indexes: skippedPages.includes(index) ? skippedPages.filter((item) => item !== index) : [...skippedPages, index],
    });

  /** Plusieurs workflows importés ensemble : les garder seuls, les ranger dans un nouveau projet, ou dans un projet existant (son id). */
  const projects = useProjects();
  const [projectChoice, setProjectChoice] = useState<{ of: Picked | null; mode: 'none' | 'new' | string; name: string }>(
    { of: null, mode: 'none', name: '' },
  );
  const projectMode = projectChoice.of === picked ? projectChoice.mode : 'none';
  const projectName = projectChoice.of === picked ? projectChoice.name : defaultProjectName(picked, table);

  const chosen = picked?.result.processes[page];
  const anonymizer = useMemo(
    () => (chosen && anonymous ? anonymizeProcess(chosen, { hidden: parseHiddenWords(hiddenWords) }) : null),
    [chosen, anonymous, hiddenWords],
  );
  /** Le process tel qu'il sera importé : anonymisé si la case est cochée. */
  const shown = anonymizer?.process ?? chosen;
  const summary = useMemo(() => (shown ? summarize(shown) : null), [shown]);

  /**
   * Formulaire et workflow : un ou deux fichiers. Le formulaire s'ouvre pour
   * être rempli ; sa réponse au choix de la situation mène ensuite au process.
   */
  const openFormBundle = async (assets: DocumentPicker.DocumentPickerAsset[]) => {
    setPicked(null);
    setTable(null);
    setChoosing(null);
    try {
      const bundle = await readFormBundle(assets);
      setError(null);
      showForm(bundle.form, { source: bundle.source, workflow: bundle.workflow });
      router.push('/formulaire');
    } catch (cause) {
      setError(cause instanceof ImportError ? cause.message : getT().importer.filesUnreadable);
    }
  };

  const pick = async (nextKind: FileKind) => {
    setKind(nextKind);
    const selection = await DocumentPicker.getDocumentAsync({
      type:
        nextKind === 'json' ? ['application/json', 'text/plain'] : nextKind === 'tableau' ? TABLE_FILE_TYPES : '*/*',
      copyToCacheDirectory: true,
      multiple: nextKind === 'formulaire' || nextKind === 'tableau',
    });
    if (selection.canceled) return;
    await openAssets(nextKind, selection.assets);
  };

  /** Lit les fichiers choisis (ou déposés sur la fenêtre, dans le navigateur) pour la source donnée. */
  const openAssets = async (nextKind: FileKind, assets: DocumentPicker.DocumentPickerAsset[]) => {
    // Deux fichiers choisis ensemble : un formulaire et son workflow.
    if (nextKind === 'formulaire' || assets.length > 1) {
      await openFormBundle(assets);
      return;
    }
    const asset = assets[0];
    if (nextKind === 'tableau') {
      await pickTable(asset);
      return;
    }
    setTable(null);
    try {
      if (asset.size && asset.size > MAX_FILE_SIZE) throw new ImportError(getT().importer.tooBig(5));
      // Un .vsdx est une archive zip : il se lit en octets, pas en texte.
      const read =
        nextKind === 'visio' || /\.vsdx$/i.test(asset.name)
          ? parseVisio(await readPickedBytes(asset), asset.name, newImportId())
          : importProcessFile(asset.name, await readPickedFile(asset), newImportId());
      const { result, applied } = applyReadingRules(read);
      setPicked({ fileName: asset.name, result, applied });
      setPage(0);
      setName(result.processes[0].name);
      setNameMissing(false);
      setError(null);
    } catch (cause) {
      setPicked(null);
      setError(cause instanceof ImportError ? cause.message : getT().importer.fileUnreadable);
    }
  };

  /** Source « Texte » : lit le process écrit, une ligne par étape. */
  const chooseText = () => {
    setKind('texte');
    setPicked(null);
    setTable(null);
    setChoosing(null);
    setError(null);
  };

  const readText = (content: string, fileName?: string) => {
    setTable(null);
    try {
      const fallback = fileName
        ? fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
        : getT().importer.writtenProcess;
      const { result, applied } = applyReadingRules(parseProcessText(content, fallback, newImportId()));
      setPicked({ fileName: fileName ?? 'Texte', result, applied });
      setPage(0);
      setName(result.processes[0].name);
      setNameMissing(false);
      setError(null);
    } catch (cause) {
      setPicked(null);
      setError(cause instanceof ImportError ? cause.message : getT().importer.textUnreadable);
    }
  };

  // Version web : un fichier déposé sur la fenêtre s'ouvre ici, avec la source qui le lit.
  useDroppedFiles(async (assets) => {
    const dropped = assets.length > 1 ? 'formulaire' : kindOfDroppedFile(assets[0].name);
    if (!dropped) {
      setPicked(null);
      setTable(null);
      setError(getT().importer.fileUnreadable);
      return;
    }
    setKind(dropped);
    if (dropped !== 'texte') return openAssets(dropped, assets);
    setChoosing(null);
    try {
      readText(await readPickedFile(assets[0]), assets[0].name);
    } catch {
      setError(getT().importer.textUnreadable);
    }
  });

  const pickTable = async (asset: DocumentPicker.DocumentPickerAsset) => {
    setPicked(null);
    setChoosing(null);
    try {
      if (asset.size && asset.size > MAX_TABLE_SIZE) throw new ImportError(getT().importer.tooBig(20));
      const workbook = readTableFile(asset.name, await readPickedBytes(asset));
      const learned = getLearnedHeaders();
      const report = describeWorkbook(workbook, learned);
      const { situations, skipped } = workbookToSituations(workbook);
      const form =
        report.kind === 'formulaire' || report.kind === 'formulaire-workflow' ? readFormTemplate(workbook) : null;
      const importId = newImportId();
      const workflowOnly = form ? templateWorkflow(form, situations, importId) : null;
      const picked: PickedTable = {
        fileName: asset.name,
        workbook,
        report,
        warnings: workbook.warnings,
        form,
        situations,
        skipped,
        workflowOnly,
      };
      setTable(picked);
      // Un template sans question : il ne reste que son workflow, à importer comme un process.
      if (form && form.questions.length === 0 && workflowOnly) {
        chooseWorkflowOnly(picked);
        setError(null);
        return;
      }
      // Les onglets « process » deviennent des process à importer, comme les pages d'un draw.io,
      // puis chaque situation d'un workflow avec SLA et OLA.
      const read = workbookToProcesses(workbook, importId, learned);
      // Un formulaire se remplit d'abord : ses situations mènent à leur process après l'envoi.
      if (form) read.processes = [];
      const situationsFrom = read.processes.length;
      if (!form) read.processes.push(...situationsToProcesses(situations, `${importId}-situation`).processes);
      if (read.processes.length > 0) {
        const { result, applied } = applyReadingRules(read);
        setPicked({ fileName: asset.name, result, applied, ...(situations.length > 0 ? { situationsFrom } : {}) });
        setPage(0);
        setName(result.processes[0].name);
        setNameMissing(false);
      }
      setError(null);
    } catch (cause) {
      setTable(null);
      setError(cause instanceof ImportError ? cause.message : getT().importer.fileUnreadable);
    }
  };

  /** Le workflow du template seul, sans son formulaire : il s'importe comme un process. */
  const chooseWorkflowOnly = (from: PickedTable | null = table) => {
    if (!from?.workflowOnly) return;
    const { result, applied } = applyReadingRules(from.workflowOnly);
    setPicked({
      fileName: from.fileName,
      result,
      applied,
      ...(from.situations.length > 0 ? { situationsFrom: 0 } : {}),
    });
    setPage(0);
    setName(result.processes[0].name);
    setNameMissing(false);
  };

  /** Colonnes choisies à la main : l'onglet devient un process, et l'app retient les titres. */
  const readWithColumns = (headerIndex: number, choice: ColumnChoice) => {
    if (!table || choosing === null) return;
    const sheet = table.workbook.sheets[choosing];
    const read = sheetToProcessWithColumns(sheet, headerIndex, choice, newImportId());
    if (!read) return;
    addReadingRules(learnColumnRules(sheetGrid(sheet)[headerIndex] ?? [], choice));
    // L'onglet est désormais lu comme un tableau de process.
    const { report } = table;
    setTable({
      ...table,
      report: {
        kind: report.kind === 'inconnu' ? 'process' : report.kind,
        sheets: report.sheets.map((described, index) =>
          index === choosing
            ? { ...described, kind: 'process', rowCount: read.processes[0].steps.length, headerRow: headerIndex + 1 }
            : described,
        ),
      },
    });
    const { result, applied } = applyReadingRules(read);
    setPicked({ fileName: table.fileName, result, applied });
    setPage(0);
    setName(result.processes[0].name);
    setNameMissing(false);
    setChoosing(null);
  };

  const choosePage = (index: number) => {
    setPage(index);
    setName(picked?.result.processes[index].name ?? '');
    setNameMissing(false);
  };

  /** Importe le process ; avec `correct`, ouvre ensuite l'éditeur par-dessus sa fiche. */
  const submit = (correct = false) => {
    if (!chosen) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameMissing(true);
      return;
    }
    // Plusieurs pages, onglets ou rubriques : chaque process coché est importé ; le nom saisi vaut pour celui de l'aperçu.
    const all = picked?.result.processes ?? [chosen];
    const kept = all.length > 1 ? all.filter((_, index) => !skippedPages.includes(index)) : [chosen];
    if (kept.length === 0) return;
    for (const process of [...kept].reverse()) {
      if (process === chosen) {
        addImportedProcess({ ...(anonymizer?.process ?? chosen), name: anonymizer ? anonymizer.text(trimmed) : trimmed });
      } else if (anonymous) {
        const other = anonymizeProcess(process, { hidden: parseHiddenWords(hiddenWords) });
        addImportedProcess({ ...other.process, name: other.text(process.name) });
      } else addImportedProcess(process);
    }
    const opened = kept.includes(chosen) ? chosen : kept[0];
    const project =
      kept.length > 1 && projectMode === 'new' && projectName.trim()
        ? createProject(projectName)
        : kept.length > 1 && projectMode !== 'none' && projectMode !== 'new'
          ? projects.find((item) => item.id === projectMode)
          : undefined;
    if (project) {
      for (const process of kept) setProcessProject(process.id, project.id);
      router.replace({ pathname: '/projet/[id]', params: { id: project.id } });
      return;
    }
    router.replace({ pathname: '/process/[id]', params: { id: opened.id } });
    if (correct) router.push({ pathname: '/process/modifier/[id]', params: { id: opened.id } });
  };

  /** Formulaire et workflow (situations ou Fulfillment flow) dans le même classeur : ils sont liés d'office. */
  const openTableForm = () => {
    if (!table?.form) return;
    showForm(table.form, {
      source: table.fileName,
      workflow: sameWorkbookWorkflow(table.form, table.fileName, table.situations),
    });
    router.push('/formulaire');
  };
  /** Le même classeur, mais sans lier son workflow : le formulaire seul. */
  const openFormOnly = () => {
    if (!table?.form) return;
    showForm(table.form, { source: table.fileName, workflow: null });
    router.push('/formulaire');
  };

  const pageCount = picked?.result.processes.length ?? 0;
  /** Les situations viennent après les process des onglets « process ». */
  const sheetPageCount = picked?.situationsFrom ?? pageCount;
  const situationCount = pageCount - sheetPageCount;
  const importCount = pageCount > 1 ? pageCount - skippedPages.length : chosen ? 1 : 0;
  /** Une situation lue mène à la rubrique (process) qui la contient. */
  const pageOfSituation = (index: number) => {
    const situation = table?.situations[index];
    const families = situationFamilies(table?.situations ?? []);
    const family = families.findIndex((item) => item.situations.includes(situation!));
    return sheetPageCount + Math.max(family, 0);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: t.importer.title,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
          headerLeft: () => (
            <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12}>
              <ThemedText style={{ color: theme.link }}>{t.common.cancel}</ThemedText>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.sources}>
          <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
            {t.importer.sourcesLabel}
          </ThemedText>
          <View style={styles.grid}>
            {SOURCES.map((source) => (
              <SourceTile
                key={source.id}
                icon={source.icon}
                title={t.importer.sources[source.id][0]}
                description={t.importer.sources[source.id][1]}
                selected={kind === source.id}
                onPress={() =>
                  source.id === 'scan'
                    ? router.replace('/scanner')
                    : source.id === 'texte'
                      ? chooseText()
                      : pick(source.id as Exclude<FileKind, 'texte'>)
                }
              />
            ))}
          </View>
          {kind !== 'texte' && (
            <View style={[styles.explain, { backgroundColor: kind ? theme.primaryBackground : theme.surfaceMuted }]}>
              <SymbolView
                name={{ ios: 'info.circle', android: 'info' }}
                size={18}
                tintColor={kind ? theme.link : theme.textSecondary}
              />
              <View style={styles.flex}>
                {kind && (
                  <ThemedText type="smallBold" style={{ color: theme.link }}>
                    {t.importer.sources[kind][0]}
                  </ThemedText>
                )}
                <ThemedText type="small" themeColor={kind ? 'text' : 'textSecondary'}>
                  {kind ? t.importer.explain[kind] : t.importer.pickHint}
                </ThemedText>
              </View>
            </View>
          )}
          {kind === 'texte' && <TextSource value={text} onChange={setText} onRead={readText} />}
        </View>

        <View style={styles.field}>
          <ThemedText type="smallBold" nativeID="nom-label">
            {t.importer.name}
          </ThemedText>
          <TextInput
            value={name}
            onChangeText={(text) => {
              setName(text);
              if (text.trim()) setNameMissing(false);
            }}
            placeholder={picked ? undefined : t.importer.namePlaceholder}
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel={t.importer.name}
            accessibilityHint={nameMissing ? t.importer.nameRequired : undefined}
            aria-invalid={nameMissing}
            returnKeyType="done"
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: nameMissing ? theme.danger : theme.fieldBorder,
                borderWidth: nameMissing ? 2 : 1,
              },
            ]}
          />
          {nameMissing && (
            <ThemedText type="small" style={{ color: theme.danger }} accessibilityRole="alert">
              {t.importer.nameRequired}
            </ThemedText>
          )}
        </View>

        {error && (
          <View style={[styles.notice, { backgroundColor: theme.dangerBackground }]} accessibilityRole="alert">
            <SymbolView name={{ ios: 'exclamationmark.circle', android: 'error' }} size={20} tintColor={theme.danger} />
            <ThemedText type="small" style={[styles.noticeText, { color: theme.danger }]}>
              {error}
            </ThemedText>
          </View>
        )}

        {table && (
          <WorkbookPreview
            report={table.report}
            warnings={table.warnings}
            importable={pageCount}
            onChooseColumns={setChoosing}
            form={table.form}
            linkedSituations={table.situations.length}
            linkedTasks={table.situations.length === 0 ? (table.form?.tasks.length ?? 0) : 0}
            onShowForm={openTableForm}
          />
        )}

        {table && choosing !== null && table.workbook.sheets[choosing] && (
          <ColumnPicker
            key={choosing}
            sheet={table.workbook.sheets[choosing]}
            onDone={readWithColumns}
            onCancel={() => setChoosing(null)}
          />
        )}

        {picked && pageCount > 1 && (
          <View style={styles.sources}>
            <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
              {t.importer.toImportMany}
            </ThemedText>
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {picked.result.processes.map((process, index) => {
                const on = !skippedPages.includes(index);
                return (
                  <View
                    key={process.id}
                    style={[
                      styles.pageRow,
                      index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
                      index === page && { backgroundColor: theme.primaryBackground },
                    ]}>
                    <Pressable
                      onPress={() => toggleImported(index)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t.importer.toggleLabel(process.name, on)}
                      hitSlop={8}>
                      <SymbolView
                        name={
                          on
                            ? { ios: 'checkmark.square.fill', android: 'check_box' }
                            : { ios: 'square', android: 'check_box_outline_blank' }
                        }
                        size={22}
                        tintColor={on ? theme.primary : theme.textSecondary}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => choosePage(index)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: index === page }}
                      style={styles.pageName}>
                      <ThemedText style={styles.flex}>{process.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {t.format.count(process.steps.length, t.words.step)}
                      </ThemedText>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {picked && importCount > 1 && (
          <View style={styles.sources}>
            <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
              {t.importer.toProject}
            </ThemedText>
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
              accessibilityRole="radiogroup">
              {[
                { id: 'none', label: t.importer.noProject },
                { id: 'new', label: t.importer.newProject(importCount) },
                ...projects.map((project) => ({ id: project.id, label: t.importer.inProject(project.name) })),
              ].map((option, index) => (
                <Pressable
                  key={option.id}
                  onPress={() => setProjectChoice({ of: picked, mode: option.id, name: projectName })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: projectMode === option.id }}
                  style={[
                    styles.pageRow,
                    index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
                  ]}>
                  <SymbolView
                    name={
                      projectMode === option.id
                        ? { ios: 'largecircle.fill.circle', android: 'radio_button_checked' }
                        : { ios: 'circle', android: 'radio_button_unchecked' }
                    }
                    size={22}
                    tintColor={projectMode === option.id ? theme.primary : theme.textSecondary}
                  />
                  <ThemedText style={styles.flex}>{option.label}</ThemedText>
                </Pressable>
              ))}
            </View>
            {projectMode === 'new' && (
              <TextInput
                value={projectName}
                onChangeText={(text) => setProjectChoice({ of: picked, mode: 'new', name: text })}
                accessibilityLabel={t.importer.projectName}
                placeholder={t.importer.projectName}
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.input,
                  { color: theme.text, backgroundColor: theme.surface, borderColor: theme.fieldBorder, borderWidth: 1 },
                ]}
              />
            )}
          </View>
        )}

        {picked && table && situationCount > 0 && (
          <SituationList
            situations={table.situations}
            selected={-1}
            onSelect={(index) => choosePage(pageOfSituation(index))}
            skipped={table.skipped}
          />
        )}

        {summary && (
          <View style={styles.sources}>
            <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
              {t.importer.preview}
            </ThemedText>
            <View style={[styles.card, styles.preview, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ThemedText>
                {[
                  t.format.count(summary.stepCount, t.words.step),
                  t.format.count(summary.decisionCount, t.words.decision),
                  t.format.count(summary.actors.length, t.words.actor),
                ].join(' · ')}
              </ThemedText>
              {summary.actors.length > 0 && (
                <ThemedText type="small" themeColor="textSecondary">
                  {summary.actors.join(', ')}
                </ThemedText>
              )}
              <View style={styles.badges}>
                <Badge {...diagnosticBadge(t, summary)} />
              </View>
            </View>
            <AnonymizeOption
              checked={anonymous}
              onToggle={() => setAnonymous((value) => !value)}
              hidden={hiddenWords}
              onChangeHidden={setHiddenWords}
              result={
                anonymizer
                  ? t.importer.anonymized(
                      t.format.count(anonymizer.actorCount, t.importer.renamedActor),
                      anonymizer.text(name.trim()),
                    )
                  : undefined
              }
            />
            {picked && picked.applied.length > 0 && (
              <View
                style={[styles.notice, { backgroundColor: theme.primaryBackground }]}
                accessible
                accessibilityLabel={t.importer.correctedLabel(picked.applied.join(', '))}>
                <SymbolView
                  name={{ ios: 'wand.and.stars', android: 'auto_fix_high' }}
                  size={20}
                  tintColor={theme.link}
                />
                <View style={styles.noticeText}>
                  <ThemedText type="smallBold" style={{ color: theme.link }}>
                    {t.importer.corrected}
                  </ThemedText>
                  {picked.applied.map((line) => (
                    <ThemedText key={line} type="small">
                      {line}
                    </ThemedText>
                  ))}
                </View>
              </View>
            )}
            {picked && picked.result.warnings.length > 0 && (
              <View style={[styles.notice, { backgroundColor: theme.warningBackground }]}>
                <SymbolView
                  name={{ ios: 'exclamationmark.triangle', android: 'warning' }}
                  size={20}
                  tintColor={theme.warning}
                />
                <View style={styles.noticeText}>
                  <ThemedText type="smallBold" style={{ color: theme.warning }}>
                    {t.importer.remarks}
                  </ThemedText>
                  {picked.result.warnings.map((warning) => (
                    <ThemedText key={warning} type="small" style={{ color: theme.warning }}>
                      {anonymizer ? anonymizer.text(warning) : warning}
                    </ThemedText>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three, borderTopColor: theme.border }]}>
        {picked && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {kind === 'texte' && picked.fileName === 'Texte'
              ? t.importer.pastedText
              : t.importer.chosenFile(picked.fileName)}
            {pageCount > 1
              ? ` · ${t.format.count(pageCount, situationCount > 0 ? t.importer.process : table ? t.importer.sheet : t.importer.page)}`
              : ''}
          </ThemedText>
        )}
        {table && !picked && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {t.importer.chosenFile(table.fileName)}
          </ThemedText>
        )}
        {table?.form && !chosen ? (
          <PrimaryButton label={t.importer.fillForm} onPress={openTableForm} />
        ) : (
          <PrimaryButton
            label={importCount > 1 ? t.importer.importMany(importCount) : t.importer.import}
            onPress={() => submit()}
            disabled={!chosen || importCount === 0}
            accessibilityLabel={chosen ? t.importer.importLabel : t.importer.importDisabled}
          />
        )}
        {chosen && (
          <Pressable
            onPress={() => submit(true)}
            accessibilityRole="button"
            accessibilityHint={t.importer.importAndFixHint}
            style={styles.secondary}>
            <ThemedText type="link" style={{ color: theme.link }}>
              {t.importer.importAndFix}
            </ThemedText>
          </Pressable>
        )}
        {table?.form && table.workflowOnly && !chosen && (
          <Pressable
            onPress={openFormOnly}
            accessibilityRole="button"
            accessibilityHint={t.importer.formOnlyHint}
            style={styles.secondary}>
            <ThemedText type="link" style={{ color: theme.link }}>
              {t.importer.formOnly}
            </ThemedText>
          </Pressable>
        )}
        {table?.form && table.workflowOnly && table.form.questions.length > 0 && (
          <Pressable
            onPress={() => (chosen ? setPicked(null) : chooseWorkflowOnly())}
            accessibilityRole="button"
            accessibilityHint={chosen ? undefined : t.importer.workflowOnlyHint}
            style={styles.secondary}>
            <ThemedText type="link" style={{ color: theme.link }}>
              {chosen ? t.importer.backToForm : t.importer.workflowOnly}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Le workflow d'un template, seul : ses situations, sinon son Fulfillment flow. `null` s'il n'en a pas. */
/** Le nom proposé pour le projet : celui du formulaire du classeur, sinon le nom du fichier sans extension. */
function defaultProjectName(picked: Picked | null, table: PickedTable | null): string {
  const formName = table?.form?.name?.trim();
  if (formName) return formName;
  return (picked?.fileName ?? '').replace(/\.[^.]+$/, '');
}

function templateWorkflow(form: FormTemplate, situations: Situation[], importId: string): ImportResult | null {
  if (situations.length > 0) return situationsToProcesses(situations, `${importId}-situation`);
  const flows = fulfillmentWorkflows(form, `${importId}-flow`);
  return flows.length > 0 ? { processes: flows, warnings: [] } : null;
}

/** Les 8 sources, dans l'ordre des tuiles. */
const SOURCES: { id: FileKind | 'scan'; icon: SymbolViewProps['name'] }[] = [
  { id: 'drawio', icon: { ios: 'doc', android: 'description' } },
  { id: 'bpmn', icon: { ios: 'point.3.connected.trianglepath.dotted', android: 'account_tree' } },
  { id: 'visio', icon: { ios: 'square.on.circle', android: 'schema' } },
  { id: 'tableau', icon: { ios: 'tablecells', android: 'table_chart' } },
  { id: 'formulaire', icon: { ios: 'list.bullet.rectangle', android: 'dynamic_form' } },
  { id: 'scan', icon: { ios: 'viewfinder', android: 'document_scanner' } },
  { id: 'texte', icon: { ios: 'text.alignleft', android: 'notes' } },
  { id: 'json', icon: { ios: 'curlybraces', android: 'data_object' } },
];

/** Tuile d'une source (refonte R12) : icône, nom et courte description ; la choisie est entourée. */
function SourceTile({
  icon,
  title,
  description,
  selected,
  onPress,
}: {
  icon: SymbolViewProps['name'];
  title: string;
  description: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      accessibilityState={{ selected }}
      style={[
        styles.tile,
        {
          backgroundColor: selected ? theme.primaryBackground : theme.surface,
          borderColor: selected ? theme.primary : 'transparent',
        },
      ]}>
      <View style={[styles.tileIcon, { backgroundColor: selected ? theme.primary : theme.primaryBackground }]}>
        <SymbolView name={icon} size={22} tintColor={selected ? theme.onPrimary : theme.link} />
      </View>
      <ThemedText type="smallBold" style={styles.tileTitle} numberOfLines={2}>
        {title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.tileText}>
        {description}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    gap: Spacing.four,
    padding: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  field: { gap: Spacing.one },
  input: {
    minHeight: 50,
    borderRadius: Radius.medium,
    fontFamily: fontFaceFor(400),
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  sources: { gap: Spacing.three - Spacing.one },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three - Spacing.half * 3 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 120,
    gap: Spacing.one,
    padding: Spacing.three - Spacing.half,
    borderRadius: Radius.large - 2,
    borderWidth: 2,
  },
  tileIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  tileTitle: { fontWeight: 800 },
  tileText: { fontSize: 12, lineHeight: 16 },
  explain: {
    flexDirection: 'row',
    gap: Spacing.three - Spacing.half * 3,
    padding: Spacing.three - Spacing.half,
    borderRadius: Radius.medium,
  },
  flex: { flex: 1 },
  card: { borderRadius: Radius.medium, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  preview: { gap: Spacing.one, padding: Spacing.three },
  badges: { flexDirection: 'row', marginTop: Spacing.one },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  pageName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 48,
  },
  notice: {
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
  },
  noticeText: { flex: 1, gap: Spacing.half },
  footer: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
