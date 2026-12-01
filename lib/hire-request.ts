import { categories, csvText, type ComponentList } from './components';
import { business, hireSupplier } from './business';

export type HireRequest = {
  job: { name: string; address: string; scope: string };
  list: ComponentList;
  documents: { name: string; revision: string; status: string }[];
  created: string;
};

export const hiredInLines = (list: ComponentList) => list.items.filter(i => i.owner === 'Hired-in');

export function requestCsv(request: HireRequest) {
  const { job, list, documents } = request;
  const rows: unknown[][] = [
    [`Scaffold hire-in request — ${business.name}`],
    ['Supplier', hireSupplier.name, hireSupplier.email], ['From', business.legalName, business.abn],
    ['Contact', business.contact, business.phone, business.email],
    ['Job', job.name], ['Site address', job.address], ['Scope', job.scope], ['Prepared', request.created],
    ['Status', 'DRAFT FOR AVAILABILITY AND PRICING — not a hire order. Unknown quantities are TBC.'],
    ['Area', 'Category', 'Supplier / owner code', 'Description', 'System', 'Quantity', 'Unit', 'Basis', 'Source', 'Notes'],
  ];
  for (const category of categories) for (const i of hiredInLines(list).filter(i => i.category === category)) {
    rows.push([i.area, i.category, i.code, i.description, i.system, i.quantity ?? 'TBC', i.unit, i.basis, i.source, i.notes]);
  }
  for (const section of ['clarifications', 'exclusions'] as const) {
    rows.push([], [section.toUpperCase()]);
    list[section].filter(Boolean).forEach(note => rows.push([note]));
  }
  rows.push([], ['DOCUMENT REGISTER', 'Revision', 'Status']);
  documents.forEach(d => rows.push([d.name, d.revision, d.status]));
  return csvText(rows);
}

export function requestEmail(request: HireRequest) {
  const { job, list, documents } = request;
  const lines = hiredInLines(list);
  const subject = `Scaffold hire-in request — ${job.name}${job.address ? ' — ' + job.address : ''}`.replace(/[\r\n]+/g, ' ');
  const body = [
    `Hi ${hireSupplier.contact || 'team'},`, '',
    `Please confirm availability and pricing for hired-in scaffold components for ${job.name}.`,
    `Site: ${job.address || 'To be confirmed'}`, '',
    'The attached CSV lists the components by scaffold area, system and quantity.',
    'Please confirm: weekly hire rates excluding GST, hire minimum, the event that starts and stops charging, delivery and collection charges, return count process and loss / damage terms.',
    '', `Job scope: ${job.scope || 'Refer to component list'}`,
    `${lines.length} component lines. Draft for availability and pricing only; this is not a hire order.`,
    ...(list.clarifications.filter(Boolean).length ? ['', 'Clarifications:', ...list.clarifications.filter(Boolean).map(x => '- ' + x)] : []),
    '', 'Document register (files are not attached to this email draft):',
    ...(documents.length ? documents.map(d => `- ${d.name} | ${d.revision || 'Revision not entered'} | ${d.status}`) : ['No documents linked to this list.']),
    '', 'Regards,', business.contact, business.name, `${business.legalName} — ABN ${business.abn}`,
    business.address, business.phone, business.email,
  ].join('\r\n');
  return { to: hireSupplier.email, subject, body };
}

export function requestFilename(request: HireRequest) {
  return request.job.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) + '_hire_in';
}
