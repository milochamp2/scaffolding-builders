// Business configuration captured during the TASKVORO scaffolding induction.
// Replace every "TBC" value with the details returned in the induction workbook
// (Company profile, Hire/labour/service rates, Contacts). Nothing here is assumed
// to be correct for a real business until the owner confirms it.

export const product = 'TASKVORO';

export const business = {
  name: 'Scaffolding Builders',
  legalName: 'TBC — legal entity name',
  abn: 'TBC',
  address: 'TBC — business address',
  contact: 'TBC — owner / operations contact',
  role: 'Owner / operations',
  phone: 'TBC',
  email: 'TBC',
  // This edition starts from a Victorian business. Record the actual operating regions during setup.
  regions: 'Victoria — confirm actual operating regions',
  quoteTerms: 'TBC — deposit, payment terms, minimum hire and PO requirements from the accepted quote terms.',
};

// Hired-in scaffold supplier used for shortage / hire-in requests.
// Leave the email blank until the business nominates the supplier contact.
export const hireSupplier = {
  name: 'TBC — hired-in scaffold supplier',
  contact: '',
  email: '',
  phone: '',
  terms: 'Record the supplier hire minimum, charge-stop rule, return count process and loss terms.',
};

// Accounts recipient for queued operational reports (inspections, safety, off-hire and close-out).
// Reports stay queued in the app until an email transport is connected.
export const reportRecipient = 'TBC — reports recipient email';

// Default commercial rules. null means "not supplied yet" and the quote calculator
// asks for the value on each job instead of guessing. All amounts are AUD excluding GST.
export const pricingRules = {
  labourPerHour: null as number | null,
  transportPerTrip: null as number | null,
  inspectionPerVisit: null as number | null,
  includedHireWeeks: null as number | null,
  minimumHireWeeks: null as number | null,
  billingCycleDays: 7,
  gst: 0.1,
};
