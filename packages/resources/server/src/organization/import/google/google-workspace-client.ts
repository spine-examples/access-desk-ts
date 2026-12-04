/*
 * Copyright 2026 CodeMatters, Lda.
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions
 * and limitations under the License.
 */

import ky, { HTTPError, NetworkError, type KyInstance } from "ky";
import PQueue from "p-queue";
import { create } from "@bufbuild/protobuf";
import { EmailAddressSchema, type EmailAddress } from "@spine-event-engine/proto";
import {
  GoogleWorkspace_GroupMember_Role,
  GoogleWorkspace_GroupMember_Type,
  GoogleWorkspace_GroupMemberSchema,
  GoogleWorkspace_GroupSchema,
  GoogleWorkspace_SharedDriveMember_Role,
  GoogleWorkspace_SharedDriveMember_Type,
  GoogleWorkspace_SharedDriveMemberSchema,
  GoogleWorkspace_SharedDriveSchema,
  GoogleWorkspace_UserSchema,
  GoogleWorkspaceReadingFailure,
  GoogleWorkspaceSchema,
  type GoogleWorkspace,
  type GoogleWorkspace_Group,
  type GoogleWorkspace_GroupMember,
  type GoogleWorkspace_SharedDrive,
  type GoogleWorkspace_SharedDriveMember,
} from "@access-desk/resources-model/generated/accessdesk/resources/google_workspace_pb.js";

/** A client of Google Workspace. */
export interface GoogleWorkspaceClient {
  /**
   * Reads an organization's data from Google Workspace.
   *
   * @param accessToken The access token Google issued to the organization
   *   administrator.
   * @returns The organization's data in Google Workspace.
   * @throws GoogleWorkspaceReadingError if the data could not be read.
   */
  read(accessToken: string): Promise<GoogleWorkspace>;
}

/** A failure to read an organization's data from Google Workspace. */
export class GoogleWorkspaceReadingError extends Error {
  /** The reason the data could not be read. */
  readonly reason: GoogleWorkspaceReadingFailure;

  /**
   * @param reason The reason the data could not be read.
   */
  constructor(reason: GoogleWorkspaceReadingFailure) {
    super(
      `Reading the organization's data from Google Workspace failed: ${GoogleWorkspaceReadingFailure[reason]}.`,
    );
    this.name = "GoogleWorkspaceReadingError";
    this.reason = reason;
  }
}

/** A function that sends a request and resolves with its answer. */
export type Fetch = (request: Request, init?: RequestInit) => Promise<Response>;

/** The options of the client of Google Workspace that reads at Google. */
export interface RemoteGoogleWorkspaceClientOptions {
  /** Sends the requests to Google. The global `fetch` when left out. */
  readonly fetch?: Fetch;
  /** The longest a reading takes, in milliseconds. */
  readonly readingMs?: number;
}

/**
 * A client of Google Workspace that reads at Google itself, through its Admin
 * SDK Directory API and Drive API.
 */
export class RemoteGoogleWorkspaceClient implements GoogleWorkspaceClient {
  /**
   * The longest an import waits for an organization's data to be read, in
   * milliseconds.
   */
  static readonly #longestReadingMs = 25_000;

  /** Sends the requests. */
  readonly #fetch: Fetch;
  /** The longest a reading takes, in milliseconds. */
  readonly #readingMs: number;

  constructor(options: RemoteGoogleWorkspaceClientOptions = {}) {
    this.#fetch = options.fetch ?? fetch;
    this.#readingMs = options.readingMs ?? RemoteGoogleWorkspaceClient.#longestReadingMs;
  }

  /**
   * Reads an organization's data from Google Workspace.
   *
   * @param accessToken The access token Google issued to the organization
   *   administrator.
   * @returns The organization's data in Google Workspace.
   * @throws GoogleWorkspaceReadingError if the data could not be read.
   */
  async read(accessToken: string): Promise<GoogleWorkspace> {
    const tooLong = AbortSignal.timeout(this.#readingMs);
    const over = new AbortController();
    const signal = AbortSignal.any([tooLong, over.signal]);
    try {
      return await new WorkspaceReading(accessToken, signal, this.#fetch).read();
    } catch (error) {
      const failure = tooLong.aborted
        ? GoogleWorkspaceReadingFailure.TOO_LONG
        : this.#failureOf(error);
      if (failure !== undefined) {
        throw new GoogleWorkspaceReadingError(failure);
      }
      throw error;
    } finally {
      over.abort();
    }
  }

  /** Finds the reason a reading failed. */
  #failureOf(error: unknown): GoogleWorkspaceReadingFailure | undefined {
    if (error instanceof NetworkError) {
      return GoogleWorkspaceReadingFailure.GOOGLE_UNAVAILABLE;
    }
    if (error instanceof SyntaxError) {
      return GoogleWorkspaceReadingFailure.UNEXPECTED_ANSWER;
    }
    if (!(error instanceof HTTPError)) {
      return undefined;
    }
    const { status } = error.response;
    if (status === 401) {
      return GoogleWorkspaceReadingFailure.AUTHORIZATION_ENDED;
    }
    if (status === 403) {
      return rateLimited(error)
        ? GoogleWorkspaceReadingFailure.GOOGLE_UNAVAILABLE
        : GoogleWorkspaceReadingFailure.NOT_PERMITTED;
    }
    if (status === 408 || status === 429 || status >= 500) {
      return GoogleWorkspaceReadingFailure.GOOGLE_UNAVAILABLE;
    }
    return GoogleWorkspaceReadingFailure.UNEXPECTED_ANSWER;
  }
}

/** One reading of an organization's data from Google Workspace. */
class WorkspaceReading {
  /** The most requests to Google in a second. */
  static readonly #requestsPerSecond = 20;

  /** The most times a request is sent again after Google failed to answer it. */
  static readonly #retries = 3;

  /** The delay before the first retry, doubled before each next one, in milliseconds. */
  static readonly #firstRetryDelayMs = 250;

  /** The address of the Admin SDK Directory API, which lists users, groups, and their members. */
  static readonly #directory = "https://admin.googleapis.com";

  /** The address of the Drive API, which lists shared drives and their members. */
  static readonly #drive = "https://www.googleapis.com";

  /** The kinds of members of a group. */
  static readonly #groupMemberTypes = new Map([
    ["USER", GoogleWorkspace_GroupMember_Type.USER],
    ["GROUP", GoogleWorkspace_GroupMember_Type.GROUP],
    ["CUSTOMER", GoogleWorkspace_GroupMember_Type.CUSTOMER],
  ]);

  /** The roles of members of a group. */
  static readonly #groupMemberRoles = new Map([
    ["MEMBER", GoogleWorkspace_GroupMember_Role.MEMBER],
    ["MANAGER", GoogleWorkspace_GroupMember_Role.MANAGER],
    ["OWNER", GoogleWorkspace_GroupMember_Role.OWNER],
  ]);

  /** The kinds of members of a shared drive. */
  static readonly #driveMemberTypes = new Map([
    ["user", GoogleWorkspace_SharedDriveMember_Type.USER],
    ["group", GoogleWorkspace_SharedDriveMember_Type.GROUP],
    ["domain", GoogleWorkspace_SharedDriveMember_Type.DOMAIN],
    ["anyone", GoogleWorkspace_SharedDriveMember_Type.ANYONE],
  ]);

  /** The roles of members of a shared drive. */
  static readonly #driveMemberRoles = new Map([
    ["reader", GoogleWorkspace_SharedDriveMember_Role.READER],
    ["commenter", GoogleWorkspace_SharedDriveMember_Role.COMMENTER],
    ["writer", GoogleWorkspace_SharedDriveMember_Role.WRITER],
    ["fileOrganizer", GoogleWorkspace_SharedDriveMember_Role.FILE_ORGANIZER],
    ["organizer", GoogleWorkspace_SharedDriveMember_Role.ORGANIZER],
  ]);

  /**
   * The client of Google's APIs, which sends every request with the access
   * token, and again after Google failed to answer it.
   */
  readonly #api: KyInstance;
  /** The requests waiting their turn. */
  readonly #queue = new PQueue({
    intervalCap: WorkspaceReading.#requestsPerSecond,
    interval: 1_000,
  });
  /** The signal that ends the requests once the reading takes too long, or is over. */
  readonly #signal: AbortSignal;

  constructor(accessToken: string, signal: AbortSignal, fetch: Fetch) {
    this.#signal = signal;
    this.#api = ky.create({
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
      fetch,
      signal,
      timeout: false,
      retry: {
        limit: WorkspaceReading.#retries,
        delay: (attempt) => WorkspaceReading.#firstRetryDelayMs * 2 ** (attempt - 1),
        shouldRetry: ({ error }) => (rateLimited(error) ? true : undefined),
      },
    });
  }

  /**
   * Reads the data of the organization whose administrator granted the access.
   *
   * 1. Lists the users and the groups.
   * 2. Lists the members of every group, those of nested groups included.
   * 3. Lists the shared drives, and the members of every drive, as the
   *    administrator of the Workspace sees them.
   *
   * A group or a shared drive that is gone by the time its members are listed
   * is left out.
   */
  async read(): Promise<GoogleWorkspace> {
    const [users, groups] = await Promise.all([
      this.#all(
        this.#address(WorkspaceReading.#directory, "/admin/directory/v1/users", {
          customer: "my_customer",
          projection: "basic",
          maxResults: "500",
          fields: "nextPageToken,users(primaryEmail,suspended,archived,isAdmin,aliases)",
        }),
        "users",
      ),
      this.#all(
        this.#address(WorkspaceReading.#directory, "/admin/directory/v1/groups", {
          customer: "my_customer",
          maxResults: "200",
          fields: "nextPageToken,groups(email,name,description)",
        }),
        "groups",
      ),
    ]);
    const listedGroups: GoogleWorkspace_Group[] = groups.flatMap((group) => {
      const emailAddress = this.#emailAddressOf(group.email);
      return emailAddress === undefined
        ? []
        : [
            create(GoogleWorkspace_GroupSchema, {
              emailAddress,
              name: this.#text(group.name),
              description: this.#text(group.description),
            }),
          ];
    });
    const [groupsWithMembers, drives] = await Promise.all([
      Promise.all(
        listedGroups.map(async (group) => ({
          group,
          members:
            group.emailAddress === undefined ? [] : await this.#membersOf(group.emailAddress),
        })),
      ),
      this.#drives(),
    ]);
    const presentGroups = groupsWithMembers.filter(({ members }) => members !== undefined);
    return create(GoogleWorkspaceSchema, {
      user: users.flatMap((user) => {
        const emailAddress = this.#emailAddressOf(user.primaryEmail);
        const aliases: unknown[] = Array.isArray(user.aliases) ? user.aliases : [];
        return emailAddress === undefined
          ? []
          : [
              create(GoogleWorkspace_UserSchema, {
                emailAddress,
                alias: aliases.flatMap((alias) => this.#emailAddressOf(alias) ?? []),
                suspended: user.suspended === true,
                archived: user.archived === true,
                superAdmin: user.isAdmin === true,
              }),
            ];
      }),
      group: presentGroups.map(({ group }) => group),
      groupMember: presentGroups.flatMap(({ members }) => members ?? []),
      sharedDrive: drives.sharedDrive,
      sharedDriveMember: drives.sharedDriveMember,
    });
  }

  /**
   * Reads the members of a group, those of the groups in it included, or
   * nothing for a group that is gone.
   */
  async #membersOf(group: EmailAddress): Promise<GoogleWorkspace_GroupMember[] | undefined> {
    const path = `/admin/directory/v1/groups/${encodeURIComponent(group.value)}/members`;
    const members = await this.#unlessGone(
      this.#all(
        this.#address(WorkspaceReading.#directory, path, {
          includeDerivedMembership: "true",
          maxResults: "200",
          fields: "nextPageToken,members(email,role,type)",
        }),
        "members",
      ),
    );
    if (members === undefined) {
      return undefined;
    }
    return members.map((member) =>
      create(GoogleWorkspace_GroupMemberSchema, {
        group,
        emailAddress: this.#emailAddressOf(member.email),
        type:
          WorkspaceReading.#groupMemberTypes.get(this.#text(member.type).trim().toUpperCase()) ??
          GoogleWorkspace_GroupMember_Type.T_UNSPECIFIED,
        role:
          WorkspaceReading.#groupMemberRoles.get(this.#text(member.role).trim().toUpperCase()) ??
          GoogleWorkspace_GroupMember_Role.R_UNSPECIFIED,
      }),
    );
  }

  /**
   * Waits for the list of something Google listed a moment ago, or for nothing
   * when it is gone since.
   */
  async #unlessGone<Listed>(listing: Promise<Listed>): Promise<Listed | undefined> {
    try {
      return await listing;
    } catch (error) {
      if (error instanceof HTTPError && error.response.status === 404) {
        return undefined;
      }
      throw error;
    }
  }

  /** Reads the shared drives of the Workspace and their members, as its administrator sees them. */
  async #drives(): Promise<{
    readonly sharedDrive: GoogleWorkspace_SharedDrive[];
    readonly sharedDriveMember: GoogleWorkspace_SharedDriveMember[];
  }> {
    const drives = await this.#all(
      this.#address(WorkspaceReading.#drive, "/drive/v3/drives", {
        useDomainAdminAccess: "true",
        pageSize: "100",
        fields: "nextPageToken,drives(id,name)",
      }),
      "drives",
    );
    const sharedDrive = drives.flatMap((drive) => {
      const id = this.#text(drive.id).trim();
      return id === ""
        ? []
        : [
            create(GoogleWorkspace_SharedDriveSchema, {
              id: { value: id },
              name: this.#text(drive.name),
            }),
          ];
    });
    const members = await Promise.all(
      sharedDrive.map(async ({ id }) => {
        const permissions = await this.#unlessGone(
          this.#all(
            this.#address(
              WorkspaceReading.#drive,
              `/drive/v3/files/${encodeURIComponent(id?.value ?? "")}/permissions`,
              {
                supportsAllDrives: "true",
                useDomainAdminAccess: "true",
                pageSize: "100",
                fields: "nextPageToken,permissions(emailAddress,type,role,deleted)",
              },
            ),
            "permissions",
          ),
        );
        if (permissions === undefined) {
          return undefined;
        }
        return permissions
          .filter((permission) => permission.deleted !== true)
          .map((permission) =>
            create(GoogleWorkspace_SharedDriveMemberSchema, {
              drive: id,
              emailAddress: this.#emailAddressOf(permission.emailAddress),
              type:
                WorkspaceReading.#driveMemberTypes.get(this.#text(permission.type).trim()) ??
                GoogleWorkspace_SharedDriveMember_Type.T_UNSPECIFIED,
              role:
                WorkspaceReading.#driveMemberRoles.get(this.#text(permission.role).trim()) ??
                GoogleWorkspace_SharedDriveMember_Role.R_UNSPECIFIED,
            }),
          );
      }),
    );
    return {
      sharedDrive: sharedDrive.filter((_drive, index) => members[index] !== undefined),
      sharedDriveMember: members.flatMap((drive) => drive ?? []),
    };
  }

  /** Builds the address of a request. */
  #address(origin: string, path: string, parameters: Record<string, string>): URL {
    const built = new URL(path, origin);
    for (const [name, value] of Object.entries(parameters)) {
      built.searchParams.set(name, value);
    }
    return built;
  }

  /** Reads a value of Google's JSON as text, empty when it is not text. */
  #text(value: unknown): string {
    return typeof value === "string" ? value : "";
  }

  /** Reads an email address Google gave, trimmed and in lower case. */
  #emailAddressOf(value: unknown): EmailAddress | undefined {
    const address = this.#text(value).trim().toLowerCase();
    return address === "" ? undefined : create(EmailAddressSchema, { value: address });
  }

  /** Gets every page of a list, each asked with the token of the next. */
  async #all(address: URL, items: string): Promise<Record<string, unknown>[]> {
    const listed: Record<string, unknown>[] = [];
    let next: unknown;
    do {
      const page = new URL(address);
      if (typeof next === "string") {
        page.searchParams.set("pageToken", next);
      }
      const answer = await this.#queue.add(
        () => this.#api.get(page).json<Record<string, unknown>>(),
        { signal: this.#signal },
      );
      const found = answer[items];
      if (Array.isArray(found)) {
        listed.push(...(found as Record<string, unknown>[]));
      }
      next = answer.nextPageToken;
    } while (typeof next === "string" && next !== "");
    return listed;
  }
}

/** The reasons Google gives for a request it refuses because of a limit on how often it is asked. */
const RATE_LIMIT_REASONS: ReadonlySet<string> = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "quotaExceeded",
  "RATE_LIMIT_EXCEEDED",
]);

/** Whether Google refused a request because it was asked too often. */
function rateLimited(error: unknown): boolean {
  if (!(error instanceof HTTPError) || error.response.status !== 403) {
    return false;
  }
  const data: unknown = error.data;
  const failure: unknown =
    typeof data === "object" && data !== null ? (data as { error?: unknown }).error : undefined;
  if (typeof failure !== "object" || failure === null) {
    return false;
  }
  const { errors, details } = failure as { errors?: unknown; details?: unknown };
  return [errors, details].some(
    (listed) =>
      Array.isArray(listed) &&
      listed.some(
        (item: unknown) =>
          typeof item === "object" &&
          item !== null &&
          RATE_LIMIT_REASONS.has(String((item as { reason?: unknown }).reason)),
      ),
  );
}
