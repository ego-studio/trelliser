import type { ApiKeyScope, MemberRole } from '@trelliser/shared';

export interface AuthUser {
  id: string;
  oidcSub: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  unitSystem: 'metric' | 'imperial';
}

export interface AuthContext {
  user: AuthUser;
  authMethod: 'session' | 'api-key' | 'oidc-jwt';
  scopes: ApiKeyScope[];
  allowedLocationIds: string[] | null; // null means all locations the user is a member of
}

export const ROLE_RANK: Record<MemberRole, number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

export interface AppVariables {
  auth: AuthContext;
}
