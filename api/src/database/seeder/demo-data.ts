import { TaskPriority, WorkspaceRole } from '@/common/enums/domain.enums';

export enum DemoUser {
  Alex = 'alex',
  Priya = 'priya',
  Jordan = 'jordan',
  Sam = 'sam',
  Taylor = 'taylor',
  Chris = 'chris',
}

export enum DemoStage {
  Backlog = 'Backlog',
  Design = 'Design',
  Development = 'Development',
  Review = 'Review',
  Done = 'Done',
}

export enum DemoProject {
  Website = 'WEB',
  Mobile = 'MOB',
  Api = 'API',
}

export const STAGE_STEP: Record<DemoStage, string | null> = {
  [DemoStage.Backlog]: null,
  [DemoStage.Design]: 'Design',
  [DemoStage.Development]: 'Development',
  [DemoStage.Review]: 'PR Review',
  [DemoStage.Done]: 'Deployed',
};

export const STAGE_COLUMN: Record<DemoStage, string> = {
  [DemoStage.Backlog]: 'Backlog',
  [DemoStage.Design]: 'Backlog',
  [DemoStage.Development]: 'In Progress',
  [DemoStage.Review]: 'Review',
  [DemoStage.Done]: 'Done',
};

export const DEMO_WORKSPACE = { name: 'Acme', slug: 'acme', description: 'Demo workspace with fictional data' };

export const DEMO_USERS: Array<{
  key: DemoUser;
  firstName: string;
  lastName: string;
  email: string;
  role: WorkspaceRole;
}> = [
  { key: DemoUser.Alex, firstName: 'Alex', lastName: 'Morgan', email: 'alex@example.com', role: WorkspaceRole.Owner },
  { key: DemoUser.Priya, firstName: 'Priya', lastName: 'Shah', email: 'priya@example.com', role: WorkspaceRole.Admin },
  { key: DemoUser.Jordan, firstName: 'Jordan', lastName: 'Lee', email: 'jordan@example.com', role: WorkspaceRole.Member },
  { key: DemoUser.Sam, firstName: 'Sam', lastName: 'Rivera', email: 'sam@example.com', role: WorkspaceRole.Member },
  { key: DemoUser.Taylor, firstName: 'Taylor', lastName: 'Kim', email: 'taylor@example.com', role: WorkspaceRole.Member },
  { key: DemoUser.Chris, firstName: 'Chris', lastName: 'Novak', email: 'chris@example.com', role: WorkspaceRole.Member },
];

export const DEMO_SPACES = { product: 'Product', engineering: 'Engineering' } as const;

export const DEMO_PROJECTS: Array<{
  key: DemoProject;
  name: string;
  description: string;
  color: string;
  space: string;
}> = [
  { key: DemoProject.Website, name: 'Website Redesign', description: 'Refresh the marketing site and docs.', color: '#8B5CF6', space: DEMO_SPACES.product },
  { key: DemoProject.Mobile, name: 'Mobile App', description: 'Companion app for iOS and Android.', color: '#10B981', space: DEMO_SPACES.product },
  { key: DemoProject.Api, name: 'Platform API', description: 'Public REST API and developer tooling.', color: '#3B82F6', space: DEMO_SPACES.engineering },
];

export const DEMO_SQUAD = {
  name: 'Core Team',
  description: 'Cross-functional squad shipping the roadmap.',
  leadKey: DemoUser.Priya,
  memberKeys: [DemoUser.Jordan, DemoUser.Sam, DemoUser.Taylor, DemoUser.Chris],
};

export type DemoTask = {
  project: DemoProject;
  title: string;
  description: string;
  priority: TaskPriority;
  assignee: DemoUser;
  stage: DemoStage;
  dueInDays: number;
  loggedMinutes?: number;
  comment?: { author: DemoUser; text: string };
};

const P = TaskPriority;
const S = DemoStage;
const U = DemoUser;
const W = DemoProject.Website;
const M = DemoProject.Mobile;
const A = DemoProject.Api;

export const DEMO_TASKS: DemoTask[] = [
  { project: W, title: 'Audit current site navigation', description: '<p>Map every page and flag dead ends.</p>', priority: P.Medium, assignee: U.Taylor, stage: S.Done, dueInDays: -12, loggedMinutes: 180 },
  { project: W, title: 'Define new brand color palette', description: '<p>Accessible palette with dark mode variants.</p>', priority: P.High, assignee: U.Sam, stage: S.Done, dueInDays: -8, loggedMinutes: 240, comment: { author: U.Priya, text: 'Contrast ratios look great, approving.' } },
  { project: W, title: 'Design homepage hero section', description: '<p>Hero with headline, subcopy and primary CTA.</p>', priority: P.High, assignee: U.Sam, stage: S.Review, dueInDays: 2, loggedMinutes: 300, comment: { author: U.Alex, text: 'Can we try a shorter headline?' } },
  { project: W, title: 'Build responsive pricing table', description: '<p>Three tiers, monthly/annual toggle.</p>', priority: P.High, assignee: U.Jordan, stage: S.Development, dueInDays: 4, loggedMinutes: 150 },
  { project: W, title: 'Migrate blog to new CMS', description: '<p>Move 40 posts and preserve URLs with redirects.</p>', priority: P.Medium, assignee: U.Chris, stage: S.Development, dueInDays: 9 },
  { project: W, title: 'Write case study: onboarding revamp', description: '<p>Interview two customers and draft the story.</p>', priority: P.Low, assignee: U.Taylor, stage: S.Design, dueInDays: 14 },
  { project: W, title: 'Set up analytics events', description: '<p>Track CTA clicks and scroll depth.</p>', priority: P.Medium, assignee: U.Jordan, stage: S.Backlog, dueInDays: 10 },
  { project: W, title: 'Fix footer layout on tablets', description: '<p>Links overlap between 768px and 900px.</p>', priority: P.Urgent, assignee: U.Chris, stage: S.Development, dueInDays: -1, loggedMinutes: 45 },
  { project: W, title: 'Add cookie consent banner', description: '<p>Respect regional consent rules.</p>', priority: P.Medium, assignee: U.Jordan, stage: S.Backlog, dueInDays: 20 },
  { project: W, title: 'Optimize hero image loading', description: '<p>Serve AVIF with responsive sizes.</p>', priority: P.Low, assignee: U.Chris, stage: S.Done, dueInDays: -3, loggedMinutes: 90 },
  { project: W, title: 'Update documentation landing page', description: '<p>Group guides by persona.</p>', priority: P.Low, assignee: U.Taylor, stage: S.Backlog, dueInDays: 25 },
  { project: W, title: 'Accessibility pass on forms', description: '<p>Labels, focus order and error messaging.</p>', priority: P.High, assignee: U.Sam, stage: S.Review, dueInDays: 5, comment: { author: U.Jordan, text: 'Found two unlabeled inputs, fixed in the branch.' } },

  { project: M, title: 'Set up push notification service', description: '<p>Provider integration and device token storage.</p>', priority: P.High, assignee: U.Chris, stage: S.Done, dueInDays: -6, loggedMinutes: 360 },
  { project: M, title: 'Design onboarding flow', description: '<p>Three screens: welcome, permissions, first task.</p>', priority: P.High, assignee: U.Sam, stage: S.Review, dueInDays: 1, loggedMinutes: 270, comment: { author: U.Alex, text: 'Love the illustrations. Skip button should be more visible.' } },
  { project: M, title: 'Implement offline task list', description: '<p>Cache tasks locally and sync on reconnect.</p>', priority: P.Urgent, assignee: U.Jordan, stage: S.Development, dueInDays: 3, loggedMinutes: 420 },
  { project: M, title: 'Biometric login', description: '<p>Face ID and fingerprint support.</p>', priority: P.Medium, assignee: U.Chris, stage: S.Development, dueInDays: 8 },
  { project: M, title: 'Dark mode support', description: '<p>Follow system theme with manual override.</p>', priority: P.Medium, assignee: U.Sam, stage: S.Design, dueInDays: 12 },
  { project: M, title: 'App store listing copy', description: '<p>Screenshots, description and keywords.</p>', priority: P.Low, assignee: U.Taylor, stage: S.Backlog, dueInDays: 21 },
  { project: M, title: 'Crash reporting integration', description: '<p>Capture crashes with release tagging.</p>', priority: P.High, assignee: U.Chris, stage: S.Done, dueInDays: -10, loggedMinutes: 120 },
  { project: M, title: 'Fix keyboard overlap on login', description: '<p>Inputs hidden on small Android devices.</p>', priority: P.Urgent, assignee: U.Jordan, stage: S.Review, dueInDays: 0, loggedMinutes: 60 },
  { project: M, title: 'Widget for today view', description: '<p>Home screen widget listing due tasks.</p>', priority: P.Low, assignee: U.Sam, stage: S.Backlog, dueInDays: 30 },
  { project: M, title: 'Beta tester feedback triage', description: '<p>Group the first 50 feedback items by theme.</p>', priority: P.Medium, assignee: U.Taylor, stage: S.Development, dueInDays: 6, comment: { author: U.Priya, text: 'Top theme so far is sync speed.' } },
  { project: M, title: 'Localization scaffolding', description: '<p>Extract strings and add RTL layout checks.</p>', priority: P.Medium, assignee: U.Chris, stage: S.Backlog, dueInDays: 28 },
  { project: M, title: 'Reduce cold start time', description: '<p>Target under two seconds on mid-range devices.</p>', priority: P.High, assignee: U.Jordan, stage: S.Design, dueInDays: 15 },

  { project: A, title: 'Define API versioning strategy', description: '<p>Header vs path versioning decision record.</p>', priority: P.High, assignee: U.Priya, stage: S.Done, dueInDays: -14, loggedMinutes: 150, comment: { author: U.Alex, text: 'Path versioning it is. Please document the deprecation policy.' } },
  { project: A, title: 'Rate limiting middleware', description: '<p>Per-token limits with clear 429 responses.</p>', priority: P.Urgent, assignee: U.Jordan, stage: S.Review, dueInDays: 1, loggedMinutes: 330 },
  { project: A, title: 'Webhook delivery retries', description: '<p>Exponential backoff with dead-letter queue.</p>', priority: P.High, assignee: U.Chris, stage: S.Development, dueInDays: 7, loggedMinutes: 200 },
  { project: A, title: 'OpenAPI spec cleanup', description: '<p>Fix missing examples and error schemas.</p>', priority: P.Medium, assignee: U.Taylor, stage: S.Development, dueInDays: 5 },
  { project: A, title: 'Add cursor pagination', description: '<p>Replace offset pagination on list endpoints.</p>', priority: P.High, assignee: U.Jordan, stage: S.Design, dueInDays: 11 },
  { project: A, title: 'API key rotation flow', description: '<p>Allow overlapping keys during rotation.</p>', priority: P.Medium, assignee: U.Priya, stage: S.Backlog, dueInDays: 18 },
  { project: A, title: 'Developer portal quickstart', description: '<p>Five-minute guide with copy-paste samples.</p>', priority: P.Medium, assignee: U.Taylor, stage: S.Review, dueInDays: 3, comment: { author: U.Sam, text: 'Quickstart reads well. Add a curl example for auth.' } },
  { project: A, title: 'Load test the search endpoint', description: '<p>Baseline p95 under 300ms at 500 rps.</p>', priority: P.High, assignee: U.Chris, stage: S.Backlog, dueInDays: 9 },
  { project: A, title: 'Structured request logging', description: '<p>Correlation ids across services.</p>', priority: P.Low, assignee: U.Jordan, stage: S.Done, dueInDays: -5, loggedMinutes: 100 },
  { project: A, title: 'Fix 500 on empty filter payload', description: '<p>Return 400 with a helpful message.</p>', priority: P.Urgent, assignee: U.Chris, stage: S.Done, dueInDays: -2, loggedMinutes: 40 },
  { project: A, title: 'SDK generation pipeline', description: '<p>Generate TypeScript and Python clients from the spec.</p>', priority: P.Medium, assignee: U.Priya, stage: S.Backlog, dueInDays: 35 },
  { project: A, title: 'Idempotency keys for POST endpoints', description: '<p>Store and replay responses for 24 hours.</p>', priority: P.High, assignee: U.Jordan, stage: S.Development, dueInDays: -2, loggedMinutes: 210 },
  { project: A, title: 'Audit log export', description: '<p>CSV export for compliance reviews.</p>', priority: P.None, assignee: U.Taylor, stage: S.Backlog, dueInDays: 40 },
];
