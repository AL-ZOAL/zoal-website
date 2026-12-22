export type ContentIssueReason = 'page' | 'product' | 'article';
export type ContentIssueKind = 'not-found' | 'unavailable';

/** A missing page or a temporary load failure shown instead of an empty view. */
export interface ContentIssue {
  reason: ContentIssueReason;
  kind: ContentIssueKind;
}
