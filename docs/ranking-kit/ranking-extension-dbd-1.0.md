---
version: "0.2"
doc_type: "DS"
scope:
  in_scope:
    - public-eligibility-policy
    - public-row-extension-fields
    - extension-validation-and-versioning
  out_of_scope:
    - base-envelope: "Owned by ranking-system-data-schema.md"
    - match-facts: "Owned by each format's public evidence schema"
    - generator-source-mappings: "Owned by ranking-system-generator-data-schema.md and format mappings"
  cross_reference_allowed:
    - DS
---

# DBD Ranking - Public Extension 1.0 and 1.1

This public contract defines eligibility and additional row fields for DBD
ranking publications using envelopes `2.0` and `3.0`. It is shared by the symmetric 1v1
and 1v4 quartet publications. It does not define a universal DBD eligibility
policy: deployments may publish a different extension with its own meanings.

Base types and fields belong to the
[public snapshot DS](ranking-system-data-schema.md). Match facts and format
constraints belong to the schema named in `public_facts_schema`. No private
catalog, source schema, or generator configuration is needed to interpret this
extension.

## 1. Identity and composition

| Property | Value |
|---|---|
| `extension_schema.schema_id` | `dbd-ranking` |
| Envelope `2.0` | [Extension `1.0`](schemas/dbd-ranking-1.0.schema.json) |
| Envelope `3.0` | [Extension `1.1`](schemas/dbd-ranking-1.1.schema.json) |

Version `1.1` uses the new base envelope for open seasons and retains the
board and row rules of `1.0`. Its schema references the base
schema instead of repeating base fields. Publish both schemas with their
relative paths preserved. Public artifact identity, availability, and immutable
version rules follow Section 6.3 of the base DS. Match evidence is still
validated separately.

Envelope `1.0` and `1.1` already define this eligibility policy and row count.
They retain those definitions and do not carry `extension_schema`. Moving the
same policy into this extension preserves its meaning for DBD publications
migrating to `2.0`.

## 2. `DbdEligibilityRequirements`

Every board requires a non-null `eligibility` object. It has exactly the fields
below, all required and non-null.

| Field | Type | Meaning / constraint |
|---|---|---|
| `rating` | `PublicDefinition` | Entry-rating identity, name, and explanation, including the scale needed to interpret its minimum. |
| `minimum_rating_value` | `Number` | Inclusive lower bound for the entry rating. A policy threshold, not any profile's rating. |
| `minimum_eligible_match_count` | `Count` | Minimum current-season matches against units eligible when the snapshot is generated. |
| `description` | `PublicText` | Explains these requirements and that eligibility is evaluated at generation time. |

Each board supplies its own threshold values. Sharing this object shape does
not require boards to use the same minimum rating or minimum match count, even
when they reference the same entry-rating definition. Each row is checked
against its enclosing board's requirements. The extension defines no shared
threshold value or cross-board equality constraint.

The rating threshold determines entry into the candidate pool. The match-count
requirement applies against the calculation-time eligible pool. Eligibility is
evaluated at generation time, including when no new matches have been played.
The entry rating does not become the ranking score. Consumers use the published
rows; they cannot determine eligibility from public profiles because individual
entry-rating values are not published.

Eligibility-rating IDs are publication-scoped within their own definition kind.
They retain their meaning across boards, refreshes, and seasons. A materially
different meaning requires a different ID; labels and descriptions may be
corrected without changing identity. Repeated definitions must agree within a
snapshot. IDs must never be reassigned.

## 3. Row extension

Every row requires the following additional field. This extension permits no
other row fields beyond those in the base contract.

| Field | Type | Meaning / constraint |
|---|---|---|
| `eligible_match_count` | `Count` | Included current-season matches involving this profile against calculation-time eligible units. Equals the number of `included_match_ids` and must meet the enclosing board's `eligibility.minimum_eligible_match_count`. |

Missing or null counts are invalid under this extension. A group counts as one
ranked unit. Contribution limits may reduce a match's influence without removing
it from the evidence list or this count. Result metric relationships are defined
by the applicable evidence contract; the count does not itself prescribe a
win/loss/draw vocabulary.

These meanings are specific to `dbd-ranking` versions `1.0` and `1.1`. A consumer must not
apply them to another extension merely because it uses the same field name.

## 4. Methodology and validation

`methodology_description` explains that scores measure performance among
currently eligible units independently of entry ratings. It explains how
repeated encounters are limited, including which encounters share a limit and
what quantity is limited. Numeric explanations follow the base DS's quantity
and unit rules. This contract does not prescribe the calculation formula or a
specific cap value.

Validate the base and this whole-snapshot extension, then the match evidence
contract. The JSON Schema checks requiredness, types, allowed fields, and the
declared extension identity. Whole-snapshot validation additionally checks:

- Each row's count equals its included-match list length and meets its board's
  minimum, including when there are no matches.
- Repeated entry-rating definitions agree within the snapshot.
- The applicable evidence contract's count relationships hold.

The publisher guarantees that the entry requirements, eligible pool, counts,
and explanations faithfully represent the calculation. Public validation does
not rerun eligibility or require private rating values. All base public-data
exclusions apply to this extension.

## 5. Versioning and limits

Extension versions are independent of envelope and evidence versions. Published
definitions for a schema identity and version are immutable. This documentation
is version-pinned by its filename; its frontmatter tracks editorial revisions.
Semantic changes require a new extension artifact and documentation path.

A minor version may add optional fields without changing existing meanings or
requirements. Removed fields, new required fields, changed count meanings, or
other incompatible changes require a new major version. Consumers must validate
against the declared version, and must not assume support for unknown versions.
Base-only consumers may ignore extension data as permitted by the base DS.

The JSON Schema is the machine-checkable form of this document; this document
is authoritative if they disagree. It cannot check comparisons between field
values or the truth of the publisher's calculation. Other deployment policies
must publish their own effective extension rather than silently redefine this
one.
