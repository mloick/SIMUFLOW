/**
 * Mise en page du schéma d'un process, pour le dessiner pendant la simulation.
 *
 * - Un process importé de draw.io garde la position de ses formes ; une étape
 *   ajoutée dans l'éditeur se place sous l'étape qui y mène (voir `placeMissing`).
 * - Sinon (JSON, tableau scanné), la mise en page est calculée : une colonne
 *   par acteur (comme les couloirs d'un schéma) et une ligne par niveau, le
 *   niveau d'une étape étant la longueur du plus long chemin qui y mène.
 */

import { buildGraph, type Process, type Step, type StepKind } from '@/domain';

export type Point = { x: number; y: number };

export type DiagramNode = {
  id: string;
  kind: StepKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DiagramEdge = {
  id: string;
  from: string;
  to: string;
  label?: string;
  points: Point[];
};

export type DiagramLane = { label: string; x: number; width: number };

export type DiagramLayout = {
  nodes: Map<string, DiagramNode>;
  edges: DiagramEdge[];
  /** Couloirs (mise en page calculée seulement). */
  lanes: DiagramLane[];
  width: number;
  height: number;
  /** « drawio » si les positions viennent du fichier, « auto » sinon. */
  source: 'drawio' | 'auto';
};

export const NODE_WIDTH = 150;
export const NODE_HEIGHT = 56;
const COLUMN_GAP = 24;
const ROW_HEIGHT = 104;

/** Écarts de la mise en page automatique : entre deux colonnes d'étapes, et d'une ligne à la suivante. */
export type LayoutSpacing = { column: number; row: number };
/** Les écarts du téléphone (et d'office). */
export const COMPACT_SPACING: LayoutSpacing = { column: COLUMN_GAP, row: ROW_HEIGHT };
/** Plus aéré, pour un grand écran (version web) : la mise en page du téléphone ne change pas. */
export const AIRY_SPACING: LayoutSpacing = { column: 64, row: 136 };
const LANE_HEADER = 36;
const MARGIN = 24;
/** Écart des flèches qui remontent (boucles), sur le côté droit des étapes. */
const RETURN_OFFSET = 18;

export function layoutProcess(process: Process, spacing: LayoutSpacing = COMPACT_SPACING): DiagramLayout {
  const fromFile = process.steps.some((step) => step.layout);
  const placed = fromFile ? placeFromFile(placeMissing(process)) : placeAutomatically(process, spacing);
  return {
    ...placed,
    edges: routeEdges(process, placed.nodes, !fromFile, spacing),
    source: fromFile ? 'drawio' : 'auto',
  };
}

type Placement = Omit<DiagramLayout, 'edges' | 'source'>;

const NEW_STEP_GAP = 40;

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + NEW_STEP_GAP / 2 &&
  b.x < a.x + a.width + NEW_STEP_GAP / 2 &&
  a.y < b.y + b.height + NEW_STEP_GAP / 2 &&
  b.y < a.y + a.height + NEW_STEP_GAP / 2;

/**
 * Donne une position aux étapes qui n'en ont pas (ajoutées dans l'éditeur) :
 * sous l'étape qui y mène, sinon au-dessus de celle qui suit, sinon sous tout
 * le schéma ; décalée vers la droite tant qu'elle chevauche une autre forme.
 */
export function placeMissing(process: Process): Process {
  if (process.steps.every((step) => step.layout)) return process;
  const boxes = new Map<string, Box>();
  for (const step of process.steps) if (step.layout) boxes.set(step.id, step.layout);
  const bottom = () => Math.max(...[...boxes.values()].map((box) => box.y + box.height));
  const left = () => Math.min(...[...boxes.values()].map((box) => box.x));

  const place = (step: Step, anchor: Box | undefined, below: boolean) => {
    const width = isDiamond(step.kind) ? 120 : NODE_WIDTH;
    const height = isDiamond(step.kind) ? 80 : NODE_HEIGHT;
    const box: Box = anchor
      ? {
          x: anchor.x + (anchor.width - width) / 2,
          y: below ? anchor.y + anchor.height + NEW_STEP_GAP : anchor.y - height - NEW_STEP_GAP,
          width,
          height,
        }
      : { x: left(), y: bottom() + NEW_STEP_GAP, width, height };
    while ([...boxes.values()].some((other) => overlaps(box, other))) box.x += width + NEW_STEP_GAP;
    boxes.set(step.id, box);
  };

  // Les étapes nouvelles peuvent s'enchaîner : on place d'abord celles qui touchent une étape placée.
  let missing = process.steps.filter((step) => !step.layout);
  while (missing.length) {
    const before = missing.length;
    missing = missing.filter((step) => {
      const from = process.links.find((link) => link.to === step.id && boxes.has(link.from));
      const to = process.links.find((link) => link.from === step.id && boxes.has(link.to));
      if (!from && !to) return true;
      place(step, boxes.get(from ? from.from : to!.to), Boolean(from));
      return false;
    });
    if (missing.length === before) {
      place(missing[0], undefined, true);
      missing = missing.slice(1);
    }
  }
  return {
    ...process,
    steps: process.steps.map((step) => (step.layout ? step : { ...step, layout: boxes.get(step.id) })),
  };
}

function placeFromFile(process: Process): Placement {
  const minX = Math.min(...process.steps.map((step) => step.layout!.x));
  const minY = Math.min(...process.steps.map((step) => step.layout!.y));
  const nodes = new Map<string, DiagramNode>();
  let width = 0;
  let height = 0;
  for (const step of process.steps) {
    const box = step.layout!;
    const node: DiagramNode = {
      id: step.id,
      kind: step.kind,
      title: step.title,
      x: box.x - minX + MARGIN,
      y: box.y - minY + MARGIN,
      width: Math.max(box.width, 40),
      height: Math.max(box.height, 32),
    };
    nodes.set(step.id, node);
    width = Math.max(width, node.x + node.width + MARGIN + RETURN_OFFSET * 2);
    height = Math.max(height, node.y + node.height + MARGIN);
  }
  return { nodes, lanes: [], width, height };
}

/** Niveau de chaque étape : plus long chemin depuis un départ, sans compter les retours en arrière. */
export function computeRanks(process: Process): Map<string, number> {
  const graph = buildGraph(process);
  const rank = new Map<string, number>();
  const state = new Map<string, 'open' | 'done'>();
  const order: string[] = [];
  const backLinks = new Set<string>();

  // Parcours en profondeur : une flèche vers une étape « ouverte » est un
  // retour en arrière (boucle) et ne compte pas pour les niveaux.
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const link of graph.outgoing.get(id) ?? []) {
      const next = state.get(link.to);
      if (next === 'open') backLinks.add(link.id);
      else if (!next) visit(link.to);
    }
    state.set(id, 'done');
    order.push(id);
  };
  for (const start of graph.starts) if (!state.has(start.id)) visit(start.id);
  for (const step of process.steps) if (!state.has(step.id)) visit(step.id);

  for (const id of order.reverse()) {
    const incoming = (graph.incoming.get(id) ?? []).filter((link) => !backLinks.has(link.id));
    rank.set(
      id,
      incoming.reduce((max, link) => Math.max(max, (rank.get(link.from) ?? 0) + 1), 0),
    );
  }
  return rank;
}

function placeAutomatically(process: Process, spacing: LayoutSpacing): Placement {
  const COLUMN_GAP = spacing.column;
  const ROW_HEIGHT = spacing.row;
  const ranks = computeRanks(process);
  const ordered = [...process.steps].sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!);

  // Couloirs dans l'ordre où les acteurs apparaissent.
  const laneNames: string[] = [];
  for (const step of ordered) {
    const name = step.actor ?? '';
    if (!laneNames.includes(name)) laneNames.push(name);
  }
  const showLanes = laneNames.some(Boolean);

  // Nombre de colonnes de chaque couloir : le plus grand nombre d'étapes d'un même niveau.
  const cells = new Map<string, number>();
  const slot = new Map<string, number>();
  for (const step of ordered) {
    const key = `${step.actor ?? ''}|${ranks.get(step.id)}`;
    slot.set(step.id, cells.get(key) ?? 0);
    cells.set(key, (cells.get(key) ?? 0) + 1);
  }
  const columns = laneNames.map((name) =>
    Math.max(1, ...[...cells].filter(([key]) => key.startsWith(`${name}|`)).map(([, count]) => count)),
  );

  const lanes: DiagramLane[] = [];
  let x = MARGIN;
  laneNames.forEach((name, index) => {
    const width = columns[index] * NODE_WIDTH + (columns[index] - 1) * COLUMN_GAP + COLUMN_GAP;
    lanes.push({ label: name, x, width });
    x += width;
  });

  const top = MARGIN + (showLanes ? LANE_HEADER : 0);
  const nodes = new Map<string, DiagramNode>();
  let maxRank = 0;
  for (const step of process.steps) {
    const lane = lanes[laneNames.indexOf(step.actor ?? '')];
    const rank = ranks.get(step.id)!;
    maxRank = Math.max(maxRank, rank);
    nodes.set(step.id, {
      id: step.id,
      kind: step.kind,
      title: step.title,
      x: lane.x + COLUMN_GAP / 2 + slot.get(step.id)! * (NODE_WIDTH + COLUMN_GAP),
      y: top + rank * ROW_HEIGHT,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    });
  }

  return {
    nodes,
    lanes: showLanes ? lanes : [],
    width: x + MARGIN + RETURN_OFFSET * 2,
    height: top + maxRank * ROW_HEIGHT + NODE_HEIGHT + MARGIN,
  };
}

const center = (node: DiagramNode): Point => ({
  x: node.x + node.width / 2,
  y: node.y + node.height / 2,
});

/** Point du bord de la forme dans la direction d'un autre point. */
export function borderPoint(node: DiagramNode, toward: Point): Point {
  const c = center(node);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const halfW = node.width / 2;
  const halfH = node.height / 2;
  // Losange : |dx|/halfW + |dy|/halfH = 1 ; rectangle : max(|dx|/halfW, |dy|/halfH) = 1.
  const scale =
    isDiamond(node.kind)
      ? 1 / (Math.abs(dx) / halfW + Math.abs(dy) / halfH)
      : 1 / Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH);
  return { x: c.x + dx * scale, y: c.y + dy * scale };
}

type Box = { x: number; y: number; width: number; height: number };

/** Le segment horizontal ou vertical [p, q] touche-t-il la boîte (agrandie de `margin`) ? */
function crosses(p: Point, q: Point, box: Box, margin = 4): boolean {
  const left = Math.min(p.x, q.x);
  const right = Math.max(p.x, q.x);
  const top = Math.min(p.y, q.y);
  const bottom = Math.max(p.y, q.y);
  return (
    right > box.x - margin &&
    left < box.x + box.width + margin &&
    bottom > box.y - margin &&
    top < box.y + box.height + margin
  );
}

/** Points de départ (ou d'arrivée) répartis sur un bord de `width`, dans l'ordre donné. */
function spread(start: number, width: number, count: number, index: number): number {
  if (count <= 1) return start + width / 2;
  // Les points restent dans la moitié centrale du bord : la flèche part bien de la forme.
  return start + width / 4 + ((width / 2) * index) / (count - 1);
}

function routeEdges(
  process: Process,
  nodes: Map<string, DiagramNode>,
  orthogonal: boolean,
  spacing: LayoutSpacing,
): DiagramEdge[] {
  const ROW_HEIGHT = spacing.row;
  const links = process.links.filter((link) => nodes.has(link.from) && nodes.has(link.to));
  const isBack = (link: { from: string; to: string }) => {
    const from = nodes.get(link.from)!;
    const to = nodes.get(link.to)!;
    return from.id === to.id || to.y + to.height <= from.y;
  };

  if (!orthogonal) {
    return links.map((link) => {
      const from = nodes.get(link.from)!;
      const to = nodes.get(link.to)!;
      const points = isBack(link)
        ? backRoute(from, to)
        : [borderPoint(from, center(to)), borderPoint(to, center(from))];
      return { id: link.id, from: link.from, to: link.to, label: link.label, points };
    });
  }

  const forward = links.filter((link) => !isBack(link));
  const others = (link: { from: string; to: string }) =>
    [...nodes.values()].filter((node) => node.id !== link.from && node.id !== link.to);
  const clear = (points: Point[], link: { from: string; to: string }) =>
    points.slice(1).every((q, i) => others(link).every((node) => !crosses(points[i], q, node)));

  // Arrivées : réparties sur le haut de l'étape, dans l'ordre des départs de gauche à droite.
  const arrival = new Map<string, Point>();
  const byTarget = groupBy(forward, (link) => link.to);
  for (const [id, list] of byTarget) {
    const node = nodes.get(id)!;
    list.sort((a, b) => center(nodes.get(a.from)!).x - center(nodes.get(b.from)!).x);
    list.forEach((link, index) =>
      arrival.set(link.id, { x: spread(node.x, node.width, list.length, index), y: node.y }),
    );
  }

  // Départs : par le côté si l'étape d'arrivée est sur la ligne suivante, bien à
  // gauche ou à droite, et que rien ne gêne (les sorties d'une décision ne se
  // superposent pas) ; sinon par le bas, répartis dans l'ordre des arrivées.
  // Un côté ne sert qu'à une flèche ; le côté droit est gardé pour les retours en arrière.
  const routes = new Map<string, Point[]>();
  const byBottom = new Map<string, typeof forward>();
  const usedSides = new Set(links.filter(isBack).flatMap((link) => [`${link.from}|right`, `${link.to}|right`]));
  for (const link of forward) {
    const from = nodes.get(link.from)!;
    const b = arrival.get(link.id)!;
    const c = center(from);
    const right = b.x > c.x;
    const key = `${from.id}|${right ? 'right' : 'left'}`;
    if (Math.abs(b.x - c.x) > from.width / 2 && !usedSides.has(key)) {
      const side = { x: right ? from.x + from.width : from.x, y: c.y };
      const points = [side, { x: b.x, y: c.y }, b];
      if (clear(points, link)) {
        routes.set(link.id, points);
        usedSides.add(key);
        continue;
      }
    }
    byBottom.set(link.from, [...(byBottom.get(link.from) ?? []), link]);
  }

  // Couloirs verticaux libres entre les colonnes d'étapes, pour descendre de plusieurs lignes.
  const channels = verticalChannels(nodes, spacing.column);

  for (const [id, list] of byBottom) {
    const from = nodes.get(id)!;
    list.sort((a, b) => arrival.get(a.id)!.x - arrival.get(b.id)!.x);
    list.forEach((link, index) => {
      const to = nodes.get(link.to)!;
      const a = { x: spread(from.x, from.width, list.length, index), y: from.y + from.height };
      const b = arrival.get(link.id)!;
      const below = a.y + (to.y - a.y > ROW_HEIGHT ? (ROW_HEIGHT - NODE_HEIGHT) / 2 : (b.y - a.y) / 2);
      const above = b.y - (ROW_HEIGHT - NODE_HEIGHT) / 2;
      const candidates: Point[][] = [];
      if (Math.abs(a.x - b.x) < 1) candidates.push([a, { x: a.x, y: b.y }]);
      candidates.push(
        [a, { x: a.x, y: above }, { x: b.x, y: above }, b],
        [a, { x: a.x, y: below }, { x: b.x, y: below }, b],
      );
      // Sinon : sous l'étape de départ, jusqu'au couloir vertical le plus proche, puis on descend.
      const near = [...channels].sort((p, q) => Math.abs(p - b.x) - Math.abs(q - b.x));
      for (const x of near) {
        candidates.push([a, { x: a.x, y: below }, { x, y: below }, { x, y: above }, { x: b.x, y: above }, b]);
      }
      routes.set(link.id, candidates.find((points) => clear(points, link)) ?? candidates[0]);
    });
  }

  const edges = links.map((link) => ({
    id: link.id,
    from: link.from,
    to: link.to,
    label: link.label,
    points: routes.get(link.id) ?? backRoute(nodes.get(link.from)!, nodes.get(link.to)!),
  }));
  separateTracks(edges);
  return edges;
}

/** Retour en arrière : la flèche sort à droite, remonte, et rentre à droite. */
function backRoute(from: DiagramNode, to: DiagramNode): Point[] {
  const side = Math.max(from.x + from.width, to.x + to.width) + RETURN_OFFSET;
  const a = { x: from.x + from.width, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width, y: to.y + to.height / 2 };
  return [a, { x: side, y: a.y }, { x: side, y: b.y }, b];
}

function groupBy<T>(list: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of list) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

/** Milieux des espaces vides entre les colonnes d'étapes (et à gauche de la première). */
function verticalChannels(nodes: Map<string, DiagramNode>, columnGap: number): number[] {
  const columns = [...new Set([...nodes.values()].map((node) => node.x))].sort((a, b) => a - b);
  const right = (x: number) =>
    Math.max(...[...nodes.values()].filter((node) => node.x === x).map((node) => node.x + node.width));
  const channels = columns.slice(1).map((x, i) => (right(columns[i]) + x) / 2);
  if (columns.length) channels.push(columns[0] - columnGap / 2);
  return channels.filter((x) => x > 0);
}

/** Écart entre deux flèches qui passent dans le même couloir. */
const TRACK_GAP = 10;

/**
 * Deux flèches qui passent au même endroit (même hauteur pour un segment
 * horizontal, même abscisse pour un vertical) prennent chacune leur voie,
 * côte à côte. Les segments du bout (départ et arrivée) ne bougent pas.
 */
function separateTracks(edges: DiagramEdge[]) {
  for (const horizontal of [true, false]) {
    type Segment = { edge: DiagramEdge; index: number; at: number; from: number; to: number };
    const segments: Segment[] = [];
    for (const edge of edges) {
      const p = edge.points;
      for (let i = 1; i < p.length - 2; i++) {
        const isHorizontal = Math.abs(p[i].y - p[i + 1].y) < 0.5;
        const isVertical = Math.abs(p[i].x - p[i + 1].x) < 0.5;
        if (horizontal ? !isHorizontal : !isVertical) continue;
        const [u, v] = horizontal ? [p[i].x, p[i + 1].x] : [p[i].y, p[i + 1].y];
        segments.push({
          edge,
          index: i,
          at: horizontal ? p[i].y : p[i].x,
          from: Math.min(u, v),
          to: Math.max(u, v),
        });
      }
    }
    // Segments sur la même ligne qui se chevauchent : une voie chacun.
    const lines = groupBy(segments, (segment) => String(Math.round(segment.at)));
    for (const line of lines.values()) {
      line.sort((a, b) => a.from - b.from);
      const clusters: Segment[][] = [];
      for (const segment of line) {
        const last = clusters[clusters.length - 1];
        if (last && segment.from < Math.max(...last.map((item) => item.to)) - 0.5) last.push(segment);
        else clusters.push([segment]);
      }
      for (const cluster of clusters) {
        if (new Set(cluster.map((segment) => segment.edge.id)).size < 2) continue;
        // Ordre des voies : selon le point de départ de la flèche, pour éviter les croisements.
        cluster.sort((a, b) =>
          horizontal ? a.edge.points[0].x - b.edge.points[0].x : a.edge.points[0].y - b.edge.points[0].y,
        );
        cluster.forEach((segment, index) => {
          const shift = (index - (cluster.length - 1) / 2) * TRACK_GAP;
          const p = segment.edge.points;
          for (const k of [segment.index, segment.index + 1]) {
            p[k] = horizontal ? { x: p[k].x, y: p[k].y + shift } : { x: p[k].x + shift, y: p[k].y };
          }
        });
      }
    }
  }
}

/** Milieu d'une ligne brisée, pour y poser le libellé d'une flèche. */
export function midpoint(points: Point[]): Point {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let rest = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    if (rest <= lengths[i] && lengths[i] > 0) {
      const t = rest / lengths[i];
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * t,
        y: points[i].y + (points[i + 1].y - points[i].y) * t,
      };
    }
    rest -= lengths[i];
  }
  return points[0];
}

/**
 * Ligne brisée décalée de `distance` sur sa gauche (dans le sens de la
 * marche), pour poser côte à côte les traits de plusieurs familles.
 */
export function offsetPolyline(points: Point[], distance: number): Point[] {
  if (distance === 0 || points.length < 2) return points;
  const normals = points.slice(1).map((p, i) => {
    const dx = p.x - points[i].x;
    const dy = p.y - points[i].y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: dy / length, y: -dx / length };
  });
  return points.map((p, i) => {
    const before = normals[Math.max(0, i - 1)];
    const after = normals[Math.min(normals.length - 1, i)];
    // Au coin, on prolonge les deux côtés jusqu'à ce qu'ils se rejoignent.
    const join = 1 + before.x * after.x + before.y * after.y;
    const scale = join < 0.1 ? 1 : 1 / join;
    return { x: p.x + (before.x + after.x) * distance * scale, y: p.y + (before.y + after.y) * distance * scale };
  });
}

/** Texte coupé en lignes de `perLine` caractères au plus, avec « … » au-delà de `maxLines`. */
export function wrap(text: string, perLine: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (!line) line = word;
    else if ((line + ' ' + word).length <= perLine) line += ' ' + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, Math.max(1, perLine - 1)) + '…';
    return kept;
  }
  return lines;
}

/** Une décision et une étape « En parallèle » sont dessinées en losange, comme en BPMN. */
export function isDiamond(kind: StepKind): boolean {
  return kind === 'decision' || kind === 'parallel';
}
