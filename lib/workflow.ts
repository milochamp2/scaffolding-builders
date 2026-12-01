import { currentAreas, currentInspection, isSafe, releasedAreas } from './areas';
import { latestOf, type JobEvent } from './events';
import { hireDates } from './hire';
import { stages, type Stage } from './operations';
import { reconcile, stockIssues, type Docket } from './stock';
import { variationWorkHold } from './variations';

const after = (stage: Stage, from: Stage) => stages.indexOf(stage) >= stages.indexOf(from);

/** Areas still needing physical or commercial close-out. */
export function openAreas(events: JobEvent[]) {
  return currentAreas(events).filter(a => {
    const d = hireDates(events, a.data.areaId);
    return !d['Charge stop agreed'] || !d['Yard received'];
  });
}

/** Reasons the job cannot be approved for close-out. Empty means ready. */
export function closeoutBlockers(events: JobEvent[], dockets: Docket[]) {
  const reasons: string[] = [];
  if (!currentAreas(events).length) reasons.push('Record at least one scaffold area.');
  if (variationWorkHold(events)) reasons.push('A variation is awaiting written agreement or design clearance.');
  for (const a of openAreas(events)) reasons.push(`Area ${a.data.areaId}: record the agreed charge stop and yard receipt.`);
  reasons.push(...stockIssues(reconcile(dockets), events));
  const stage = latestOf(events, 'progress');
  if (!stage || !after(stage.data.stage, 'Returned & reconciled')) reasons.push('Record the Returned & reconciled stage.');
  return reasons;
}

/** Reason a progress stage cannot be recorded yet, or null when allowed. */
export function progressBlocker(stage: Stage, events: JobEvent[]) {
  if (stage === 'Survey & design') return null;
  if (!events.some(e => e.kind === 'job-won')) return 'Record the accepted quote and client PO first.';
  if (stage === 'Erecting' || stage === 'On hire') {
    if (!releasedAreas(events).length) return 'Release at least one scaffold area design / configuration before erection.';
    if (variationWorkHold(events)) return 'Record written agreement and design clearance for every active variation before progressing.';
  }
  if (stage === 'On hire' && !currentAreas(events).some(a => hireDates(events, a.data.areaId)['Handed over']))
    return 'Hand over at least one inspected scaffold area first.';
  if (stage === 'Dismantling' && !currentAreas(events).some(a => { const d = hireDates(events, a.data.areaId); return d['Off-hire requested'] || d['Charge stop agreed']; }))
    return 'Record an off-hire request for the area being dismantled.';
  if (stage === 'Returned & reconciled' && currentAreas(events).some(a => !hireDates(events, a.data.areaId)['Yard received']))
    return 'Every active area must be received back at the yard.';
  if (stage === 'Closed') {
    const closeout = latestOf(events, 'closeout');
    if (!closeout || closeout.data.result !== 'Approved') return 'Approve the close-out review first.';
  }
  return null;
}

/** Reason an area cannot be handed over for use, or null. */
export function handoverBlocker(events: JobEvent[], areaId: string) {
  const area = currentAreas(events).find(a => a.data.areaId === areaId);
  if (!area) return 'Select an active scaffold area.';
  if (!area.data.released) return 'Release the area design / configuration first.';
  if (variationWorkHold(events)) return 'A variation is awaiting written agreement or design clearance.';
  if (!isSafe(currentInspection(events, areaId))) return 'Record a passing handover inspection against the current area revision first.';
  return null;
}
