// Only these four cropped public extracts are bundled with the website.
const period = 'AY 2022–23 to AY 2026–27';
const records = {
  registrationNumber: '115/2001-02 · Book IV · 30 July 2001',
  registration12A: period,
  approval80G: period,
  fcraRegistration: '094370020 · 13 October 2023'
};

const extracts = new Map([
  ['Trust registration certificate', {
    file: '/records/trust-deed.pdf', description: 'Trust deed extract · 30 July 2001',
    previous: ['Request a copy of the trust’s registration record.',
      'The original trust deed was registered in Bengaluru on 30 July 2001.']
  }],
  ['12A / 12AB certificate', {
    file: '/records/section-12a.pdf', description: 'Form 10AC extract · 24 September 2021',
    previous: ['Ask for the current income tax registration details.',
      'The Income Tax Department issued the registration order on 24 September 2021.']
  }],
  ['80G certificate', {
    file: '/records/section-80g.pdf', description: 'Form 10AC extract · 24 September 2021',
    previous: ['Check the approval period with the trust before claiming a deduction.',
      'The approval order dated 24 September 2021 lists assessment years 2022–23 through 2026–27.']
  }],
  ['FCRA status', {
    file: '/records/fcra.pdf', description: 'Registration letter extract · 13 October 2023',
    previous: ['Ask the trust about its current status before making a foreign contribution.',
      'The certificate states a five-year term from registration. Contact the trust before making a foreign contribution.']
  }]
]);

const paths = new Set([...extracts.values()].map(item => item.file));
export const isPublicRecord = path => paths.has(path);

// Apply once on read. Retain owner changes, including cleared fields.
export function withTrustRecords(data) {
  if (!data?.profile?.[0] || data.trustRecordsVersion >= 2) return data;
  const profile = {...data.profile[0]};
  if (!data.trustRecordsVersion) {
    for (const [key, value] of Object.entries(records)) {
      if (!profile[key]?.trim()) profile[key] = value;
    }
  }
  if (profile.approval80G === period + '. Please confirm eligibility for a new donation with the trust.') {
    profile.approval80G = period;
  }
  if (profile.fcraRegistration === '094370020 · Certificate dated 13 October 2023') {
    profile.fcraRegistration = records.fcraRegistration;
  }
  const documents = data.documents.map(doc => {
    const item = extracts.get(doc.title);
    if (!item || doc.category !== 'Registration' || doc.file || !item.previous.includes(doc.description)) return doc;
    return {...doc, file: item.file, description: item.description};
  });
  return {...data, profile: [profile], documents, trustRecordsVersion: 2};
}
