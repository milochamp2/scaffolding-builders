import { z } from 'zod';

export const swmsTemplateVersion = 'TVS-SWMS-001 v1';
export const swmsSources = [
  ['WorkSafe Victoria — Scaffolding industry standard', 'https://www.worksafe.vic.gov.au/resources/scaffolding-industry-standard'],
  ['WorkSafe Victoria — Scaffolding', 'https://www.worksafe.vic.gov.au/scaffolding'],
  ['WorkSafe Victoria — Safe Work Method Statements', 'https://www.worksafe.vic.gov.au/safe-work-method-statements-swms'],
  ['WorkSafe Victoria — High risk work licence classes', 'https://www.worksafe.vic.gov.au/all-high-risk-work-licence-classes'],
  ['Energy Safe Victoria — Working around powerlines', 'https://www.energysafe.vic.gov.au/industry-guidance/electrical/electrical-network-infrastructure/working-around-powerlines'],
] as const;

export const swmsFields = [
  ['jurisdiction', 'State / territory and applicable site requirements'],
  ['scope', 'Exact work scope: erect, alter or dismantle; scaffold areas and dates'],
  ['principal', 'Builder / principal contractor, site contact and person authorised to request changes'],
  ['supervisor', 'Scaffold supervisor, phone, licence class and control-monitoring responsibilities'],
  ['consultation', 'Workers, builder and HSR consulted; date and changes agreed'],
  ['hrcw', 'Applicable high-risk construction work and site hazards'],
  ['design', 'Scaffold system, design / configuration reference, drawing revision and loading to be confirmed by the designer'],
  ['ground', 'Ground and supporting-structure information, sole boards, base jacks and excavations nearby'],
  ['services', 'Overhead power lines and underground services: location, clearances, isolation or permits'],
  ['zones', 'Public protection, exclusion zones, barricades, overhead protection and traffic arrangements'],
  ['falls', 'Fall prevention during erection and dismantle (e.g. advance guardrail / protected platform) and rescue method'],
  ['materials', 'Delivery, unloading and lifting of components (by hand, gin wheel, hoist or crane) and drop-zone control'],
  ['ties', 'Tie / anchor permissions, type, testing and sequence of installation and removal'],
  ['weather', 'Wind, rain and storm limits, sheeting / containment loads and stop conditions'],
  ['emergency', '000; site address, access point, assembly point, first aider, phone, rescue equipment and trained rescuers'],
  ['permits', 'Required permits, road / footpath occupation and authority approvals, or reason not applicable'],
  ['monitoring', 'Who checks controls, when, stop-work authority and review / rebrief process'],
] as const;

export const swmsRows = [
  { task: 'Plan and brief the work', hazards: 'Unplanned changes, incompatible trades, unlicensed or untrained crew; serious injury or fatality.', controls: 'Confirm scope, areas and sequence with the builder and scaffold supervisor against the current design / configuration revision. Verify White Cards and scaffolding HRW licence classes (SB, SI, SA) for each task. Brief the crew on the selected controls, exclusion zones and stop signal. Do not start with unresolved safety information.', responsible: 'Scaffold supervisor' },
  { task: 'Deliver, unload and stage components', hazards: 'Vehicle or plant strike, falling components, manual handling injuries and falls from the truck.', controls: 'Use the agreed vehicle route and controlled unloading area. Separate pedestrians. Check load stability before releasing restraints. Use mechanical aids where practicable and team lifts for long or heavy components. Stack components on stable ground clear of access ways and edges.', responsible: 'Supervisor and driver' },
  { task: 'Set out and establish foundations', hazards: 'Ground failure, uneven support, undermining by excavations and scaffold collapse.', controls: 'Confirm ground / support information against the design. Use specified sole boards and base plates or jacks. Keep clear of excavations, pits and soft ground unless addressed by the design. Check levels and plumb before building above the first lift.', responsible: 'Scaffold supervisor' },
  { task: 'Erect scaffold lifts and platforms', hazards: 'Falls from height, falling components, collapse from missing bracing or ties.', controls: 'Follow the manufacturer system instructions and design sequence. Install guardrails ahead of or from a protected platform using the selected method. Install bracing, ties and platforms as each lift progresses. Secure tools and components; maintain the exclusion zone below. Do not leave partially erected sections accessible — tag incomplete.', responsible: 'Licensed scaffolders' },
  { task: 'Install ties and anchors', hazards: 'Inadequate tie capacity, damage to supporting structure, collapse.', controls: 'Install ties at the designed type, spacing and location as the scaffold rises. Confirm permission and supporting-structure information. Test anchors where specified and record results. Never remove ties without authorisation and an alternative restraint.', responsible: 'Scaffold supervisor' },
  { task: 'Work near overhead or underground services', hazards: 'Electrocution, arc flash, service strike.', controls: 'Identify services and asset-owner requirements before set-out. Prefer eliminating exposure through isolation, relocation or a revised configuration. Mark site-specific boundaries; follow required permits and spotter arrangements. Allow for the movement of long components. Stop if clearances cannot be maintained.', responsible: 'Scaffold supervisor' },
  { task: 'Lift and land materials', hazards: 'Dropped loads, overloading of platforms or loading bays, rope / gin wheel failure.', controls: 'Use the lifting method selected in the plan (hand passing, gin wheel, hoist or crane) within its rated limits. Inspect lifting gear before use. Land loads only on platforms and loading bays rated for them. Keep people clear of the drop zone; use one signaller.', responsible: 'Supervisor and crew' },
  { task: 'Protect the public and other trades', hazards: 'Falling objects onto people below, impact from vehicles, unauthorised access.', controls: 'Install barricades, overhead protection, containment mesh or sheeting as designed. Maintain permits for footpath / road occupation. Prevent access to incomplete sections with barriers and tags.', responsible: 'Scaffold supervisor' },
  { task: 'Monitor weather and changing conditions', hazards: 'Wind loading on sheeting, slippery platforms, lightning, instability.', controls: 'Monitor forecast and recorded conditions against the stated limits. Stop work for unsafe wind, lightning or poor visibility. Secure loose components and sheeting. Inspect the scaffold after adverse weather before it is used again.', responsible: 'Supervisor' },
  { task: 'Inspect, tag and hand over', hazards: 'Use of incomplete or defective scaffold.', controls: 'Inspect each completed area against the design and manufacturer requirements before first use. Record defects, restrictions and the next due date. Issue the written handover and update the scaffold tag. Keep incomplete areas tagged out of use.', responsible: 'Authorised inspector' },
  { task: 'Alter or extend the scaffold', hazards: 'Removed components or ties leading to collapse; falls.', controls: 'Proceed only with client approval and the design reviewed where required. Tag the affected area out of use. Maintain fall prevention and alternative restraint. Re-inspect and re-handover before use.', responsible: 'Scaffold supervisor' },
  { task: 'Dismantle and load out', hazards: 'Falls, collapse from premature tie removal, falling components.', controls: 'Confirm off-hire authority and the area is clear of other trades and materials. Dismantle in reverse sequence from the top. Remove ties only as the lift above is removed. Lower components in a controlled way; never throw. Maintain the exclusion zone until the last lift is removed.', responsible: 'Scaffold supervisor' },
  { task: 'Emergency response', hazards: 'Delayed rescue, secondary casualties.', controls: 'Stop work, raise the alarm and call 000. Give the exact site access details. Keep people clear of unstable scaffold and electrical hazards. Use the site rescue plan and trained personnel. Preserve the incident area as required and review controls before restart.', responsible: 'Supervisor, first aider and trained rescuers' },
];

export const swmsSchema = z.object({
  status: z.enum(['Draft', 'Site review recorded']),
  revision: z.string().trim().min(1).max(100),
  fields: z.record(z.string().max(4000)),
  rows: z.array(z.object({ task: z.string().min(1).max(300), hazards: z.string().min(1).max(2000), controls: z.string().min(1).max(5000), responsible: z.string().min(1).max(300) })).min(1).max(50),
  removed: z.string().max(3000),
  reviewer: z.string().max(200),
  confirmed: z.boolean(),
  templateVersion: z.literal(swmsTemplateVersion),
}).superRefine((s, c) => {
  if (s.status === 'Site review recorded' && (!s.confirmed || !s.reviewer.trim() || swmsFields.some(([k]) => !s.fields[k]?.trim())))
    c.addIssue({ code: z.ZodIssueCode.custom, message: 'Complete the site assessment, reviewer and consultation confirmation before recording review.' });
});
export type Swms = z.infer<typeof swmsSchema>;
export const emptySwms: Swms = { status: 'Draft', revision: '1', fields: { jurisdiction: 'Victoria — verify applicable requirements for this site' }, rows: swmsRows, removed: '', reviewer: '', confirmed: false, templateVersion: swmsTemplateVersion };
