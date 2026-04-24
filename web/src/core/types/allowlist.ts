export type AllowlistResourceType = 'Space' | 'Project' | 'List';

export interface AllowlistDomain {
  uuid: string;
  resourceType: string;
  resourceUuid: string;
  domain: string;
  createdAt: string;
}
