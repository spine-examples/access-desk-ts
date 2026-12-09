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

import { admin, type admin_directory_v1 } from "@googleapis/admin";
import { drive, type drive_v3 } from "@googleapis/drive";
import { GaxiosError } from "gaxios";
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

/** The options of the client of Google Workspace that reads at Google. */
export interface RemoteGoogleWorkspaceClientOptions {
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

  /** The longest a reading takes, in milliseconds. */
  readonly #readingMs: number;

  constructor(options: RemoteGoogleWorkspaceClientOptions = {}) {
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
      return await new WorkspaceReading(accessToken, signal).read();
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
    if (error instanceof GoogleWorkspaceReadingError) {
      return error.reason;
    }
    if (!(error instanceof GaxiosError)) {
      return undefined;
    }
    if (unavailable(error)) {
      return GoogleWorkspaceReadingFailure.GOOGLE_UNAVAILABLE;
    }
    switch (error.response?.status) {
      case 401:
        return GoogleWorkspaceReadingFailure.AUTHORIZATION_ENDED;
      case 403:
        return GoogleWorkspaceReadingFailure.NOT_PERMITTED;
      default:
        return GoogleWorkspaceReadingFailure.UNEXPECTED_ANSWER;
    }
  }
}

/** One reading of an organization's data from Google Workspace. */
class WorkspaceReading {
  /** The most requests to Google in a second. */
  static readonly #requestsPerSecond = 20;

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

  /** The Admin SDK Directory API, which lists users, groups, and their members. */
  readonly #directory: admin_directory_v1.Admin;
  /** The Drive API, which lists shared drives and their members. */
  readonly #drive: drive_v3.Drive;
  /** The requests waiting their turn. */
  readonly #queue = new PQueue({
    intervalCap: WorkspaceReading.#requestsPerSecond,
    interval: 1_000,
  });
  /** The signal that ends the requests once the reading takes too long, or is over. */
  readonly #signal: AbortSignal;

  constructor(accessToken: string, signal: AbortSignal) {
    this.#signal = signal;
    // Each request carries the access token, and is sent again after Google
    // failed to answer it.
    const options = {
      headers: { authorization: `Bearer ${accessToken}` },
      // The client of Google's APIs sends through node-fetch unless told
      // otherwise. Node's own fetch is read at each request.
      fetchImplementation: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
      signal,
      retryConfig: { shouldRetry: (error: unknown) => worthAskingAgain(error, signal) },
    };
    this.#directory = admin({ version: "directory_v1", ...options });
    this.#drive = drive({ version: "v3", ...options });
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
        (page) =>
          this.#directory.users.list({
            customer: "my_customer",
            projection: "basic",
            maxResults: 500,
            fields: "nextPageToken,users(primaryEmail,suspended,archived,isAdmin,aliases)",
            ...page,
          }),
        (listed) => listed.users,
      ),
      this.#all(
        (page) =>
          this.#directory.groups.list({
            customer: "my_customer",
            maxResults: 200,
            fields: "nextPageToken,groups(email,name,description)",
            ...page,
          }),
        (listed) => listed.groups,
      ),
    ]);
    const listedGroups: GoogleWorkspace_Group[] = groups.flatMap((group) => {
      const emailAddress = this.#emailAddressOf(group.email);
      return emailAddress === undefined
        ? []
        : [
            create(GoogleWorkspace_GroupSchema, {
              emailAddress,
              name: group.name ?? "",
              description: group.description ?? "",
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
        return emailAddress === undefined
          ? []
          : [
              create(GoogleWorkspace_UserSchema, {
                emailAddress,
                alias: (user.aliases ?? []).flatMap((alias) => this.#emailAddressOf(alias) ?? []),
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
    const members = await this.#unlessGone(
      this.#all(
        (page) =>
          this.#directory.members.list({
            groupKey: group.value,
            includeDerivedMembership: true,
            maxResults: 200,
            fields: "nextPageToken,members(email,role,type)",
            ...page,
          }),
        (listed) => listed.members,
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
          WorkspaceReading.#groupMemberTypes.get((member.type ?? "").trim().toUpperCase()) ??
          GoogleWorkspace_GroupMember_Type.T_UNSPECIFIED,
        role:
          WorkspaceReading.#groupMemberRoles.get((member.role ?? "").trim().toUpperCase()) ??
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
      if (error instanceof GaxiosError && error.response?.status === 404) {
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
      (page) =>
        this.#drive.drives.list({
          useDomainAdminAccess: true,
          pageSize: 100,
          fields: "nextPageToken,drives(id,name)",
          ...page,
        }),
      (listed) => listed.drives,
    );
    const sharedDrive = drives.flatMap((drive) => {
      const id = (drive.id ?? "").trim();
      return id === ""
        ? []
        : [
            create(GoogleWorkspace_SharedDriveSchema, {
              id: { value: id },
              name: drive.name ?? "",
            }),
          ];
    });
    const members = await Promise.all(
      sharedDrive.map(async ({ id }) => {
        const permissions = await this.#unlessGone(
          this.#all(
            (page) =>
              this.#drive.permissions.list({
                fileId: id?.value ?? "",
                supportsAllDrives: true,
                useDomainAdminAccess: true,
                pageSize: 100,
                fields: "nextPageToken,permissions(emailAddress,type,role,deleted)",
                ...page,
              }),
            (listed) => listed.permissions,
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
                WorkspaceReading.#driveMemberTypes.get((permission.type ?? "").trim()) ??
                GoogleWorkspace_SharedDriveMember_Type.T_UNSPECIFIED,
              role:
                WorkspaceReading.#driveMemberRoles.get((permission.role ?? "").trim()) ??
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

  /** Reads an email address Google gave, trimmed and in lower case. */
  #emailAddressOf(value: string | null | undefined): EmailAddress | undefined {
    const address = (value ?? "").trim().toLowerCase();
    return address === "" ? undefined : create(EmailAddressSchema, { value: address });
  }

  /**
   * Gets every page of a list, each asked with the token of the next.
   *
   * The first page is asked without a token.
   */
  async #all<Page extends { nextPageToken?: string | null }, Item>(
    list: (page: { pageToken?: string }) => Promise<{ data: Page }>,
    items: (page: Page) => Item[] | null | undefined,
  ): Promise<Item[]> {
    const listed: Item[] = [];
    let next: string | undefined;
    do {
      const page = next === undefined ? {} : { pageToken: next };
      const { data } = await this.#queue.add(() => list(page), { signal: this.#signal });
      const answer: unknown = data;
      if (typeof answer !== "object" || answer === null) {
        throw new GoogleWorkspaceReadingError(GoogleWorkspaceReadingFailure.UNEXPECTED_ANSWER);
      }
      const found = items(data);
      if (Array.isArray(found)) {
        listed.push(...found);
      }
      next = data.nextPageToken ?? undefined;
    } while (next !== undefined && next !== "");
    return listed;
  }
}

/** The most times a request is sent again after Google failed to answer it. */
const RETRIES = 3;

/** The reasons Google gives for a request it refuses because of a limit on how often it is asked. */
const RATE_LIMIT_REASONS: ReadonlySet<string> = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "quotaExceeded",
  "RATE_LIMIT_EXCEEDED",
]);

/**
 * Whether a request Google failed to answer is worth sending again.
 *
 * A request is sent again at most three times, and never after the reading
 * ended.
 */
function worthAskingAgain(error: unknown, signal: AbortSignal): boolean {
  return (
    error instanceof GaxiosError &&
    !signal.aborted &&
    (error.config.retryConfig?.currentRetryAttempt ?? 0) < RETRIES &&
    unavailable(error)
  );
}

/** Whether Google could not answer a request, as it was out of reach, busy, or asked too often. */
function unavailable(error: GaxiosError): boolean {
  const status = error.response?.status;
  return (
    status === undefined || status === 408 || status === 429 || status >= 500 || rateLimited(error)
  );
}

/** Whether Google refused a request because it was asked too often. */
function rateLimited(error: GaxiosError): boolean {
  if (error.response?.status !== 403) {
    return false;
  }
  const failure = (error.response.data as GoogleFailure | null | undefined)?.error;
  return [...(failure?.errors ?? []), ...(failure?.details ?? [])].some((item) =>
    RATE_LIMIT_REASONS.has(item?.reason ?? ""),
  );
}

/** The body of a refusal from Google, with the reasons for it. */
interface GoogleFailure {
  readonly error?: {
    readonly errors?: readonly ({ readonly reason?: string } | null)[];
    readonly details?: readonly ({ readonly reason?: string } | null)[];
  };
}
