export interface GithubUser {
  login: string;
  avatar_url: string;
  html_url: string;
}

export interface GithubLabel {
  name: string;
  color: string;
}

export interface GithubPullRequest {
  id: number;
  number: number;
  title: string;
  html_url: string;
  state: 'open' | 'closed';
  draft: boolean;
  user: GithubUser | null;
  assignees: GithubUser[];
  requested_reviewers: GithubUser[];
  labels: GithubLabel[];
  created_at: string;
  updated_at: string;
  base: { ref: string; repo: { full_name: string } };
  head: { ref: string };
  comments: number;
  review_comments?: number;
  additions?: number;
  deletions?: number;
  changed_files?: number;
}

export type GithubReviewState =
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'COMMENTED'
  | 'DISMISSED'
  | 'PENDING';

export interface GithubReview {
  id: number;
  user: GithubUser | null;
  state: GithubReviewState;
  submitted_at: string | null;
}

export interface OrgRepoSummary {
  full_name: string;
  name: string;
  private: boolean;
  archived: boolean;
  disabled: boolean;
  pushed_at: string;
  description: string | null;
}

export interface RepoPullData {
  repo: string;
  pulls: GithubPullRequest[];
  reviewsByPr: Record<number, GithubReview[]>;
  error?: string;
}

export type PrCategory = 'draft' | 'ready' | 'changes_requested' | 'approved';

export interface CategorizedPr {
  pr: GithubPullRequest;
  reviews: GithubReview[];
  category: PrCategory;
  repo: string;
}
