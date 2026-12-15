import type { Lang } from '@/i18n/ui';

/**
 * Groups the free-form `tech` tags on projects into a handful of technology
 * types for the projects filter. Tags are specific ("GOLD Shop Operations",
 * "On-behalf-of auth") and most appear once, so filtering on them directly
 * would give a long list of one-project options.
 *
 * Every tag used in projects.json must be listed here: a test fails on an
 * unmapped tag, so a new tag is placed in a group on purpose rather than
 * silently dropping out of the filter.
 */
export const TECH_CATEGORIES = [
  {
    key: 'copilot-studio-agents',
    label: { en: 'Copilot Studio and agents', fr: 'Copilot Studio et agents' },
    tags: [
      'Copilot Studio',
      'Microsoft Copilot Studio',
      'Power Virtual Agents',
      'AI agents',
      'Agent skills',
      'Generative answers',
      'Generative orchestration',
      'Modern orchestration',
      'Multi-agent orchestration',
      'Multi-agent routing',
      'MCP',
      'Evaluations',
      'Prototyping',
      'Custom Web Chat',
      'Adaptive Cards',
      'CLI workflows',
    ],
  },
  {
    key: 'microsoft-365-power-platform',
    label: { en: 'Microsoft 365 and Power Platform', fr: 'Microsoft 365 et Power Platform' },
    tags: [
      'Microsoft Teams',
      'SharePoint',
      'SharePoint retrieval',
      'Multilingual retrieval',
      'Microsoft 365 channels',
      'Power Platform',
    ],
  },
  {
    key: 'azure-ai',
    label: { en: 'Azure and AI services', fr: 'Azure et services d’IA' },
    tags: [
      'Azure',
      'Azure AI',
      'Microsoft Foundry',
      'Azure Communication Services',
      'Application Insights',
      'OpenTelemetry',
    ],
  },
  {
    key: 'governance-security',
    label: { en: 'Governance, security and ALM', fr: 'Gouvernance, sécurité et ALM' },
    tags: ['Governance', 'ALM', 'FinOps', 'DLP', 'Purview and DLP', 'Entra ID', 'On-behalf-of auth', 'Authenticated actions'],
  },
  {
    key: 'business-applications',
    label: { en: 'Business applications and integration', fr: 'Applications métier et intégration' },
    tags: [
      'ServiceNow',
      'Workday',
      'SAP Ariba',
      'Dynamics 365 Customer Service',
      'Dynamics 365 Omnichannel',
      'ERP integration',
      'REST APIs',
    ],
  },
  {
    key: 'retail-supply-chain',
    label: { en: 'Retail and supply chain software', fr: 'Logiciels retail et supply chain' },
    tags: [
      'GOLD',
      'GOLD Central',
      'GOLD Shop Operations',
      'GOLD Warehouse Replenishment',
      'Supply Chain Insights',
      'Supply chain',
      'Retail analytics',
      'Revenue intelligence',
      'Master Data Management',
    ],
  },
  {
    key: 'database-performance',
    label: { en: 'Database and performance engineering', fr: 'Bases de données et performance' },
    tags: ['Oracle', 'Oracle Exadata', 'Oracle tuning', 'Benchmarking', 'PL/SQL', 'ProC', 'Java', 'XML'],
  },
] as const satisfies readonly { key: string; label: Record<Lang, string>; tags: readonly string[] }[];

export type TechCategoryKey = (typeof TECH_CATEGORIES)[number]['key'];

const categoryByTag = new Map<string, TechCategoryKey>(
  TECH_CATEGORIES.flatMap((category) => category.tags.map((tag) => [tag, category.key] as const)),
);

/** The category a tag belongs to, or undefined when it is not mapped. */
export function techCategoryOf(tag: string): TechCategoryKey | undefined {
  return categoryByTag.get(tag);
}

/** The distinct categories a project's tags fall into, in TECH_CATEGORIES order. */
export function techCategoriesOf(tags: readonly string[]): TechCategoryKey[] {
  const found = new Set(tags.map(techCategoryOf).filter((key): key is TechCategoryKey => key !== undefined));
  return TECH_CATEGORIES.map((category) => category.key).filter((key) => found.has(key));
}
