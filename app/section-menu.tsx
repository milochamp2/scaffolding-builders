'use client';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { business } from '@/lib/business';
import { SignOutButton } from '@clerk/nextjs';

export function SectionDropdown({ label, value, items, onChange, disabled = false }: { label: string; value: string; items: { value: string; label: string }[]; onChange: (value: string) => void; disabled?: boolean }) {
  return <div className="section-dropdown"><span>{label}</span>
    <Select value={value} onValueChange={v => onChange(String(v))} disabled={disabled}>
      <SelectTrigger aria-label={label}><SelectValue placeholder="Choose section" /></SelectTrigger>
      <SelectContent className="scaf-dropdown-options">{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
    </Select></div>;
}

export const operationsSections = ['Areas & design', 'Job progress', 'Inspections & tags', 'Hire & off-hire', 'Stock & returns', 'SWMS', 'Site sign-in', 'Close-out', 'Email reports'];

export default function SectionMenu({ name, current, onChoose }: { name: string; current: string; onChoose?: (v: string) => void }) {
  const choose = onChoose || ((v: string) => { window.location.href = v; });
  const groups = [
    { label: 'Jobs & quoting', items: [{ value: '/', label: 'Job dashboard' }, { value: '/?section=pricing', label: 'Rates & business' }, { value: '/?section=reference', label: 'Setup checklist' }] },
    { label: 'Site, hire & stock', items: operationsSections.map(s => ({ value: '/operations?section=' + encodeURIComponent(s), label: s === 'SWMS' ? 'Site safety / SWMS' : s })) },
    { label: 'Team & dockets', items: [{ value: '/work?section=clock', label: 'Clock in / out' }, { value: '/work?section=hours', label: 'Hours & task records' }, { value: '/work?section=dockets', label: 'Dispatch & return dockets' }, { value: '/work?section=access', label: 'Employee access' }] },
  ];
  return <nav className="section-menu" aria-label="App sections">
    <div className="section-brand-row">
      <a href="/" className="scaf-brand"><span className="scaf-mark" aria-hidden="true">#</span><span>TASKVORO<small>{business.name.toUpperCase()}</small></span></a>
      <div className="section-account"><span>{name}</span><SignOutButton redirectUrl="/sign-in"><a href="#" onClick={e => e.preventDefault()}>Sign out</a></SignOutButton></div>
    </div>
    <div className="section-grid">{groups.map(g => <SectionDropdown key={g.label} label={g.label} value={g.items.some(i => i.value === current) ? current : ''} items={g.items} onChange={choose} />)}</div>
  </nav>;
}
