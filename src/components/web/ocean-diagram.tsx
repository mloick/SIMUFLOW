import { useEffect, useRef, useState } from 'react';

import type { Process } from '@/domain';
import { shortTitle } from '@/components/web/parcours-line';
import { isDiamond, type DiagramLayout } from '@/simulation/layout';

/**
 * Le schéma d'un process en couloirs, dessiné comme dans la maquette Océan :
 * couloirs en pointillés, flèches fines, étapes en cartes blanches, l'étape
 * en cours en bleu avec un jeton vert. La mise en page vient de
 * `layoutProcess` (la même que sur le téléphone) ; le schéma s'adapte à la
 * largeur, et défile s'il est plus haut que la place donnée.
 */

export type DiagramPaint = {
  /** Étape en cours (bleue, avec le jeton). */
  active?: string | null;
  /** Étapes déjà parcourues. */
  done?: Set<string>;
  /** Liens empruntés : en bleu animé. */
  live?: Set<string>;
  /** Couleurs d'un lien (une par cas qui l'emprunte), vue « Tous les cas ». */
  strokes?: Map<string, { color: string; bold: boolean }[]>;
  /** Estompés (un cas isolé). */
  dimSteps?: Set<string>;
  dimLinks?: Set<string>;
  /** Étapes signalées par le diagnostic : bord orange. */
  warn?: Set<string>;
  /** Étape choisie pour la modifier : bord orange épais. */
  selected?: string | null;
};

/** Plus grand agrandissement du schéma, pour un petit process sur un grand écran. */
const MAX_SCALE = 1.15;

export function OceanDiagram({
  layout,
  process,
  paint = {},
  height,
  onStep,
  focus,
  onManualScroll,
  minScale = 0,
  zoomable = false,
  fitLabel = 'Ajuster',
}: {
  layout: DiagramLayout;
  process: Process;
  paint?: DiagramPaint;
  /** Hauteur de la zone ; le schéma défile au-delà. */
  height: number;
  onStep?: (stepId: string) => void;
  /** Étape à amener au centre de la zone (suivi auto, étape choisie) ; le schéma y défile en douceur. */
  focus?: string | null;
  /** L'utilisateur fait défiler le schéma lui-même (molette, doigt) : le suivi auto s'arrête. */
  onManualScroll?: () => void;
  /** Plus petite échelle : en dessous, le schéma garde cette taille et défile en largeur (aperçu étroit). */
  minScale?: number;
  /** Boutons −, %, +, Ajuster ; Ctrl + molette zoome, et le schéma se déplace en le glissant. */
  zoomable?: boolean;
  /** Libellé du bouton qui fait tenir tout le schéma. */
  fitLabel?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /** Zoom choisi à la main ; `null` : l'échelle d'office (adaptée à la largeur), « fit » : tout le schéma tient. */
  const [zoom, setZoom] = useState<number | 'fit' | null>(null);
  const fitWidth = width > 0 ? Math.min(MAX_SCALE, width / Math.max(layout.width, 1)) : 1;
  const fitAll = Math.min(fitWidth, (height - 16) / Math.max(layout.height, 1));
  const scale =
    zoom === 'fit' ? fitAll : typeof zoom === 'number' ? zoom : width > 0 ? Math.max(minScale, fitWidth) : 1;
  const zoomBy = (factor: number) => {
    onManualScroll?.();
    setZoom(Math.min(2, Math.max(0.2, Math.round(scale * factor * 20) / 20)));
  };
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const left = Math.max(0, (width - layout.width * scale) / 2);
  const target = focus ? layout.nodes.get(focus) : undefined;
  useEffect(() => {
    const element = box.current;
    if (!element || !target || width === 0) return;
    element.scrollTo({
      // Le schéma tient en largeur (il est mis à l'échelle) : on ne défile qu'en hauteur, sauf s'il déborde.
      left:
        layout.width * scale > element.clientWidth
          ? Math.max(0, left + (target.x + target.width / 2) * scale - element.clientWidth / 2)
          : 0,
      top: Math.max(0, (target.y + target.height / 2) * scale - element.clientHeight / 2),
      behavior: 'smooth',
    });
  }, [target, scale, left, width, layout.width]);
  const active = paint.active ? layout.nodes.get(paint.active) : undefined;
  const labels = new Map(process.links.map((link) => [link.id, link.label]));

  const diagram = (
    <div
      ref={box}
      className="sch glass sch-scroll"
      style={{ height, cursor: zoomable ? 'grab' : undefined }}
      onWheel={(event) => {
        if (zoomable && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
          return;
        }
        onManualScroll?.();
      }}
      onTouchMove={onManualScroll}
      onMouseDown={(event) => {
        const element = box.current;
        if (!zoomable || !element || (event.target as HTMLElement).closest('button')) return;
        drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
        onManualScroll?.();
      }}
      onMouseMove={(event) => {
        const element = box.current;
        if (!drag.current || !element) return;
        element.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
        element.scrollTop = drag.current.top - (event.clientY - drag.current.y);
      }}
      onMouseUp={() => (drag.current = null)}
      onMouseLeave={() => (drag.current = null)}>
      <div
        style={{
          position: 'relative',
          width: layout.width,
          height: layout.height,
          transform: `scale(${scale})`,
          transformOrigin: '0 0',
          marginBottom: layout.height * (scale - 1),
          marginRight: layout.width * (scale - 1),
          marginLeft: left,
        }}>
        {layout.lanes.map((lane, index) => (
          <div
            key={lane.label + index}
            className="ln"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: lane.x,
              width: lane.width,
              background: index % 2 === 1 ? 'rgba(0,119,187,.035)' : undefined,
              borderRight: index === layout.lanes.length - 1 ? 0 : undefined,
            }}>
            <span>{lane.label}</span>
          </div>
        ))}
        <svg
          width={layout.width}
          height={layout.height}
          style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
          aria-hidden="true">
          <defs>
            <marker id="sfw-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0 L10 5 L0 10 z" fill="#9bb8d3" />
            </marker>
          </defs>
          {layout.edges.map((edge) => {
            const d = edge.points.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join(' ');
            const strokes = paint.strokes?.get(edge.id);
            const dim = paint.dimLinks?.has(edge.id);
            if (strokes && strokes.length > 0) {
              return (
                <g key={edge.id} style={{ opacity: dim ? 0.15 : 1 }}>
                  {strokes.map((stroke, index) => (
                    <path
                      key={index}
                      d={d}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={stroke.bold ? 6 : 4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      transform={`translate(${(index - (strokes.length - 1) / 2) * 5} 0)`}
                    />
                  ))}
                </g>
              );
            }
            return (
              <path
                key={edge.id}
                d={d}
                className={paint.live?.has(edge.id) ? 'edge live' : 'edge'}
                markerEnd={paint.live?.has(edge.id) ? undefined : 'url(#sfw-arrow)'}
                style={{ opacity: dim ? 0.15 : 1 }}
              />
            );
          })}
        </svg>
        {layout.edges.map((edge) => {
          const label = edge.label ?? labels.get(edge.id);
          if (!label || edge.points.length < 2) return null;
          const [a, b] = [edge.points[0], edge.points[1]];
          const no = /^(non|no)\b/i.test(label.trim());
          return (
            <span
              key={`l-${edge.id}`}
              className={no ? 'lbl w' : 'lbl o'}
              style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2, opacity: paint.dimLinks?.has(edge.id) ? 0.2 : 1 }}>
              {label}
            </span>
          );
        })}
        {[...layout.nodes.values()].map((node) => {
          const classes = ['nd'];
          if (isDiamond(node.kind)) classes.push('dia');
          if (paint.done?.has(node.id)) classes.push('done');
          if (paint.active === node.id) classes.push('act');
          if (paint.dimSteps?.has(node.id)) classes.push('dim');
          if (paint.warn?.has(node.id)) classes.push('warn');
          if (paint.selected === node.id) classes.push('sel');
          return (
            <button
              key={node.id}
              type="button"
              className={classes.join(' ')}
              style={{
                left: node.x + node.width / 2,
                top: node.y + node.height / 2,
                width: Math.max(node.width, 140),
                cursor: onStep ? 'pointer' : 'default',
              }}
              tabIndex={onStep ? 0 : -1}
              title={node.title}
              onClick={onStep ? () => onStep(node.id) : undefined}>
              {shortTitle(node.title, 48)}
            </button>
          );
        })}
        {active && (
          <div className="tok" style={{ left: active.x + active.width / 2, top: active.y - 6 }} aria-hidden="true" />
        )}
      </div>
    </div>
  );
  if (!zoomable) return diagram;
  return (
    <div style={{ position: 'relative' }}>
      {diagram}
      <div className="zoom-bar" role="group" aria-label="Zoom">
        <button type="button" className="chip-btn" aria-label="Zoom −" onClick={() => zoomBy(1 / 1.25)}>
          −
        </button>
        <button type="button" className="chip-btn" aria-label="100 %" onClick={() => setZoom(1)}>
          {Math.round(scale * 100)} %
        </button>
        <button type="button" className="chip-btn" aria-label="Zoom +" onClick={() => zoomBy(1.25)}>
          +
        </button>
        <button type="button" className={zoom === 'fit' ? 'chip-btn on' : 'chip-btn'} onClick={() => setZoom('fit')}>
          {fitLabel}
        </button>
      </div>
    </div>
  );
}
