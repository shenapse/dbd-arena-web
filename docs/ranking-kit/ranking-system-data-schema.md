---
version: "0.10"
doc_type: "DS"
scope:
  in_scope:
    - public-json-contracts
    - field-definitions
    - constraints
    - relationships
    - validation-rules
    - public-identity
    - versioning
    - snapshot-discovery
  out_of_scope:
    - generator-configuration-and-source-mappings: "Owned by ranking-system-generator-data-schema.md"
    - ranking-calculation: "Owned by ranking-system-design.md"
    - publication-mechanics: "Owned by ranking-system-architecture.md"
    - website-ui-behavior: "Owned by consumers"
    - game-specific-fact-fields: "Owned by separately published public evidence schemas"
    - eligibility-policy-and-row-extension-fields: "Owned by separately published public extension schemas"
    - concrete-json-schema-artifacts: "Implemented by the versioned schemas listed in Section 9. This document stays authoritative."
  cross_reference_allowed:
    - DS
---

# Ranking Snapshot - Public Data Schema / Dictionary

> **Purpose:** Define the complete game-agnostic public contract for leaderboard
> snapshots and for the index and manifest files that locate them. An external
> program can interpret the base envelope using this
> document and the snapshot itself. Eligibility, additional row fields, and
> detailed match facts use the public schemas and documentation identified in
> the snapshot.
>
> No matchmaking schema, database, registry, catalog, or generator configuration
> is a dependency of this public contract. Ranking owns all types defined here.

## 1. Overview

A snapshot describes a competition, a publication scope, and a season. It
contains ordered leaderboards, public participant and group profiles, and
included match summaries. Structured eligibility information is optional.

The envelope has no fixed games, characters, competitive roles, or outcome
vocabulary. The snapshot supplies public names and explanations for these
concepts. Consumers decide how to present them.

```text
RankingSnapshot
  -> publication (competition and scope metadata)
  -> season
  -> extension_schema? (eligibility and additional row fields)
  -> boards[] (metadata, optional eligibility, score definition, ordered rows)
       -> rows[].profile_id -> profiles[].profile_id
       -> rows[].included_match_ids[] -> included_matches[].match_id
  -> profiles[]
  -> result_metrics[], public_outcomes[], side_definitions[], role_definitions[]
  -> included_matches[]
       -> sides[].participants[].profile_id -> profiles[].profile_id
       -> public_facts (separately published public schema)
```

Consumers use published ranks and row order. They do not reconstruct eligibility
or ranking calculations. The base contract does not prescribe an eligibility
policy, its evaluation time, an entry rating, or repeated-match limits.

## 2. Common Types and Identity

Unless explicitly stated otherwise, every field in the tables below is required
and non-null. Lists may be empty unless constrained otherwise.

| Type | Public definition |
|---|---|
| `PublicId` | Non-empty opaque JSON string. Compared exactly and case-sensitively. Consumers must not parse it or infer meaning from its spelling. |
| `PublicText` | JSON string containing at least one non-whitespace character. Plain text, not HTML or executable markup. |
| `Timestamp` | RFC 3339 timestamp with an explicit UTC offset. |
| `Count` | JSON integer greater than or equal to zero. |
| `Number` | Finite JSON number. |

### 2.1 Identity scopes and stability

`deployment_id` identifies the publisher's stable identity namespace. IDs from
different deployments are not assumed to identify the same entity.

Within a deployment:

- Profile IDs are unique across participants and groups, and remain stable
  across boards, publication targets, refreshes, and seasons. A group profile
  identifies the group, not an individual member.
- Match IDs remain stable wherever the same match is included. An updated
  summary keeps the same match ID; its contents may change.
- Publication IDs identify a competition and scope independently of season.
  Board IDs and season IDs are scoped to a publication. A board retains its ID
  across seasons; a different competitive category requires a different board ID.
- Competition IDs are deployment-scoped. Scope category IDs are scoped to a
  competition; scope value IDs are scoped to their category.
- Metric, outcome, side, and role definition IDs are scoped
  to a publication and their respective definition kind. They retain their
  meaning across refreshes and seasons. A materially different meaning requires
  a different ID. Labels and descriptions may be corrected without changing ID.
- Public schema identity is `(schema_id, schema_version)` within a deployment,
  separately for extension and evidence schemas. Published definitions for that
  pair are immutable. Extensions define scopes and stability rules for any IDs
  they introduce.

IDs are never reassigned to different entities. Display names are not IDs and
need not be unique. Absence in a later snapshot does not invalidate an identity.
Consumers identify a profile across files by `(deployment_id, profile_id)`, and
a board by `(deployment_id, publication_id, board_id)`.

### 2.2 `PublicDefinition`

| Field | Type | Meaning / constraint |
|---|---|---|
| `id` | `PublicId` | Identity in the applicable scope from Section 2.1. |
| `label` | `PublicText` | Human-readable name. |
| `description` | `PublicText` | Meaning of the concept, understandable without internal documentation. |

## 3. Snapshot and Publication Metadata

### 3.1 `RankingSnapshot`

| Field | Type | Meaning / constraint |
|---|---|---|
| `schema_version` | string | Public envelope version in `major.minor` form. This document describes `3.0`. See Section 8. |
| `deployment_id` | `PublicId` | Publisher's stable public identity namespace. |
| `generated_at` | `Timestamp` | Time the snapshot was generated. |
| `publication` | `PublicPublication` | Competition and scope covered by this snapshot. |
| `season` | `PublicSeason` | Season covered by this snapshot. |
| `methodology_description` | `PublicText` | Public explanation of ranking scores and applicable calculation policies. See Section 3.4. |
| `extension_schema` | `PublicSchemaReference` | Optional. One effective public extension contract for this snapshot. Required when any board publishes `eligibility` or any row contains a field beyond Section 4.4. See Section 4.3. |
| `boards` | list[`RankingBoard`] | Non-empty. Unique by `board_id`. List order is the public board order. |
| `profiles` | list[`PublicRankingProfile`] | Unique by `profile_id`. Includes every profile referenced by rows and match participants. |
| `result_metrics` | list[`PublicDefinition`] | Unique by `id`. Defines row result counts. May be empty. |
| `public_outcomes` | list[`PublicDefinition`] | Non-empty. Unique by `id`. Defines match outcomes. |
| `side_definitions` | list[`PublicDefinition`] | Unique by `id`. Defines the sides used in match summaries. |
| `role_definitions` | list[`PublicDefinition`] | Unique by `id`. Defines optional competitive roles used in match summaries. |
| `public_facts_schema` | `PublicSchemaReference` | Public schema and documentation for every match's `public_facts`. |
| `included_matches` | list[`IncludedMatchEvidence`] | Unique by `match_id`. Only matches included in this snapshot's ranking calculation. |

### 3.2 `PublicPublication` and `PublicScopeSelection`

| Field | Type | Meaning / constraint |
|---|---|---|
| `publication_id` | `PublicId` | Stable identity of this competition-and-scope publication target. |
| `label` | `PublicText` | Name suitable for a leaderboard heading. |
| `description` | `PublicText` | Explains what this publication covers. |
| `competition` | `PublicDefinition` | Public name and explanation of the competitive rules or format. |
| `scope` | list[`PublicScopeSelection`] | Unique by `category.id`. Empty means the whole competition. List order is the public metadata order. |

Each `PublicScopeSelection` contains:

| Field | Type | Meaning / constraint |
|---|---|---|
| `category` | `PublicDefinition` | Public category being selected, such as character or format. |
| `value` | `PublicDefinition` | The selected value, with its public name and meaning. |

Each category has one selected value. No catalog lookup is needed to interpret
the selection. Labels are supplied as data; they are not inferred from IDs.

### 3.3 `PublicSeason`

| Field | Type | Meaning / constraint |
|---|---|---|
| `season_id` | `PublicId` | Season identity within this publication. |
| `label` | `PublicText` | Human-readable season name. |
| `starts_at` | `Timestamp` | When the season opened. |
| `ends_at` | `Timestamp` or null | Null until competitive play freezes. The final snapshot records that instant, which must be after `starts_at`. |

### 3.4 Methodology explanation

`methodology_description` explains what ranking scores measure and the policies
that affect their calculation. If entry requirements or repeated-match limits
apply, it explains their relationship to the ranking score. For repeated-match
limits, it names which encounters share a limit and what is limited. The base
contract does not require either policy to exist.

If the explanation states a numeric limit, it must name the quantity and unit
(for example, match count or calculation weight). An opaque implementation
policy name or an unexplained number is not a public explanation. The envelope
does not prescribe the calculation formula or require consumers to implement it.

## 4. Boards, Eligibility, and Rows

### 4.1 `RankingBoard`

| Field | Type | Meaning / constraint |
|---|---|---|
| `board_id` | `PublicId` | Board identity within the publication. |
| `label` | `PublicText` | Human-readable board name. |
| `description` | `PublicText` | Explains who is ranked and the competitive category. |
| `score_definition` | `PublicScoreDefinition` | Meaning and scale of this board's displayed score. |
| `eligibility` | JSON object | Optional. Structured eligibility information defined entirely by `extension_schema`. No predefined children. See Section 4.3. |
| `rows` | list[`RankingRow`] | Authoritative ranking order. May be empty. Unique by `profile_id`. |

Board metadata and rows are defined together. Consumers do not join a separate
board configuration or derive board meaning from an internal selector.

### 4.2 `PublicScoreDefinition`

| Field | Type | Meaning / constraint |
|---|---|---|
| `label` | `PublicText` | Public name of the displayed ranking score. |
| `description` | `PublicText` | Explains the score scale and any supported comparisons across boards, seasons, or refreshes. |

Higher displayed scores rank ahead of lower scores within a board. Scores are
integers. Cross-board or cross-snapshot score comparisons are not guaranteed
unless this description explicitly supports them.

### 4.3 Eligibility and row extensions

The base defines `eligibility` only as an optional, non-null JSON object. It
defines no child fields, including no mandatory description. Absence means no
structured eligibility information is published; it does not mean that everyone
qualifies or that no filtering occurred. The board description can explain
participation requirements to consumers that do not understand the extension.

An extension owns the child fields of `boards[].eligibility` and any additional
fields directly on `boards[].rows[]`. These are the only envelope extension
locations in `2.0` and `3.0`. Other envelope objects remain closed; `public_facts` retains
its separate evidence contract. An extension may require eligibility and its
own row fields, define their types and meanings, and add constraints consistent
with the base. It must not remove, replace, or redefine base fields or weaken
their guarantees. It must declare the fields it permits and reject undeclared
extension fields.

`eligible_match_count` is not a base field. If an extension defines it, that
extension owns its meaning, requiredness, absence semantics, and relationships
to eligibility and match evidence. Consumers must not infer those from its name
or from another deployment's use of the same name.

`extension_schema` is required whenever eligibility is present (even `{}`) or
any additional row field is present. It may also be supplied without extension
data, for example when an extension permits empty boards. Its schema validates
the whole snapshot and composes the declared base schema by reference. One
effective extension contract applies to the snapshot; it may compose shared
game schemas and deployment constraints internally. Consumers do not merge
independent extension contracts or resolve precedence. The published reference,
not `deployment_id` or field names, identifies the contract.

Validate the base envelope, then the referenced extension if present, and each
match's evidence separately. Base validation alone does not validate extension
contents. An unknown extension does not prevent a generic consumer from
displaying base fields, but it must not claim full extension validation or
interpret extension data without supporting that contract. Public artifact
requirements are defined once in Section 6.3 and apply to both schema references.

### 4.4 `RankingRow`

| Field | Type | Meaning / constraint |
|---|---|---|
| `rank` | integer | Competition rank, greater than or equal to `1`. |
| `profile_id` | `PublicId` | Resolves in this snapshot's `profiles`. |
| `display_score` | integer | Public ranking score interpreted using the board's `score_definition`. |
| `result_counts` | map[`PublicId`, `Count`] | Keys are exactly `result_metrics[].id`. Definitions explain counts from this row's perspective. |
| `opponent_count` | `Count` | Distinct opposing profiles represented in this row's included matches. A group counts as one profile. |
| `included_match_ids` | list[`PublicId`] | Unique IDs resolving in `included_matches`. These matches support this row's score and counts; each includes this row's profile. |

Rows are sorted by descending `display_score`. A row's rank is one plus the
number of rows with a strictly higher score. Rows with the same score share
the same competition rank; the next rank skips the number of tied rows. For
example, scores `100`, `100`, `90` have ranks `1`, `1`, `3`. Within a tie, the
supplied row order is authoritative. Consumers do not need unrounded model
scores or internal tie-breaking rules.

The number of `included_match_ids` is the included-match count. It does not
imply any eligibility rule. If contribution limits apply, they can reduce a
match's influence without removing it from this evidence list. Result metrics
can overlap; their counts need not sum to the included-match count.

## 5. Public Profiles

### 5.1 `PublicRankingProfile`

| Field | Type | Meaning / constraint |
|---|---|---|
| `profile_id` | `PublicId` | Stable participant or group identity. |
| `kind` | string | Exactly `participant` or `group`. A participant competes individually; a group competes as one ranked unit. |
| `display_name` | `PublicText` | Display-safe public name. Always non-empty, regardless of source naming rules. |
| `group_members` | list[`PublicGroupMemberProfile`] or null | Required non-null list for a group, unique by `profile_id`; null for a participant. An empty group list means no members are published. |

### 5.2 `PublicGroupMemberProfile`

| Field | Type | Meaning / constraint |
|---|---|---|
| `profile_id` | `PublicId` | Stable participant identity in the same namespace used by participant profiles. |
| `display_name` | `PublicText` | Display-safe public name. |

A member need not have a separate entry in `profiles` unless referenced by a row
or match participant. If present there, that entry must have `kind = participant`
and the same display name. A group ID cannot be used as a member ID.

Member order is the supplied public display order and has no competitive or
formation-slot meaning. Names and published group membership describe the
generation-time view. They do not assert the historical lineup of every match.
A game-specific public evidence schema can define historical lineup facts when
needed.

## 6. Included Match Summaries

### 6.1 `IncludedMatchEvidence`

| Field | Type | Meaning / constraint |
|---|---|---|
| `match_id` | `PublicId` | Stable public match identity. |
| `sides` | list[`PublicMatchSide`] | Non-empty. Unique by `side_id`. Public display order. |
| `outcome_id` | `PublicId` | Resolves in `public_outcomes`. Neutral match-level outcome interpreted using its definition and public facts. |
| `played_at` | `Timestamp` or null | Added in `1.1`; absent in `1.0`. Wall-clock time the match took place, with an explicit UTC offset. Null when the publisher has no reliable time for the match. |
| `public_facts` | JSON object | Conforms to the snapshot's `public_facts_schema`. Contains only approved public facts. |

Each record describes a current-season match included in this snapshot's ranking
calculation.

`played_at` is always present as a key. Null means the time is unknown, not that
the match has no time. Consumers must not substitute `generated_at` or the season
bounds for a null value. The time is informational: it does not affect ranks,
and consumers do not use it to select or order matches for ranking. The
published match order is not defined by `played_at`. The envelope does not
state which moment of the match (such as start or end) the time refers to; an
evidence schema may define that when needed.

### 6.2 `PublicMatchSide` and `PublicMatchParticipant`

| Field | Type | Meaning / constraint |
|---|---|---|
| `side_id` | `PublicId` | Resolves in `side_definitions`. Identifies a competitive side, not a profile or a persistent team roster. |
| `participants` | list[`PublicMatchParticipant`] | Non-empty. Profiles competing together on this side. Public display order. |

Each `PublicMatchParticipant` contains:

| Field | Type | Meaning / constraint |
|---|---|---|
| `profile_id` | `PublicId` | Resolves in `profiles`. Appears only once in this match's sides. |
| `role_ids` | list[`PublicId`] | Unique references to `role_definitions`. Empty when no roles need to be published. |

A ranked group remains one participating profile. Its members are not implicitly
expanded into separate competitors. Public roles explain competitive functions;
they do not expose formation slots or slot occurrence indexes.

Different sides represent opposition within the match. A row's `opponent_count`
counts the distinct profile IDs on other sides across its `included_match_ids`.
Profiles on the row's own side do not count as opponents.

### 6.3 `PublicSchemaReference`

| Field | Type | Meaning / constraint |
|---|---|---|
| `schema_id` | `PublicId` | Identity of the public extension or evidence schema in the applicable scope from Section 2.1. |
| `schema_version` | string | Non-empty public schema version, independent of the envelope version. |
| `schema_path` | string | Non-empty relative URL path to its JSON Schema, resolved against the snapshot URL. |
| `documentation_path` | string | Non-empty relative URL path to its public field and meaning documentation, resolved against the snapshot URL. |
| `description` | `PublicText` | Explains what the referenced contract describes. |

Both artifacts must be published and accessible to consumers. Their contents
are immutable for a schema identity and version; paths must not silently serve
a different version. All transitive schema references and required explanatory
documents must also be publicly accessible and version-pinned. No artifact may
require matchmaking schemas or private catalogs.

The referenced contract defines field types, units, allowed values, nullability,
meaning, and any references to envelope IDs. Such references must specify their
scope and validation rules. Metadata needed to interpret extension fields or
facts must be included in the snapshot or these public artifacts. An outcome
whose meaning depends on a side must identify that side unambiguously through
the evidence definitions and facts.

Consumers can display the generic summary without understanding every specific
fact. Detailed displays require the referenced public schema and documentation.
This is an explicit public projection contract, not permission to expose an
unfiltered operational result payload.

## 7. Validation and Public Data Boundaries

Consumers can validate the public contract using the snapshot and published
schemas and documentation:

- Fields satisfy the types, requiredness, nullability, and constraints above.
- IDs are unique in their declared scopes. Every row and match profile reference
  resolves within the snapshot. Metric, outcome, side, and role references resolve
  to their public definitions.
- Repeated definitions of the same public concept agree within the snapshot.
  Repeated group-member identities have consistent display names.
- Rows satisfy the ordering, rank, and reference rules in Section 4.
  The row's profile appears in each referenced match.
- Season bounds are valid. Facts conform to the public evidence schema,
  including its reference rules.
- Eligibility and additional row fields have a declared extension and conform
  to it, including its cross-field and reference rules. Base validation cannot
  establish conformance to an extension or evidence contract.
- Display text satisfies the public text rules. Empty source names never weaken
  the public requirement for a usable name.

Historical identity stability and the truth of published eligibility, counts,
and match selection are publisher guarantees. Consumers need no source access
to accept them. Public validation does not rerun the calculation or validate
private catalog membership.

The envelope, its eligibility and row extensions, and its public evidence must
exclude:

- private user or account identities, platform bindings, and in-game player IDs;
- unfiltered database, registry, or accepted-result records;
- individual entry-rating values, rating-store payloads, and rating deltas;
- source read watermarks, result journal IDs, supersession chains, reporter or
  staff identities, and audit evidence;
- internal selector handles, rating-dimension structures, formation-slot
  coordinates, and raw model scores.

Public IDs identify published entities; they provide no lookup contract into
private systems. The projection must explicitly select allowed public fields.

## 8. Publication and Versioning

Consumers receive static snapshot JSON, located through the index and manifests
in Section 8.1, the public envelope JSON Schema for its declared version, this
documentation, and the referenced public extension and evidence schemas and
documentation. Descriptive metadata for competition, scope,
boards, sides, roles, result metrics, and outcomes is included in the snapshot.
Consumers do not fetch separate catalogs for those concepts. Extensions define
the metadata needed to interpret their own fields.

`schema_version` independently versions the public envelope in `major.minor`
form. A major version changes for removed fields, changed types, changed field
meaning, or other incompatible consumer requirements. A minor version permits
compatible optional additions without changing existing fields' meaning.
Consumers must not assume support for an unknown major version. Unknown fields
may be ignored only when permitted by the declared public schema version.
Versions `1.0` and `1.1` permit no envelope fields beyond those defined for
that version. Versions `2.0` and `3.0` permit only the extension locations in Section 4.3;
generic consumers may ignore their contents. New base versions must not claim
extension-owned field names as base fields without a compatibility review and
an appropriate version change. The contents of `public_facts` are governed by
their evidence schema.

Version history:

- `1.0`: initial envelope. Match summaries have no `played_at`.
- `1.1`: adds `played_at` (`Timestamp` or null, required key) to
  `IncludedMatchEvidence`. All other fields keep their meaning. A `1.1`
  consumer should also accept `1.0` snapshots by treating `played_at` as
  unknown. Within `1.x`, publishers must emit `1.1` when they include `played_at`.
- `2.0`: makes `eligibility` optional with no predefined children, removes
  `eligible_match_count` and eligibility-policy rules from the base, introduces
  `extension_schema` and explicit row extension support, and shares
  `PublicSchemaReference` between extension and evidence references. `played_at`
  remains required and nullable. This is a breaking change; consumers must
  explicitly support `2.0`.
- `3.0` allows a null `season.ends_at` until competitive play ends. Consumers
  must support this change before loading current-season snapshots. The key
  remains required. Older schemas retain their original timestamp requirement.

Extension and evidence schemas are versioned independently. Their public
documentation must state compatibility rules and supported envelope versions.
Changing either does not itself require an envelope version change if the
envelope contract remains intact. An extension change that alters a count's
meaning requires its own incompatible version, even when the field name stays
the same.

### 8.1 Locating snapshots

```text
RankingIndex (stable URL)
  -> publications[].manifest_path -> RankingManifest (stable URL per publication)
       -> snapshot_path -> RankingSnapshot (current season, immutable)
       -> past_seasons[].snapshot_path -> RankingSnapshot (one per past season, immutable)
```

A deployment publishes one index at a stable URL, which the publisher gives to
consumers. It is the only URL a consumer needs. Each publication has one
manifest at a stable path. The manifest names the publication's current
snapshot. It also names the last published snapshot of each past season, so
consumers can show earlier seasons. Write order, caching, and storage are owned
by the architecture.

Paths in both files have the same form as `schema_path` (Section 6.3). Each is
resolved against the URL of the file that contains it. Consumers follow these
paths; they never build a path from an ID.

`RankingIndex`:

| Field | Type | Meaning / constraint |
|---|---|---|
| `index_version` | string | Index format version in `major.minor` form. This document describes `3.0`. |
| `deployment_id` | `PublicId` | Identity namespace of every located snapshot. |
| `publications` | list[`RankingIndexEntry`] | Unique by `publication_id`. Every currently published publication. List order is the public publication order. May be empty. |

`RankingIndexEntry`:

| Field | Type | Meaning / constraint |
|---|---|---|
| `publication_id` | `PublicId` | Publication located by this entry. |
| `label` | `PublicText` | Human-readable publication name for navigation. Required since index `2.0`. |
| `competition_id` | `PublicId` | Competition of this publication. Required since index `3.0`. |
| `scope` | list of ID pairs | Each object contains exactly `category_id` and `value_id`, both `PublicId`. Unique by category. An empty list covers the whole competition. Required since index `3.0`. |
| `manifest_path` | string | Relative URL path to the publication's manifest, resolved against the index URL. |

Labels can change and need not be unique. Select a publication by
`publication_id`. Use the index label in menus and the selected snapshot's
`publication.label` for its heading. The two can differ during a rename,
while files are cached, or when viewing a past season.

`RankingManifest`:

| Field | Type | Meaning / constraint |
|---|---|---|
| `manifest_version` | string | Manifest format version in `major.minor` form. This document describes `2.0`. |
| `deployment_id` | `PublicId` | Same as the index and the snapshot. |
| `publication_id` | `PublicId` | Publication whose current snapshot this manifest names. |
| `generated_at` | `Timestamp` | Equals the snapshot's `generated_at`. |
| `snapshot_schema_version` | string | Equals the snapshot's `schema_version`. Lets a consumer skip an unsupported envelope version before downloading the snapshot. |
| `snapshot_path` | string | Relative URL path to the current snapshot, resolved against the manifest URL. |
| `season` | `PublicSeason` | Season covered by the current snapshot. |
| `past_seasons` | list[`RankingPastSeason`] | Unique by `season.season_id`. Every earlier season of this publication, ordered by `season.starts_at`, newest first. Never contains the current `season`. May be empty. |

A season becomes past when the publication's current snapshot moves to a
different season. Its entry names the last snapshot published while it was
current.

`RankingPastSeason`:

| Field | Type | Meaning / constraint |
|---|---|---|
| `season` | `PublicSeason` | The past season with a required, non-null end time. |
| `generated_at` | `Timestamp` | Equals that snapshot's `generated_at`. |
| `snapshot_schema_version` | string | Equals that snapshot's `schema_version`. Past snapshots keep the envelope version they were published with. |
| `snapshot_path` | string | Relative URL path to that snapshot, resolved against the manifest URL. |

Cross-file rules:

- For index `3.0`, each current and past snapshot's `publication.competition.id`
  equals the entry's `competition_id`. Its `publication.scope` supplies the
  entry's ID pairs in order, using `category.id` and `value.id` respectively.
- The manifest at an entry's `manifest_path` has the index's `deployment_id`
  and the entry's `publication_id`.
- The snapshot at `snapshot_path` has the manifest's `deployment_id`,
  `generated_at`, `season`, and `snapshot_schema_version` as its
  `schema_version`. Its `publication.publication_id` equals the manifest's
  `publication_id`.
- The snapshot at each `past_seasons[].snapshot_path` has the manifest's
  `deployment_id`, and the entry's `generated_at`, `season`, and
  `snapshot_schema_version` as its `schema_version`. Its
  `publication.publication_id` equals the manifest's `publication_id`.
- A published snapshot file never changes. A manifest changes only to name a
  newer snapshot; its `generated_at` never decreases.
- `past_seasons` only grows. An entry, once listed, is never removed or
  changed.
- A snapshot listed in `past_seasons` stays readable while it is listed. Any
  other replaced snapshot stays readable only for a limited time. Consumers
  start from the index or a manifest and do not keep snapshot paths as
  permanent links. Identity across snapshots uses the public IDs in Section
  2.1, not paths.
- Publications refresh independently. Snapshots loaded together from different
  publications may have different `generated_at` values.

`index_version` and `manifest_version` are versioned independently of the
envelope and of each other. They follow the same `major.minor` rules as
`schema_version`. Index `2.0` adds the required publication label. Index
`3.0` adds required competition and scope IDs. Update consumers before
switching index versions. Manifest
`2.0` permits a null end for the current season only. Each format permits
only the fields defined for its version.

### 8.2 Internal schema changes

Internal source or configuration schema changes do not automatically change the
public contract. The publisher must adapt them or explicitly publish a new
public version. This document's frontmatter version tracks the document revision
independently of JSON version fields.

## 9. Current Limits

This document defines the logical public contract. Its machine-checkable form
for envelope version `3.0` is
[schemas/ranking-snapshot-3.0.schema.json](schemas/ranking-snapshot-3.0.schema.json).
It reuses unchanged definitions from [2.0](schemas/ranking-snapshot-2.0.schema.json).
The [1.0](schemas/ranking-snapshot-1.0.schema.json) and
[1.1](schemas/ranking-snapshot-1.1.schema.json) forms are retained unchanged for
existing consumers and snapshots.
The [index 3.0 schema](schemas/ranking-index-3.0.schema.json) reuses the
unchanged entry fields from [index 2.0](schemas/ranking-index-2.0.schema.json),
which in turn references the
identity and path definitions from [index 1.0](schemas/ranking-index-1.0.schema.json).
The [manifest 2.0 schema](schemas/ranking-manifest-2.0.schema.json) references
[manifest 1.0](schemas/ranking-manifest-1.0.schema.json) for past seasons.
If a schema and this document disagree, this document is authoritative.

The JSON Schema checks types, requiredness, nullability, and per-field
constraints. It cannot check rules that compare values across the snapshot:
reference resolution, uniqueness by key, row order and ranks, opponent counts,
and season bounds. Those Section 7 checks need a validator that reads the whole
snapshot. The cross-file rules in Section 8.1 need a validator that follows the
index and manifest paths. Extensions may add further cross-field checks. The
base schema checks that extension data has a reference; loading and validating
that referenced contract is a separate validation step.

The envelope does not define UI layouts, calculation internals, historical
lineups, individual formation positions, or private audit access. It supports
participant and group profiles; additional kinds require a public contract
revision. Identity stability does not guarantee that a profile remains ranked
or that scores remain comparable across snapshots.
