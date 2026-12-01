import { z } from 'zod';

// Catalogue categories from the induction pack. Yard and transport equipment are
// business assets, not job components, so they are excluded from job lists.
export const categories = [
  'Foundations', 'Main structure', 'Platforms', 'Edge components', 'Connections', 'Ties', 'Access',
  'Extensions', 'Special configurations', 'Protection', 'Mobile systems', 'Roof / edge systems',
  'Identification', 'Hire stock',
] as const;
export const categoryExamples: Record<(typeof categories)[number], string> = {
  'Foundations': 'Base plates, adjustable base jacks, sole boards',
  'Main structure': 'Standards, ledgers, transoms, diagonal / plan braces by size',
  'Platforms': 'Decks / planks by length and width, trapdoor / access decks',
  'Edge components': 'Guardrails, midrails, toe boards / kickboards and retainers',
  'Connections': 'System connectors, pins, spigots, tube, couplers and fittings',
  'Ties': 'Tie components, anchors and accessories',
  'Access': 'Stair flights and landings, ladders, brackets, access gates',
  'Extensions': 'Hop-up brackets and associated decks',
  'Special configurations': 'Beams, trusses, bridging, loading bays, cantilever / hung components',
  'Protection': 'Brick guards, containment mesh, sheeting / screening',
  'Mobile systems': 'Tower frames, castors and stabilisers',
  'Roof / edge systems': 'Hanging brackets and edge protection components',
  'Identification': 'Scaffold tags, signs and holders',
  'Hire stock': 'Third-party hired components under owner-specific codes',
};
export const documentKinds = ['Drawings / design', 'Survey & site photos', 'Engineering / manufacturer', 'Client documents', 'Supporting documents', 'Supplier quote'] as const;
export const units =['each', 'm', 'set', 'm²'] as const;
export const owners = ['Own stock', 'Hired-in'] as const;
export const bases = ['Design', 'Estimated', 'Allowance', 'Unresolved'] as const;

const amount = z.number().finite().nonnegative().nullable();
export const itemSchema = z.object({
  code: z.string().max(100), category: z.enum(categories), description: z.string().max(300),
  system: z.string().max(200), area: z.string().max(100), quantity: amount, unit: z.enum(units),
  owner: z.enum(owners), supplier: z.string().max(200), basis: z.enum(bases),
  source: z.string().max(1000), notes: z.string().max(3000),
});
export const listSchema = z.object({
  items: z.array(itemSchema).max(1500),
  clarifications: z.array(z.string().max(3000)).max(200),
  exclusions: z.array(z.string().max(3000)).max(200),
  coverage: z.array(z.string().max(3000)).max(300),
});
export type Item = z.infer<typeof itemSchema>;
export type ComponentList = z.infer<typeof listSchema>;

// Reviewed price-book entries: weekly hire rates, sale prices and hired-in costs.
export const rateKinds = ['Hire per week', 'Sale / loss price', 'Hired-in cost per week'] as const;
export const rateSchema = z.object({
  supplier: z.string().min(1).max(200), code: z.string().min(1).max(100), description: z.string().min(1).max(300),
  system: z.string().max(200), kind: z.enum(rateKinds), unit: z.enum(units),
  price: z.number().finite().positive(), validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.string().min(1).max(500), notes: z.string().max(1000),
});
export type Rate = z.infer<typeof rateSchema> & { id: string };

/** Weekly hire (or one-off amount for sale prices) for one line, or null when it cannot be priced safely. */
export function priceItem(item: Item, rate: Rate | undefined, today = new Date().toISOString().slice(0, 10)) {
  if (!rate || rate.validUntil < today || item.quantity === null || rate.unit !== item.unit) return null;
  return Math.round(item.quantity * rate.price * 100) / 100;
}

export const emptyItem: Item = { code: '', category: 'Main structure', description: '', system: '', area: '', quantity: null, unit: 'each', owner: 'Own stock', supplier: '', basis: 'Unresolved', source: '', notes: '' };
export const emptyList: ComponentList = { items: [], clarifications: [], exclusions: [], coverage: [] };

export function csvText(rows: unknown[][]) {
  const cell = (v: unknown) => {
    let text = String(v ?? '');
    if (/^[\s]*[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return '﻿' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}

/** Yard pick list grouped by scaffold area, own stock first. */
export function pickListCsv(job: { name: string; address: string }, list: ComponentList, created: string) {
  const rows: unknown[][] = [
    ['Scaffold component pick list'], ['Job', job.name], ['Site', job.address], ['Prepared', created],
    ['Status', 'DRAFT — confirm against the approved design / configuration revision before reserving stock.'],
    ['Area', 'Category', 'Code', 'Description', 'System', 'Quantity', 'Unit', 'Stock owner', 'Supplier', 'Basis', 'Source', 'Notes'],
  ];
  const sorted = [...list.items].sort((a, b) => a.area.localeCompare(b.area) || a.owner.localeCompare(b.owner) || categories.indexOf(a.category) - categories.indexOf(b.category));
  for (const i of sorted) rows.push([i.area || 'Unassigned', i.category, i.code, i.description, i.system, i.quantity ?? 'TBC', i.unit, i.owner, i.supplier, i.basis, i.source, i.notes]);
  return csvText(rows);
}
