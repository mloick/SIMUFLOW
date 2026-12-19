/**
 * « À valider pour vous » (tableau de bord de la version web) : les process
 * partagés avec moi dont je n'ai pas fini de relire ma partie. Mes avis sont
 * lus sur le serveur, process par process ; un process illisible est passé.
 */

import { useEffect, useState } from 'react';

import { listMyReviews, type SharedProcess } from '@/backend/shared';
import { myPartSteps, reviewableSteps, reviewProgress, type Step, type StepReview } from '@/domain';

/** Une partie à valider : le process partagé et les étapes qu'il me reste à relire. */
export type PendingPart = { shared: SharedProcess; steps: Step[] };

/** Les étapes de ma partie que je n'ai pas encore relues ; rien si ma partie est relue. Pur, testé. */
export function remainingSteps(shared: SharedProcess, reviews: StepReview[]): Step[] {
  const mine = myPartSteps(shared.process, shared.actor);
  // Un acteur qui n'a plus d'étape (le schéma a changé) : tout le process est à relire, comme dans « Ma partie ».
  const part = shared.actor && mine.length === 0 ? reviewableSteps(shared.process) : mine;
  if (reviewProgress(part, reviews).done) return [];
  const reviewed = new Set(reviews.map((review) => review.stepId));
  return part.filter((step) => !reviewed.has(step.id));
}

/** `null` pendant la lecture. Seulement les process dont je suis membre (pas ceux lus via un projet). */
export function usePendingParts(shared: SharedProcess[]): PendingPart[] | null {
  const [parts, setParts] = useState<PendingPart[] | null>(null);
  const key = shared.map((item) => `${item.cloudId}:${item.updatedAt}`).join('|');
  useEffect(() => {
    let alive = true;
    const members = shared.filter((item) => item.member !== false);
    Promise.all(
      members.map((item) =>
        listMyReviews(item.cloudId).then(
          (reviews) => ({ shared: item, steps: remainingSteps(item, reviews) }),
          () => null,
        ),
      ),
    ).then((found) => {
      if (alive) setParts(found.filter((part): part is PendingPart => !!part && part.steps.length > 0));
    });
    return () => {
      alive = false;
    };
    // Relire seulement quand la liste des partages change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return parts;
}
