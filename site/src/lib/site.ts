// Brand and site-wide copy in one place, so a final name is a one-line change.
export const SITE_NAME = 'College Earnings';
export const TAGLINE = 'What every major at every college pays, ranked.';
export const SOURCE = 'U.S. Department of Education College Scorecard';
export const REPO_URL = 'https://github.com/hunterschep/college-earnings';
/** Sales and support address, set at build time. Contact buttons are hidden without it. */
export const CONTACT_EMAIL: string | undefined = import.meta.env.PUBLIC_CONTACT_EMAIL || undefined;

/** Site navigation, shared by the header menus, the mobile menu and the footer. */
export const NAV = {
  product: [
    { href: '/rankings/', label: 'Rankings', text: 'Every major ranked across colleges' },
    { href: '/compare/', label: 'Compare', text: 'Up to four colleges, major by major' },
    { href: '/explore/', label: 'Explore', text: 'Filter all programs by pay and debt' },
  ],
  browse: [
    { href: '/majors/', label: 'Majors', text: 'National earnings for every field' },
    { href: '/schools/', label: 'Colleges', text: 'Earnings by major at each college' },
    { href: '/states/', label: 'States', text: 'Colleges ranked within each state' },
  ],
  solutions: [
    { href: '/for/families/', label: 'Families', text: 'Cost and earnings at your income' },
    { href: '/for/counselors/', label: 'Counselors', text: 'Shortlists and comparisons for students' },
    { href: '/for/institutions/', label: 'Institutions', text: 'Your programs against their peers' },
    { href: '/for/data-teams/', label: 'Data teams', text: 'Program-level outcomes data' },
  ],
  resources: [
    { href: '/docs/', label: 'Docs', text: 'Every metric, defined' },
    { href: '/methodology/', label: 'Methodology', text: 'How rankings are calculated' },
    { href: '/changelog/', label: 'Changelog', text: 'Data releases and product updates' },
    { href: '/security/', label: 'Security and privacy', text: 'What we store and what we never do' },
  ],
} as const;
