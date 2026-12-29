// Public details from the original deed (pp. 22, 25), the two Form 10AC
// orders dated 24 September 2021 and the FCRA letter dated 13 October 2023.
// Keep copies containing personal, banking and tax identifiers off the site.
const records = {
  registrationNumber: '115/2001-02 · Book IV · 30 July 2001',
  registration12A: 'AY 2022–23 to AY 2026–27',
  approval80G: 'AY 2022–23 to AY 2026–27. Please confirm eligibility for a new donation with the trust.',
  fcraRegistration: '094370020 · Certificate dated 13 October 2023'
};

const descriptions = new Map([
  ['Request a copy of the trust’s registration record.',
    'The original trust deed was registered in Bengaluru on 30 July 2001.'],
  ['Ask for the current income tax registration details.',
    'The Income Tax Department issued the registration order on 24 September 2021.'],
  ['Check the approval period with the trust before claiming a deduction.',
    'The approval order dated 24 September 2021 lists assessment years 2022–23 through 2026–27.'],
  ['Ask the trust about its current status before making a foreign contribution.',
    'The certificate states a five-year term from registration. Contact the trust before making a foreign contribution.']
]);

// Apply defaults to legacy published and draft copies without writing to storage.
// Subsequent owner edits, including intentional removals, take precedence.
export function withTrustRecords(data) {
  if (!data?.profile?.[0] || data.trustRecordsVersion >= 1) return data;
  const profile = {...data.profile[0]};
  for (const [key, value] of Object.entries(records)) {
    if (!profile[key]?.trim()) profile[key] = value;
  }
  const documents = data.documents.map(doc => {
    const description = descriptions.get(doc.description);
    return doc.category === 'Registration' && description && !doc.file
      ? {...doc, description} : doc;
  });
  return {...data, profile: [profile], documents, trustRecordsVersion: 1};
}
