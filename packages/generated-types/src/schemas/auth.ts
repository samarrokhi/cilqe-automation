/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export type Role = "admin" | "operator" | "viewer";

export interface UserProfileDto {
  id: string;
  email: string;
  displayName: string;
  /**
   * @minItems 1
   */
  roles: [Role, ...Role[]];
  slackUserId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserRequest {
  email: string;
  displayName: string;
  password: string;
  /**
   * @minItems 1
   */
  roles: [Role, ...Role[]];
  slackUserId?: string | null;
}

export interface UpdateUserRolesRequest {
  /**
   * @minItems 1
   */
  roles: [Role, ...Role[]];
  isActive?: boolean;
}

export interface LinkSlackUserRequest {
  slackUserId: string | null;
}

export interface InternalTokenResponse {
  token: string;
  expiresAt: string;
}
