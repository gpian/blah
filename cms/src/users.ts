import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminRemoveUserFromGroupCommand,
  AdminUserGlobalSignOutCommand,
  type CognitoIdentityProviderClient,
  paginateListUsersInGroup,
} from "@aws-sdk/client-cognito-identity-provider";
import { HttpError } from "./model.ts";

export const ROLES = ["admin", "editor"] as const;
export type Role = (typeof ROLES)[number];
export interface User {
  id: string;
  email: string;
  role: Role;
  status: string;
}
export interface Users {
  list(): Promise<User[]>;
  invite(email: string, role: Role): Promise<void>;
  setRole(id: string, role: Role): Promise<void>;
  remove(id: string): Promise<void>;
}

export class CognitoUsers implements Users {
  constructor(
    private client: CognitoIdentityProviderClient,
    private poolId: string,
  ) {}

  async list() {
    const users = new Map<string, User>();
    for (const role of ["editor", "admin"] as const) {
      const pages = paginateListUsersInGroup({ client: this.client }, { UserPoolId: this.poolId, GroupName: role });
      for await (const page of pages) {
        for (const u of page.Users ?? []) {
          const email = u.Attributes?.find((a) => a.Name === "email")?.Value ?? "";
          users.set(u.Username!, { id: u.Username!, email, role, status: u.UserStatus ?? "" });
        }
      }
    }
    return [...users.values()].sort((a, b) => a.email.localeCompare(b.email));
  }

  /** Cognito emails a temporary password. */
  async invite(email: string, role: Role) {
    let username: string;
    try {
      const r = await this.client.send(
        new AdminCreateUserCommand({
          UserPoolId: this.poolId,
          Username: email,
          UserAttributes: [
            { Name: "email", Value: email },
            { Name: "email_verified", Value: "true" }, // needed for password resets
          ],
        }),
      );
      username = r.User!.Username!;
    } catch (e) {
      if ((e as Error).name === "UsernameExistsException") throw new HttpError(409, `${email} already has an account`);
      throw e;
    }
    await this.group(AdminAddUserToGroupCommand, username, role);
  }

  async setRole(id: string, role: Role) {
    await this.group(AdminAddUserToGroupCommand, id, role);
    await this.group(AdminRemoveUserFromGroupCommand, id, role === "admin" ? "editor" : "admin");
    await this.signOut(id);
  }

  async remove(id: string) {
    await this.signOut(id);
    await this.client.send(new AdminDeleteUserCommand({ UserPoolId: this.poolId, Username: id }));
  }

  /** Revokes refresh tokens; the current ID token still works until it expires (15 minutes at most). */
  private signOut(id: string) {
    return this.client.send(new AdminUserGlobalSignOutCommand({ UserPoolId: this.poolId, Username: id }));
  }

  private async group(
    Command: typeof AdminAddUserToGroupCommand | typeof AdminRemoveUserFromGroupCommand,
    id: string,
    role: Role,
  ) {
    await this.client.send(new Command({ UserPoolId: this.poolId, Username: id, GroupName: role }));
  }
}
