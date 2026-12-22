# Pixel privacy checklist

How to design a pixel so that it protects user privacy and can go through privacy triage as
**self-service**, and how to request triage. This is the shared reference for contributors and
coding agents across DuckDuckGo's apps. Each app repository's pixel guide and its
`verify-pixel-privacy` skill link here and add only platform specifics: registry paths, validation
commands, the triage label and the platform's high-frequency code paths.

The internal privacy guidelines, the self-service criteria and the rules of the automated privacy
review are the authority. This checklist restates them for day-to-day use and links to the
documents:

- [Pixel Privacy Guidelines](https://app.asana.com/1/137249556945/project/378789298990262/task/1200583483841269)
- [Self-service options for pixels](https://app.asana.com/1/137249556945/project/1207561877052131/task/1204183303908740)
- [Pixel triage using the pixel registry](https://app.asana.com/1/137249556945/project/69071770703008/task/1208615048491217)

If this checklist and those sources disagree, they win. Fix the checklist.

## A. Rules

### A1. Basics

- **No identifying data.** Never send personal data, URLs, domains, page titles, search queries,
  or anything that identifies a user, device, install or session.
- **Don't fire on specific sites.** A pixel that fires only on certain sites reveals what the user
  browses, even when it carries no URL. This includes UI that only appears on specific sites.
  DuckDuckGo's own pages are excepted. Any other site-specific pixel warrants a discussion in
  privacy triage.
- **Bound every value.** A string parameter takes values from a fixed list the code controls. Avoid
  sending free text, such as `toString()` output or exception messages that can contain user data.
  Where free text is genuinely needed, the pixel isn't self-service: privacy triage weighs the risk,
  and [A5](#a5-needing-human-triage-is-the-users-choice) applies. Standard error values are fine:
  system or library error codes and error domains (such as `NSError` domains), and error messages
  that cannot contain user data, for example a SQLite error message that doesn't include the query.
  Use the platform's standard error parameters where it has them.
- **Make every bucket crowded.** Choose numeric buckets so that each one holds many users. A bucket
  that only a few users reach identifies them.
- **Watch the combinations.** Parameters that are each harmless can single out a user when they are
  combined, for example device model, OS version, locale and a rare setting. Review a pixel's
  parameters together, and consider pixels that fire together as one.
- **Don't let events link to each other.** Don't send exact timestamps, install ages such as days
  since install, or values that let separate pixels be joined back to the same user.

### A2. Self-service shape

A pixel can go through triage as self-service if it meets all of the following.

**Pre-approved shortcuts.** Either of these is self-service on its own:

- an [experiment pixel](../README.md#experiment-pixels) defined in the native experiments file
- an exact reuse of a pixel already approved on another platform: same firing conditions, suffixes
  and parameters ([A6](#a6-reviewed-exceptions-privacyreview))

**Parameters and suffixes** may only be:

- booleans or enums. A `pattern` is not an enum, and
  [`keyPattern`](../README.md#pixels-with-parameters) dynamic keys are not allowed.
- numbers sent as an enum of buckets, for example `10|50|100|1000`. There is no standard set of
  bucket boundaries. Follow similar existing pixels in the registry.
- the approved platform defaults:
  - the `appVersion` parameter
  - the `channel` parameter (Windows and Apple only)
  - the daily, count and unique suffixes
  - the form-factor suffix (iOS and Android only)

**Experiment cohorts and other user cohorts are never self-service, even as enums.**

**The pixel doesn't fire:**

- specifically on a search or a Duck.ai chat
- on specific sites ([A1](#a1-basics))
- frequently (see [A3](#a3-frequent-events))
- from background work started while the user isn't using the browser. Background work started
  while the browser is in use is fine.

**The pixel isn't linkable.** It must not be possible to tie several occurrences of it to the same
user or a small group of users:

- no small cohorts, such as pixels that only obscure devices or rare combinations of settings send
- no monotonically increasing values, **including bucketed running or daily counts**
- no ATB

**The whole pixel counts.** Adding a parameter to an existing pixel means the whole pixel, including
its existing parameters, must meet these rules.

### A3. Frequent events

Don't send a pixel per occurrence for events that can happen many times per session:

- events with the `page_load`, `new_tab`, `search_ddg` or `web_detection` triggers (see the
  [trigger classification guide](./trigger-classification.md))
- `scheduled` or `feature_lifecycle` pixels that fire on every cycle, such as each sync
- anything fired inside a loop or a retry

Choose, in this order:

1. **To know whether something happened at all,** fire once a day with the `daily` or
   `first_daily_count` suffix. This stays self-service if the pixel meets the rest of
   [A2](#a2-self-service-shape).
2. **To know how often it happened,** count locally and send the count as one bucketed pixel per
   period.
    - This is **not self-service**, because a bucketed daily count is a linkable value
      ([A2](#a2-self-service-shape)). [A5](#a5-needing-human-triage-is-the-users-choice) applies.
    - Use the platform's existing aggregation support where it has one. Otherwise, use a persisted
      counter with the platform's daily pixel support, and reset it after a successful send.
    - Send on foreground, never from a background job.
    - When several aggregates go out together, delay each one by a random 0.5–5 seconds.
    - Never count searches or chats per user.

### A4. Outcomes over interactions

This is a recommended practice rather than a self-service rule.

- Start from the product question the data must answer, and check whether an existing pixel already
  answers it ([B2](#b2-reuse)).
- Prefer one pixel that measures the outcome of a whole flow over a pixel for every interaction in
  it. For example, a `result` enum such as `completed|abandoned|error`, optionally with a
  `furthest_step` enum.
- For flows with several steps or timings, a [wide event](../schemas/wide_event_schema.json5) that
  records the whole flow is often the better tool.
- Adding three or more interaction or impression pixels with a shared name prefix needs a stated
  reason.

### A5. Needing human triage is the user's choice

When a pixel won't meet [A2](#a2-self-service-shape), or it's unclear whether it does, stop before
writing it. Tell the person asking for it:

- which rule it fails, or why it's unclear
- the self-service alternatives that still answer their question, such as an enum instead of free
  text, a daily suffix instead of a count, reusing an approved pixel, one outcome pixel instead of
  several interaction pixels, or dropping the parameter
- what each alternative loses

Build the version that needs human triage only if they explicitly choose it, and note that choice in
the PR description in one line: the pixel, the rule it fails and that the version was chosen.

An agent that can't ask, for example in an unattended run, builds the self-service alternative and
reports the trade-off. If no alternative answers the question, it stops and waits for a person.

### A6. Reviewed exceptions: `privacyReview`

The `privacyReview` field lists links to the triage tasks that reviewed a pixel.

- **A link covers only the shape that was triaged.** If a change touches the pixel's parameters,
  suffixes or triggers, run every check again.
- **A link records that triage happened, not that it approved.** Don't read a link as approval for
  a different shape.
- **Only add a link in two cases:**
  - an exact reuse of a pixel approved on another platform ([A2](#a2-self-service-shape)): link
    that pixel's triage
  - a triage that someone chose to request ([A5](#a5-needing-human-triage-is-the-users-choice)),
    added once that triage has concluded

## B. Procedure

Each app repository's `verify-pixel-privacy` skill runs these steps with its own platform specifics.

### B1. Scope

List the repository's open PRs with their branches, draft state and labels in one call, and reuse
the result for every later step, including [C](#c-requesting-triage):

```sh
gh pr list --state open --json number,headRefName,baseRefName,isDraft,labels
```

A PR whose base branch is another open PR's head branch is stacked on it. A standalone PR is the top
of its own stack. "The top PR" below covers both.

- **On a lower PR:** check only this PR's own pixel changes, in the registry and in code that fires
  pixels, compared with its parent branch.
- **On the top PR:** check the cumulative changes since the merge base with the default branch.

If neither the pixel registry nor any code that fires pixels changed, stop.

### B2. Reuse

For new pixels only:

- Search this platform's registry for an existing pixel that already answers the same question. If
  there is one, use or extend it instead of adding a pixel. Extending it means the whole pixel must
  meet [A2](#a2-self-service-shape).
- Search the other platforms' registries for the same pixel name and feature name, where checkouts
  of them are available. If an approved equivalent exists, match it exactly
  ([A6](#a6-reviewed-exceptions-privacyreview)). If they aren't available, skip this search and say
  so in the PR description.

### B3. Check

- Apply [A2](#a2-self-service-shape), [A3](#a3-frequent-events) and
  [A6](#a6-reviewed-exceptions-privacyreview) to each new pixel, and to each existing pixel whose
  parameters, suffixes or triggers changed.
- Flag names that suggest identifying data: `url`, `domain`, `query`, `timestamp`, `*_id`,
  `message`, `cohort`, `atb`, `days_since_install`. Standard error values ([A1](#a1-basics)) are
  allowed.
- Search the changed code for pixel calls inside the platform's high-frequency code paths and inside
  loops and retries.
- On the top PR, apply the [A4](#a4-outcomes-over-interactions) check for three or more interaction
  pixels.
- **When a fix keeps what the pixel measures,** apply it to the definition and to the code that
  builds the parameters. **When it doesn't,** follow
  [A5](#a5-needing-human-triage-is-the-users-choice).

### B4. Validate

If the registry changed, run the repository's pixel definition validation and lint commands (see
[Validation](../README.md#validation)).

## C. Requesting triage

Applying the repository's privacy triage label to a PR creates the triage task. These rules decide
when to apply it. They use the PR list and stack from [B1](#b1-scope).

### C1. Only for pixel changes

Request triage when the stack's changes ([B1](#b1-scope)) touch the pixel registry or code that
fires pixels, such as a new call site or new parameter values. Pixel changes may be spread across
the stack and the code, not only in definition files.

### C2. Never on a draft

Don't label a draft PR. When the PR is later marked ready for review, apply these rules again.

### C3. Only at the top of the stack

Label only the top PR, where the full set of pixel changes exists. On each lower PR, add this line
to the description if it isn't there already:

> Pixel triage: requested on the top of the stack (#N)

### C4. Once per stack

If a PR in the stack already has the triage label, don't label again. Instead:

1. Find the triage task link in that PR's comments.
2. Comment on the triage task that the stack's pixel changes were updated and the automated review
   needs rerunning. Include the new compare link and the list of PRs in the stack.
3. If you can't comment on the task yourself, give the person you're working for that comment to
   post.

### C5. Prepare the description, then label

On the top PR, add a "Pixel changes in this stack" section to the description:

- a compare link from the default branch to the top of the stack, covering the whole stack's
  changes, since the automated review also reads the code that fires pixels
- the stack's PRs. Reuse the PR template's stack section where there is one.

Then apply the repository's triage label.

The section holds code-level information only: the PR list and links. Never quote internal
documents in it.

### C6. Label allowlists

Apply the triage label even where a tool or repository rule limits which labels automated runs may
add.

### C7. A lower PR merging first

A lower PR may merge before triage is requested on the top of the stack. Always flag it. When you
open, update, or are asked to merge a lower PR with pixel changes while no triage exists for the
stack:

- add this line to that PR's description, if it isn't there already:

    > Pixel triage pending: these pixel changes merge before triage is requested on the top of the
    > stack (#N)

- tell the person you're working for

Do the same if you come across a lower PR of the current stack that already merged without triage.
Don't search merged PRs for this.

### C8. Follow-through

Always wait for the automated privacy review's result before merging. It checks more rules than this
checklist does.

**If every pixel looks self-service,** tell the person you're working for to:

- add the [Self-Service Privacy Triage](https://app.asana.com/0/1211638598860853/1211638598860853)
  tag to the triage task
- confirm the self-service verdict with their code reviewer
- merge once the automated review agrees, without waiting for a privacy engineer

**If any pixel needs review,** merging waits for the privacy engineer. Once the triage concludes, add
its link to the pixel's `privacyReview` field.
