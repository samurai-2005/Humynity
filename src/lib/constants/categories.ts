export interface WorkArea {
  slug: string;
  /** Must exactly equal a `workers.categories` value: dispatch only considers exact category matches. */
  label: string;
  description: string;
  accent: "cyan" | "yellow" | "magenta";
}

/** The 11 categories specialists can register for on /worker/onboarding. */
export const WORK_AREAS: WorkArea[] = [
  { slug: "code-review", label: "Code Review", accent: "cyan", description: "Security audits, PR reviews, refactoring, and performance tuning." },
  { slug: "design", label: "Design", accent: "yellow", description: "UI polish, Figma systems, mobile wireframes, and vector iconography." },
  { slug: "data-analytics", label: "Data & Analytics", accent: "cyan", description: "SQL pipelines, ML models, dashboard design, and ETL automation." },
  { slug: "content-copy", label: "Content & Copy", accent: "magenta", description: "Landing copy, technical writing, SEO articles, and email sequences." },
  { slug: "marketing", label: "Marketing", accent: "yellow", description: "Paid ad strategy, SEO audits, lifecycle email flows, and growth roadmaps." },
  { slug: "finance", label: "Finance", accent: "magenta", description: "3-statement models, bookkeeping reconciliation, cap tables, and unit economics." },
  { slug: "legal", label: "Legal", accent: "magenta", description: "Commercial contracts, SaaS terms, NDAs, and IP assignment reviews." },
  { slug: "strategy-research", label: "Strategy & Research", accent: "yellow", description: "Competitor matrices, GTM launch plans, market sizing, and pitch narratives." },
  { slug: "tech-architecture", label: "Tech / Architecture", accent: "cyan", description: "Cloud infra, Docker, CI/CD, database schema design, and microservices." },
  { slug: "branding", label: "Branding", accent: "yellow", description: "Brand guidelines, positioning strategy, naming, and visual identity." },
  { slug: "excel-spreadsheets", label: "Excel / Spreadsheets", accent: "cyan", description: "Complex formulas, VBA macros, Google Sheets dashboards, and cleanup." },
];

/** Accepts either a slug ("code-review") or a label ("Code Review"). */
export function findWorkArea(value?: string | null): WorkArea | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return undefined;
  return WORK_AREAS.find(
    (area) => area.slug === normalized || area.label.toLowerCase() === normalized
  );
}

export function getCreateTaskHref(area?: WorkArea): string {
  return area
    ? `/client/post-job/create?category=${encodeURIComponent(area.label)}`
    : "/client/post-job/create";
}
