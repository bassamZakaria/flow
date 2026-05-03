/**
 * Live counts powering the QuickFilterBar smart-preset chips on the
 * List + Everything feed. All five counts come back in a single request
 * to keep the chip-bar fast under heavy daily usage.
 */
export interface PresetCountsDto {
  myOpen: number;
  overdue: number;
  inReview: number;
  blocked: number;
  recentlyUpdated: number;
}
