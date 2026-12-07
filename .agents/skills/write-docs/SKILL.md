---
name: write-docs
description: >
  Wording rules for every text Access Desk keeps: TSDoc, `.proto` comments,
  READMEs, `references/*`, commit messages, and PR descriptions. Use whenever
  writing, trimming, or reviewing such a text, including the doc of one new
  method or a one-line commit message.
---

# Write Docs

These rules hold for every text in the repository and for commit and PR text.
`.proto` layout and comment placement are in the `protobuf-style` skill; this
skill covers the wording itself. Apply a wording cleanup only to the lines the
current change adds or changes, never as a sweep over the repository.

## The domain first

A doc opens with what the thing is in the business: a resource is a protected
internal system, dataset, or tool people request access to, not "the aggregate
state of a resource". Framework detail, such as routing, tenancy, delivery, or
the decorator a handler carries, comes after the domain sentence or is left to
the code.

- The first paragraph of a doc is always one sentence, and the rest goes to
  the paragraphs after it. `Prepares the storage of a tenant.` stands alone,
  and `From then on, Access Desk takes the work of its organization.` starts
  the next paragraph. A one-line doc holds one sentence.
- A process manager documents its course as numbered steps in domain terms.
  Aggregates and projections describe their behavior in plain paragraphs, one
  aspect a paragraph.
- A projection handler says what it does to the view: "Creates…", "Adds… to…",
  "Marks… as…", "Sets…", never "Lists…" or "Shows…".
- An event says what happened, not who did it: `The import of an organization
  was confirmed.`
- A command says what it does, not what is done with its outcome later:
  `Prepares the import of an organization from its Google Workspace.`, not
  `…, to look over before confirming it.`
- A field holding an identifier says so: `The ID of the organization being
  imported.`
- A field of an enum type says what the field is in its message, without
  restating the enum's values; the values are documented once, on the enum.
- The rejections of a command are named in the doc of the handler method that
  throws them, each in backticks: "A later claim by the same organization is
  rejected with `MemberAlreadyClaimed`." The class doc does not talk about them.
- A route doc says what the endpoint does and what it needs. It does not
  describe what the browser does before or after.
- Only what is built is documented: no "not built yet", no future steps.

## Openings

- A method or function doc opens with a verb in the third person: "Reads…",
  "Finds…", "Builds…", "Returns…". "Tells" and "Gives" are never used; "Makes"
  is avoided. A commit message does not open with "Give" or "Tell" either.
- Fields, types, constants, and options may open with a noun phrase: "The…".
- No text opens with What, Where, How, When, Who, Which, or Why. This holds for
  the first line, every `@param`, `@returns`, and `@throws` description, and
  `.proto` comments: `// The number of…`, not `// How many…`; `// The reason…`,
  not `// Why…`; `@throws X if…`, not `@throws X when…`.
- Only a boolean opens with "Whether…". A string is not a boolean.
- Before handing a doc change over, scan the changed lines for these openings.

## What to leave out

A doc says what the thing is or does and stops.

- No list of what a type holds ("…: the users, the groups, and the drives").
  The fields carry their own docs.
- No incidental details: which private helper does the work, numbers that
  another field already documents, remarks left over from a design discussion.
- No parenthetical asides, such as "(60 by default)" or "(`instanceof`)".
  A bracketed option that is the actual name, like `(column)`, stays.
- No explanation of known concepts, such as what a session, a subscription, or
  a tenant is. The terms are used precisely instead: a token proves a session,
  it is not one.
- No explanatory colon in the middle of a sentence; two sentences, "because",
  or "so" read better. A colon that introduces a list is fine.
- Few clauses hung on a noun with ", which", ", where", or "as … does". A doc
  reads as a person would say it, with a plain phrase or a second short
  sentence: `The storage each registered tenant keeps its data in.`, not
  `The storage of the tenants, which registering a tenant prepares.`, and
  `The ID of the tenant's organization.`, not `The ID of the organization the
  tenant is of.`
- No appeal to the framework's procedure, such as "in the steps the framework
  sets for…". The action itself is described.
- A bare field comment like `// The grant.` says a few words more: `// The
  grant that gives the person the access.`

## Tags

`@param`, `@returns`, and `@throws` belong only to exported functions, methods,
and constructors. A private member, a member of a non-exported class, or a
module-private function gets the one-line doc alone. A constructor whose doc
would hold only `@param`s gets no doc. Test givens (`test/**/given/*.ts`) get
no tags at all, exported or not.

## Words

These words are not used in any text. Before handing a text over, search the
changed lines for each of them.

| Word                                   | Instead                                                     |
| -------------------------------------- | ----------------------------------------------------------- |
| you, your, we, our, I                  | what the code, the servers, the tests, or the person does   |
| owns, own as a verb                    | keeps, holds, is responsible for                            |
| confer, confers                        | gives access                                                |
| program, programs                      | server, process, client, script                             |
| topology, architecture                 | the thing itself: the coordinator and its workers           |
| refuse, refused for a command          | reject, rejected, rejected with `X`                         |
| give, gives a command                  | send, sends                                                 |
| operator                               | application administrator                                   |
| administrator, bare                    | application administrator, organization administrator       |
| organization registration              | tenant registration, the import, creating the organization  |
| organization, when the tenant is meant | tenant                                                      |
| lane, queue for a shard                | range of shards, shard, receiver                            |
| Identity, Resources, bare in prose     | the Identity bounded context, the Resources bounded context |
| Spine in PR text                       | the framework                                               |

- "Refused" stays where nothing rejects a command: the gateway authorizing a
  request, or a tenant registration that fails.
- Package, class, and other identifiers stay as they are, such as
  `OrganizationRole.ADMINISTRATOR` or `@access-desk/resources-model`.
- Actions are named in the words of whoever does them, as the business says
  it, not after the way the software splits the work.
- Spine's terms are reused as its documentation has them; a term is never
  made up for what Spine already names.
