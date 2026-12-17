# Hinnah (هينه) — working rules for this repository

## Every change is bilingual: Arabic and English (قرار المالك)
Hinnah ships in two languages. Any code you add or change must work in both:

- **No hard-coded UI text.** Put every visible string (labels, buttons, menu titles, placeholders, validation
  messages, errors, empty states, emails) in both `public/locales/ar.json` and `public/locales/en.json`
  and render it with `t('key')` from `react-i18next`. Use dotted keys grouped by area (`nav.*`, `login.*`,
  `errors.*`, `admin.*`). A key added to one file must be added to the other in the same change.
- **Arabic is the default and is right-to-left; English is left-to-right.** The layout direction follows the
  language (`LanguageDropdown.js`, `src/configs/i18n.js`, `themeConfig.direction`). Use logical spacing and
  alignment (`start`/`end`, MUI's RTL-aware props) instead of fixed `left`/`right`.
- **API errors are codes, not sentences.** Return `{ error: { code } }` and let the browser translate
  `errors.<code>`. Every new code goes into both locale files.
- **Data that users write has both languages where it names something shared**: e.g. `nameAr`/`nameEn` on
  users, tenants, plans, sections, tags. Articles themselves carry a `language` field instead.
- The platform name is **هينه / Hinnah** only (Arabic spelling هينه since 2026-12-08, before that هنّة; renamed from
  همّة / Himma on 2026-10-12). The logo is `public/images/logos/hinnah-logo.png` (also `hinnah-mark.png`). Internal
  identifiers that still say `himma` or `hinnah` (`himma_test`, `himma_session`, `@himma.local`, `icons-himma`,
  `hinnah-logo.png`) are not shown to users and stay as they are.

## Architecture
- **Frontend:** Next.js 15 (pages router) + MUI (Vuexy template). `next.config.js` proxies `/api/*` to the
  backend, so the browser only talks to the frontend's origin.
- **Backend:** Laravel 11 in `backend/` (MySQL, Redis for sessions/cache/queue). Routes: `backend/routes/api.php`.
- Two dashboards: the **super admin** dashboard (`/admin`, platform team) and, later, a **client (tenant)**
  dashboard. Business requirements: `REQUIREMENTS.md`.
- **Auth:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`. Laravel session in the httpOnly
  `himma_session` cookie; the browser never stores tokens. Changing a password bumps `users.token_version`,
  which ends that account's other sessions (`EnsureApiUser`).
- **Every API route declares its guards in `routes/api.php`:** `auth.api` (signed in), `ability:<action>,<subject>`
  (permission), `same_origin` (on every write), `not_maintenance`. Hiding a button is not a permission check.
  `same_origin` wants a JSON body, except a write with no body at all (an unfollow, a delete, a submit: the browser
  sends no Content-Type), which passes only with this site's `Origin` (fixed 2026-12-08: such writes answered
  `bad_origin`, «طلب غير صالح»). Feature tests that send no body must use `delete()`/`post()` with an `Origin`
  header, since `deleteJson()` always sets a JSON type and hides this case.
- **Permissions:** roles and rules live in `backend/config/roles.php` (checked by `App\Support\Ability`) and are
  mirrored in `src/configs/roles.js` for the UI (CASL, `src/configs/acl.js`). Change both together.
- **Input checks:** a `FormRequest` extending `App\Http\Requests\ApiRequest`; `codes()` maps each field (or
  `field.rule`) to its error code. Responses: list `{data, meta:{total, perPage, currentPage, lastPage}}`,
  item `{data}`, delete `{ok:true}` (helpers in `App\Http\Controllers\Controller`). JSON keys are camelCase,
  columns snake_case, public ids are the `cuid` column (`HasCuid`), never the numeric id.
- **Audit:** every sign-in and every change to data writes a row with `Audit::log()` (`backend/app/Support/Audit.php`).
  The `audit_logs` table is append-only: never update or delete rows.
- **Billing alerts:** `App\Billing\BillingNotifier` emails the client (one email in both languages, texts
  `email.*` in `public/locales`, read on the server by `App\Support\Locales`) and alerts staff who `manage,billing`
  in the dashboard bell (Laravel database notifications, `GET /api/admin/notifications`). Each alert is sent once
  (`billing_notices`, unique on kind + subject). Recipients: the client's `billing_email`, else its active users.
  Which alerts and the reminder days: Settings → Notifications (`Setting` group `notifications`). Mail goes to the
  log until `MAIL_*` is set in `backend/.env`.
- **Invoice PDF:** `App\Billing\InvoicePdf` (mPDF, Arabic and English on one document, texts `pdf.invoice.*`),
  served by `GET /api/admin/billing/invoices/{id}/pdf` and attached to the invoice issued, payment received and
  overdue emails.
- **Private messages (MSG-01..06):** one conversation per pair of users (`conversations.pair_key`), `/admin/messages`.
  Only the two participants can open a conversation (404 for anyone else, staff included). Moderators see a message
  only when it is reported (`message_reports`), and opening the reports list is audited. Audit rows for sent
  messages never hold the text. Blocks (`user_blocks`) stop messages both ways.
- **Smart cards (NFC + QR):** `smart_cards` (subject `cards`, `/admin/cards`). The NFC tag and the printed QR code both
  open `/c/{slug}` (`?src=nfc` / `?src=qr` feed the open counters), so details change without reprinting. Books (ISBN),
  events (with a minute-by-minute programme) and links are JSON on the card; each book and event keeps its `id` across
  saves, and every event has its own landing page `/c/{slug}/events/{id}`. Readers ask for a digital dedication or a
  signed copy (`smart_card_requests`, bell alert `card_request` to staff who `update,cards`) and subscribe to news
  (`smart_card_subscribers`). Drafts answer 404 publicly. QR images are drawn in the browser (`qrcode` package).
  Audit rows for readers' requests never hold their name or address.
- **Membership cards (بطاقات العضوية، 2026-11-29):** three kinds, `membership_cards.type` = `visitor|creator|institution`
  (Visitor / Creator / Institution Card), separate from the smart cards above and from the account's role: the card says what
  its holder may do (`config/membership.php`: `capabilities` per type, `event_access` = which types enter an event by its
  `visibility`, `targets` = what a use can point at). Same subject `cards` (`read|create|update`); no delete: a card is
  suspended, reactivated, renewed (adds days) or revoked (final), and `membership_card_logs` (append-only) keeps every
  change and every use (`visit`, `interaction`, a refused `scan`) tied to an event, article or library item. Each card has
  a unique code `HNV|HNC|HNI-XXXX-XXXX` and a QR code that opens `/m/{code}` (public: valid or not, type, end date, no name
  or email; `GET /api/public/membership/{code}` writes nothing). Staff record uses at the gate with
  `POST /api/admin/memberships/check-in` (code or the QR address); `expired` is computed from `expires_at`, never stored.
  Dashboard: Cards → Membership cards (`/admin/memberships`, one tab with its own figures per type; `/admin/memberships/{id}`
  for one card). Members see their own cards at `/me/card` (`GET /api/me/cards`; an organization's admin also sees its
  institution card). Audit rows hold the code and type, never the holder's name or email. `community` follows the
  holder (`Community::current()` when issuing). Texts `membership.*`; seeded by `MembershipCardSeeder`.
- **Membership tree (مشجرة العضوية، 2026-12-06):** the cards form a multi-level tree. `membership_cards.parent_id` is the
  card above (null = **primary member** العضو الأساسي), `root_id` the primary member's card that heads the **main
  membership** العضوية الرئيسية (its own id for a primary member), `depth` 0 for primary, and `relationship`
  (`config('membership.tree.relationships')`: spouse, child, parent, sibling, relative, employee, colleague, student,
  partner, other) how a **sub-member** العضو التابع is related to the card above. The **membership ID** رقم العضوية is
  the card's unique `code`; the **membership status** is the card's own status (a parent's status does not change its
  sub-members, but no one can be added under a card that is not valid). Rules in `config/membership.php` → `tree`:
  `max_depth` (5 levels under the primary), `max_children` per card, `child_types` (which types may go under each
  type), `members_can_add`, `members_can_transfer`. Shared logic: `App\Support\MembershipTree` (issue, transfer with
  the whole branch, tree nodes, CSV export, audit). Staff (`/admin/memberships/{id}`, tree card): `GET .../{id}/tree`
  (the whole main membership) and `.../tree/export` (`read,cards`), `POST .../{id}/members` (`create,cards`),
  `POST .../{id}/transfer` (`update,cards`; `parentId` null makes a primary member, staff only); the list filters
  `?level=primary|sub` and `stats.tree` counts total, primary and sub-members. A **member** manages only the branch
  under their own card on `/me/card`: `GET /api/me/cards/{id}/tree[/export]` (`read,profile`), `POST
  /api/me/cards/{id}/members` (`create,profile`: name, email, type, relationship; no account pick or validity; an
  email of a member account of the same community links the card to it, so that member sees it and adds their own),
  `PUT /api/me/cards/{id}` and `POST /api/me/cards/{id}/transfer` (`update,profile`, inside the branch only); anything
  outside the branch answers 404. History kinds `member_added` (on the parent) and `transferred`; audit
  `membership_card.sub_added|transferred|tree_exported` without names. Export is CSV (UTF-8 BOM) with headings from
  `membership.tree.export.*` in the tree's community. UI: `src/views/admin/memberships/MembershipTree.js`
  (+ `MemberDialog`, `TransferDialog`), texts `membership.tree.*`, errors `errors.tree_*`,
  `errors.card_parent_inactive`, `errors.invalid_relationship`, `errors.invalid_tree_parent`.
- **Library and stories (2026-11-17):** the **library** (المكتبة, under Articles) is `library_items`: books, research,
  guides and reports, one community each, with a cover, a PDF/EPUB file (`POST .../library/{id}/cover|file`, multipart)
  and/or an external link, and an optional magazine section. Dashboard: Content → Library (`/admin/content/library`,
  subject `content`; publishing needs `manage,content` and a file or link). Public: `/library` and `/library/{id}`
  (`GET /api/public/library`, opening an item counts a view). **Stories** (القصص, in the magazine) are articles with
  `kind = story` (`articles.kind`: `article|story`), chosen in the article form and the member's editor; they keep the
  normal review workflow. Dashboard: Magazine → Stories (`/admin/magazine/stories`); public: the Stories tab of
  `/magazine` (`?tab=stories`, `GET /api/public/articles?kind=story`). Texts `library.*`, `admin.library.*`,
  `magazine.tabs.*`, `magazine.stories.*`.
- **Article publication data (قرار المالك، 2026-11-26):** four separate things, never mixed:
  **content type** `articles.kind` (`article|story|research|report|study|analysis`; each but `article` has its tab in
  `/magazine`: stories, research "بحثي", reports, studies, analysis; `?tab=stories|research|reports|studies|analysis`,
  `GET /api/public/articles?kind=`); **editorial badge** الوسام `editorial_badge` (what it is about: educational, cultural,
  technical, scientific, social, economic; a fixed list in `Article::EDITORIAL_BADGES`; not the verification badge);
  **institutional classification** `classification` (`public|institutional|government|academic|professional|restricted`,
  the kind of organization; institutional and government need the client `tenant_id`); **access level** `access_level`
  (`open` everyone, `registered` signed-in members, `organization` members of the linked client, `restricted` the author
  and authorized users only; plus `followers` for members' own stories). Who may read is decided by `access_level` only
  (`Article::readable|listedFor|visibleTo`; a guest opening a `registered` article gets 403 `login_required`). A member's
  story `audience` (`public|followers|institutional`) maps to it through `Article::AUDIENCE_ACCESS`. The linked
  organization is `tenant_id`, the author or submitting body `author_name`, the review state `status`. Texts
  `admin.content.kind|badge|classification|accessLevel.*`, `magazine.tabs.*`.
- **Governance document 2.0, phase 1 (وثيقة المنصة والضوابط، 2026-12-10):** the owner's document (§5 article
  statuses, §6 sources and reliability, §7 AI). **Statuses** `draft → in_review → approved (shown as "Editorially
  reviewed" مراجع تحريرياً) → published`; from review an editor either asks for a revision (`POST .../{id}/revise`,
  reason required, status `revision_required` مطلوب تعديل: the author edits and submits again) or rejects
  (`rejected` is **final**: not editable, not resubmittable, still deletable); `withdrawn` is shown as "Suspended"
  موقوف. Rows that were `rejected` before became `revision_required` (migration `2026_12_10_000000`). Lists in
  `Article::EDITABLE_STATUSES|DELETABLE_STATUSES`. **Simple review (owner's request, 2026-12-16):** an editor
  publishes straight from `in_review` (`publish` accepts `in_review|approved`), with one tick that confirms the
  whole publishing checklist (`PolicyChecklistDialog`); the compliance check is optional (only a `non_compliant`
  result blocks) and approving first is still possible in the API. The dashboard offers Publish (also a button on the
  row), Ask for changes and Reject first. Submitting an article (`/write` or the dashboard) alerts the community's
  editors (`manage,content`) in the bell: `ReviewAlert::toEditors('article_submitted')`, link to
  `/admin/content/review`. **Nature of the text** `articles.nature`
  (`opinion|news|information|analysis`, not the content type `kind`) and the writer's **AI disclosure**
  `articles.ai_use` (JSON list of `writing|editing|translation|media`, empty = no substantial use), both in the
  dashboard form and `/write` (trait `ArticleDisclosure`; left out, they stay; UI `src/views/site/disclosure`).
  **Last update:** publishing again keeps the first `published_at`, sets `revised_at` and appends the editor's
  optional `note` to `articles.corrections` (`[{note, at}]`, at most `Article::MAX_CORRECTIONS`), shown under the
  article as "Updates and corrections". **Badges** (§6 texts, `badges.*`): Verified Author / Verified Institution
  are the blue tick (`VerifiedBadge kind='person|organization'`), Editorially Reviewed is
  `Article::isEditoriallyReviewed()` (published and `reviewed_by` set; `editoriallyReviewed` in the reader API,
  `ReviewedBadge`), never "peer reviewed". Report reasons gained `error` and `plagiarism`. Phases 2-4 (verification
  documents and appeals, media licences, policy pages) are not built yet.
- **Editorial and media policy (سياسة التحرير والإعلام، 2026-12-13):** built on the statuses, compliance check, sources
  and AI disclosure above. Each article declares (shared request trait `ArticleMediaPolicy`, dashboard form and `/write`,
  left out = unchanged; UI `src/views/site/disclosure/MediaPolicyEditor.js`): **credits** `articles.credits`
  (`[{role, name}]`, roles `Article::CREDIT_ROLES` writer|photographer|illustrator|videographer|translator|source, at
  most 20), **filming and publishing consent** `media_consent` (`not_applicable|obtained|pending`), **minors**
  `involves_minors` + `guardian_consent`, **rights** `rights_status` (`original|licensed|permission|public_domain`,
  licensed and permission need `rights_note`) and, on paid content (`is_sponsored`), `sponsor_name` (required).
  `Article::policyBlocker()` returns the first code that forbids approving or publishing (`media_consent_pending`,
  `guardian_consent_missing`, `rights_permission_missing`, `sponsor_name_required`). **Publishing checklist**: approve
  takes `policyChecks` (`ApproveFormRequest`, items `Article::POLICY_ITEMS`); `requiredPolicyItems()` = sources, rights,
  consent always, plus `minors`, `advertising`, `ai_review` when they apply; a missing one answers 422
  `policy_checklist_incomplete`. The ticks, who and when are `policy_checks|policy_checked_by|policy_checked_at` and in
  the `article.approved` audit row. Editing the text or any `Article::POLICY_FIELDS` clears them and sends an approved
  article back to review (`resetPolicyIfChanged()`, audit `policyChanged`); restore clears them too. An article approved
  before the checklist existed ticks it at publish (`PublishFormRequest` takes `policyChecks`). Readers
  (`toReaderArray`) get `credits`, `isSponsored` + `sponsorName` («محتوى مدفوع · برعاية …», `SponsoredLabel`) and
  `aiHumanReviewed` (AI used and `ai_review` ticked), never the consent or minors details. **Editorial log**: `GET
  /api/admin/content/articles/{id}/history` and `GET /api/admin/content/editorial-log` (`read,content`, community-scoped,
  `?action|search|from|to`), from the audit log (`article.*`, `article_review.*`, `ai.*` rows of the community's
  articles and review forms; `EditorialLogController::editorial()`), without IPs. UI: `PolicyChecklistDialog` (approve,
  and publish when `policyCheckedAt` is empty), the article details' policy section and history (`ArticleHistory`),
  Content → Editorial log (`/admin/content/editorial-log`). Texts `policy.*`, `editorialLog.*`; tests
  `tests/Feature/Content/MediaPolicyTest.php`.
- **Policies section (السياسات والضوابط الإعلامية والتحريرية، 2026-12-13):** a public reference for writers, editors
  and contributors: `/policies` (cards by role, all pages) and `/policies/{slug}`, slugs `editorial` (the nine controls
  above), `uae-law` (Media Regulation Law 55/2023 and the Media Council's content standards, personal data 45/2021,
  privacy and rumours 34/2021, copyright 38/2021, child rights 3/2016, anti-hatred 34/2023, the advertiser permit;
  each with "how Hinnah applies it"), `writers`, `editors`, `contributors`, `advertising`, `ai`. Static texts
  `policies.{slug}.title|summary` and `policies.{slug}.{section}.title|text|practice`; the page list, icons and
  sections are in `src/views/site/policies/policies.js`, with `POLICIES_REVIEWED` (the date the texts were last
  checked against the law: update it, and the texts, when a law changes). Every page says the official texts prevail
  (`PolicyNotes`). Linked from the footer, the dashboard menu (Content → Policies, new tab), the writer's and the
  dashboard's media policy fields (`MediaPolicyEditor guide`) and the publishing checklist.
- **Owner's requests of 2026-12-08** (each in both languages and both communities):
  - **Article sources** (المصادر): `articles.sources` JSON, a list of `{title, url}` only (the owner asked on 2026-12-09
    to drop type, author and quote; older rows may still hold them and are ignored), at most `Article::MAX_SOURCES` = 30,
    set in the dashboard's article form and the
    member's editor `/write` (shared rules `App\Http\Requests\Concerns\ArticleSources`; left out, they stay). Shown under
    the article (`src/views/site/sources/SourcesList.js`; editor `SourcesEditor.js`). This is not the older single
    `source` field (where a republished piece comes from). Texts `sources.*`, errors `errors.invalid_source_*`.
  - **Membership number in an organization** (رقم العضوية في الجهة): `users.member_number`, 1, 2, 3 … per `tenant_id`
    (unique together), given by `User::saving` when someone joins an organization, dropped when they leave, shown as
    four digits (`memberNumberLabel()`, `memberNumber` in the API): the organization's people tab, the member's own
    `/me/profile` (not the public profile). Not the membership card's code (`HNV|HNC|HNI-…`).
  - **Followers lists:** `GET /api/me/followers` (the member's own, on `/me/profile`) and
    `GET /api/public/followers/{person|organization}/{key}` (the followers count on `/u/{handle}` and `/org/{slug}`
    opens it: `FollowersButton`, `FollowersList`). Active member accounts only, newest first.
  - **Magazine issues:** `issues.views` (every opening of `/api/public/issues/{n}`) and `issues.visitors` (once per
    account, or per hash of address and browser in `issue_visits`; no raw IP kept), `issues.downloads`. **Comments** on
    an issue: `comments.issue_id` (with `article_id` null), written by signed-in readers
    (`POST /api/public/issues/{n}/comments`), moderated in the same queue (Content → Comments, `?on=issues`), listed
    approved only (`GET .../comments`). **PDF**: staff with `update,magazine` upload it
    (`POST|DELETE /api/admin/magazine/issues/{id}/pdf`) to the **private** `local` disk; signed-in readers download it
    (`GET /api/public/issues/{n}/pdf`, `auth.api`), guests see a sign-in button. "Subscribed" here means a signed-in
    account. UI `src/views/site/magazine/IssueExtras.js`, columns in `/admin/magazine/issues`. Texts `magazine.figures|
    pdf|comments.*`, `admin.magazine.issues.*`.
- **Magazine design system (owner's guide "HINNA Editorial Design System", 2026-12-12):** tokens in
  `src/views/site/magazine/design.js`: maroon `#6B0F26` (headlines, drop caps, progress bar), gold `#C5A059` (pull
  quotes, contents numbers, rules), charcoal `#1A1A1A` (text), white; headlines Amiri / Playfair Display, text Noto
  Naskh Arabic / Source Serif 4 (`_document.js`); `maroonInk` lightens maroon in night mode. The issue book
  (`IssuePages.js`, pages on a 12-column grid): white cover with the logo, issue number and date at the top, one
  picture and one maroon headline with cover lines; contents in two columns (sections | titles, summaries, gold page
  numbers that turn to the page); a spread per feature (picture on the top half, headline, standfirst | 8 columns of
  text with a drop cap and a 4-column margin for the writer and the `pullQuote`, the first "> " quote, from
  `GET /api/public/issues/{n}`); pieces under 400 words (two or more, never the first) as 3-column cards; every inner
  page has the footer (logo, section, page number). In two-page view the open spread shows pages cursor-1 and cursor,
  and the closed back cover is cursor = total (`FlipBook.js`). The article page `/stories/{id}`: 8 + 4 columns from
  `lg` (margin: writer and the first quote), one column below; maroon top progress bar (`ReadingProgress`), reading
  tools (text size kept in `localStorage`, day/night = the site's mode: `ReaderTools`), drop cap and gold pull quotes
  (`StoryBody`), and a closing card (`ClosingCard`: `authorBio`, follow, `nextInIssue` from
  `GET /api/public/articles/{id}`). Arabic drop caps use zero-width joiners (`splitDropCap`). Texts
  `magazine.snapshots|otherSection|progress`, `site.story.reader|closing.*`.
  - **Knowledge Repository – Articles** (مستودع المعرفة / المستودع المعرفي للمقالات) replaces the word "library" on the
    site and in the menu; it stays at `/library` (`src/pages/library/index.js`, tabs `?tab=articles|saved|books`; the
    books and references tab is the old library, `LibraryBooks.js`). `App\Http\Controllers\Api\Site\RepositoryController`:
    `GET /api/public/repository` searches published articles (`Article::listedFor`) of the community, or `language=en|ar|
    all` (both communities, the one place they mix); smart search splits `q` into up to six words, each required, ordered
    by where it is found (title 5, summary and author 3, text 1); filters `sectionId` (the specialty, with counts in
    `facets.sections`), `kind`, `badge`, `access=open|registered`, `author`, `from`/`to`, `hasSources`, `reliability=high`,
    `saved`; `sort=relevance|newest|oldest|reliable`; 12 a page with numbered pages. **Saved articles** (المفضلة):
    `article_bookmarks`, `POST|DELETE /api/public/repository/{id}/save` (signed in; audited `bookmark.saved|unsaved`).
    **Reliability** is computed, never stored (`Article::reliability()` and the same rule in SQL
    `reliabilityScoreSql()`): one point each for editorial review (`reviewed_by`), sources, a verified writer or
    organization, and `compliance_result = compliant`; high ≥ 3, medium 2, basic below; shown on the list and the
    article page (`ReliabilityChip`). **Knowledge assistant**: `POST /api/public/repository/ask` (signed in) picks the
    eight best-matching articles and asks Gemini (`AiAssistant::KNOWLEDGE_TASK` = `knowledge`, outside the AI Center's
    task list, on whenever AI is on, same daily limit, an `ai_usages` row and an `ai.used` audit row without the
    question); the answer keeps only article ids it was given. Texts `repository.*`, `library.*`.
- **AI Center (مركز الذكاء الاصطناعي، 2026-12-05):** REQUIREMENTS.md §8 and §11.2 on Google Gemini
  (`App\Ai\Gemini`: `generateContent` with a JSON schema; key `GEMINI_API_KEY` in `backend/.env` only, never in git
  or docs; `config('services.gemini')`). `App\Ai\AiAssistant` holds thirteen tasks, each one prompt and one schema, answered
  in the community's language: writer tasks `titles|improve|summary|tags|questions|quiz|worksheet|precheck|review|rights`
  (members may use them; added 2026-12-12: `worksheet` = the educational assistant's objectives, activities and worksheet
  with answers, `review` = the content reviewer's repetition, contradiction and error findings, `rights` = the rights
  reviewer: quotes and their sources by the model, plus text similarity measured on the server by `App\Ai\Similarity`
  (five-word runs against the community's last 500 published open/registered articles, never the article itself; 30 %
  makes the result at least `warn`, 60 % `fail`). AI Center tabs: writer, education, check)
  and editor tasks `compliance|editor_report|issue_draft` (the issue draft reads the community's articles published in the
  last 30 days that are open to everyone, `access_level = open`, and keeps only ids it was given). AI only suggests: nothing changes an article. Reading time is computed,
  and the audio version (AI-W-06) is the browser's speech synthesis (`src/views/ai/ListenButton.js`), nothing sent.
  Routes: `GET /api/admin/ai/status` (`read,ai_agent`), `POST /api/admin/ai/run` (`create,ai_agent`: super admin and
  platform editor; the auditor reads only), `GET /api/admin/ai/usage[/{id}]` (`read,reports`), `GET|PUT
  /api/admin/settings/ai` (`settings`), and for writers `GET /api/me/ai/status` + `POST /api/me/ai/run` (`create,stories`,
  writer tasks, own stories only, 404 otherwise). Input is an `articleId` of the request's community or a pasted
  `title`/`body`. Every run, answered or failed, is a row in `ai_usages` (append-only: who, task, article, model, tokens,
  the generated `result`, never the text sent) and an audit row `ai.used|ai.failed` without the text (AI-P-02).
  Settings → AI (`Setting` group `ai`): on/off, model (`AiAssistant::MODELS`), writers on/off, daily limit per person,
  tasks offered. Pages: `/admin/ai-agent` (tabs of §8.8), `/admin/reports/ai`, `/admin/settings/ai`, and the
  "AI assistant" button in `/write` (`src/views/ai/AiAssistantDialog.js`; "Use" applies a title, summary, body or
  section). Shared result view `src/views/ai/AiResult.js`. Error codes `errors.ai_*`, texts `ai.*`, `admin.ai.*`,
  `admin.settings.ai.*`, `admin.reports.ai.*`; the policy text is `ai.policy`. Tests fake Gemini (`Http::fake`).
  `next.config.js` raises the proxy timeout to 120 s (a run that falls back across models can take that long).
  **Speed (owner's request, 2026-12-17: "answers in a fraction of a second"):** the default model is
  `AiAssistant::DEFAULT_MODEL` = `gemini-3.1-flash-lite` (about 2 to 4 s a task; `gemini-3.5-flash` took 20 to 120 s,
  measured 2026-12-17; Settings → AI marks each model fast or slow; `GEMINI_MODEL` in `.env` is no longer read).
  `App\Ai\Gemini` uses `streamGenerateContent` (SSE) with the least thinking each model accepts (`Gemini::THINKING`),
  hands over to the next fast model when one is busy or silent for 8 s (`FALLBACK_MODELS`, then the first once more,
  within 100 s), and keeps every answer in the cache for 24 h by model, prompt and schema (`fresh: true` asks again;
  a cached answer still writes its `ai_usages` row, with 0 tokens, and its audit row; `cached` in the answer). Output
  lists are bounded (`maxItems`). A request with `Accept: text/event-stream` to `/api/admin/ai/run`, `/api/me/ai/run`
  or `/api/public/repository/ask` gets the answer while it is written (`App\Ai\AiStream`: events `text`, `restart`,
  `done`, `error`; `X-Accel-Buffering: no`); the UI reads it with `src/views/ai/streamAi.js` and shows the seconds
  and the texts so far (`AiLivePreview`), then the result with «إجابة جديدة» (`ai.again`). The rights check's
  similarity keeps each article's five-word hashes in the cache by a hash of its text (`Similarity::fingerprints`):
  about 2 s for 500 articles before, 0.1 s after. Texts `ai.live.*`, `ai.again`, `ai.cached`,
  `admin.settings.ai.modelHelp|fast|slow`.
- **Multilingual assistant (المساعد متعدد اللغات، 2026-12-12):** a **published** article can get one copy in the other
  community, translated by Gemini (`AiAssistant::TRANSLATE_TASK` = `translate`, outside the task list like `knowledge`,
  on whenever AI is; the text keeps its marks). Shared logic `App\Support\ArticleTranslation`: the copy is a **draft**
  in the other language with the same author, kind, section, access level, sources and tags, `ai_use` plus
  `translation`, and `articles.translation_of_id` = the original (unique: one copy per article, either way). It goes
  through that community's review like any article. The writer: `POST /api/me/stories/{id}/translate`
  (`create,stories`, own stories only, button «انشره بالإنجليزية» on `/me/stories`, then `/write/{copy}`; editing the
  copy keeps its language). Editors: `POST /api/admin/content/articles/{id}/translate` (`create,content`, staff of
  both communities only: `translation_other_community` otherwise). `translation` `{id, language, status}` is on the
  story and dashboard arrays; the reader API gives `{id, language}` once the copy is published (chip «اقرأه
  بالإنجليزية» on `/stories/{id}`). Errors `translation_not_published|translation_exists|translation_other_community`,
  `ai_text_too_long`; audit `article.translated` and `ai.used|ai.failed` without the text. Texts `site.mine.translate.*`,
  `site.story.readIn.*`, `admin.content.translation.*`.
- **Language communities (قرار المالك، 2026-11-15):** Hinnah is two communities, like Quora's language sites:
  Arabic at `/`, English at `/en/...` (Next.js `i18n` routing in `next.config.js`; the path is both the interface
  language and the community, in the dashboard too: the English community's dashboard is `/en/admin`, in English).
  Every API call sends the path's language as `X-Community` (`src/configs/community.js`); in `/admin` the top-bar
  `CommunitySwitcher` replaces the language menu and reloads the page on the other path. The server reads it with
  `App\Support\Community::current()`. `community` (`ar|en`) is on tenants, users, tenant requests,
  events, issues (numbers count per community) and smart cards; an article's `language` is its community.
  Billing, plans, sections, tags, landing, settings and the audit log are shared. A member account belongs to one
  community (signing up or a join request from `/en` makes an English one; the other community needs a new
  account); members follow and message only inside it, and their stories take its language. Staff have
  `community` null (both) or are limited to one in Users; limited staff always get theirs, and `EnsureCommunity`
  (`community` middleware on `/api/admin`) answers 404 for a record of the other one. A new dashboard list must
  call `Community::scope()` and a new record must take `Community::current()`. Forms ask for names and texts in
  the community's language only (no "name in English" field on the Arabic side): show `inLanguage('name', lang)`
  with `formLanguage(record)` and send `onlyLanguage(...)` (`src/configs/community.js`); the FormRequest lists
  the field in `BILINGUAL` and `ApiRequest` copies it into the other language.
- **Production MCP server:** `tools/himma-vps-mcp` (`himma-vps` in `.mcp.json`, README there): SSH, SFTP and the
  database of hinnah.ae, plus `hinnah_status` (services, `/` and `/en`, public API, log errors), `hinnah_artisan`
  (risky commands need `confirm: true`) and `hinnah_overview` (figures per community and the live broadcasts). When a
  new table gets `community`, or the broadcast rules in `BroadcastReadController` change, update `hinnah.js` too.
- **Tests:** every route gets Feature tests in `backend/tests/Feature` (401, 403, 422 code, success, audit row).
  They run against the separate `himma_test` database.
- **Public home page** at `/` (`src/pages/index.js`, frame `src/views/site`, contact email in `src/configs/site.js`).
  Signed-in members see the stories feed only. Guests also see the landing sections, laid out after the bold
  editorial style of dubai-it.ae (owner's choice, 2026-11-17: its structure and look, **not** its texts; Hinnah's own
  texts as a digital platform for writers): hero with one highlighted phrase, black scrolling tagline strip, about +
  three features, real figures of the community (published stories, magazine issues, sections),
  four cards into the site, plans (`PricingSection`, managed in Landing page → Plans), testimonials, and a closing
  call to organizations with **اطلب انضمام جهتك** (`/join`) and **دخول الجهات** (`/login?type=organization`).
  Sections: `src/views/site/landing/GuestSections.js`; texts `site.hero.*` and `site.home.*`. Photos (Dubai,
  reading, writing) are Unsplash-licensed files in `public/images/landing`, credited in `CREDITS.md` there. Sign-in sends users
  to `getHomeRoute()`, never back to `/`.
- **Plans on the home page (قرار المالك، 2026-11-17):** priced in UAE dirhams (AED), monthly: the free plan, the
  basic plan (individuals and writers, 100 / 1,200 a year; hidden from the site on the owner's request, 2026-11-17),
  the professional plan (authors, researchers and content
  creators, 199 / 1,990 a year) and the institutions plan (1,500, monthly only, services and target audiences).
  Content in both languages is in `LandingSeeder::plans()`, applied once with prices by the migration
  `2026_11_17_000000_add_yearly_price_to_plans`. `plans.yearly_price` is display only (the "or … a year" line,
  edited in Landing page → Plans); billing still charges `price` per `interval`.
- **Live broadcasts:** `src/views/site/HomeBroadcasts.js` is no longer shown on the home page (owner's request,
  2026-11-17); the component and its API stay. Data from `GET /api/public/broadcasts` (`Site\BroadcastReadController`): public
  online/hybrid events of the request's community, `{live, upcoming, recordings}`, each with its organization (null
  = the platform). Stream link only while live, recording only after it ended (`ProfileController::broadcastArray`).
  Texts `site.broadcasts.*`.
- Icons used by Hinnah code are bundled into `src/iconify-bundle/icons-himma.js`; run `npm run build:icons:himma`
  after adding an icon (the source folders are listed in `bundle-himma-icons.js`).
- Sidebar: `src/navigation/vertical/index.js`. Each item has a translation key and the CASL subject that
  gates it. Sections without a page yet render `src/pages/admin/[...slug].js`.
- The remaining Vuexy demo pages (`/apps/*`, `/dashboards/*`, `/ui/*`, ...) are reference only and are
  reachable by `super_admin` alone. `src/@fake-db` still mocks their data; never use it for Hinnah features.

## Commands
Frontend (repo root):
- `npm run dev` — Next.js on http://localhost:3000. On the owner's machine (project on a hard disk) dev mode
  compiles each page on first visit: ~60 s to start and ~50 s for the first `/admin` page.
- `npm run fast` (`scripts/fast.js`) — serves the production build in `.next-prod` with `next start`; every
  page opens in ~0.01 s. It builds first (~4–5 min, lint skipped) only when there is no finished build or a file
  in `src/`, `styles/`, `next.config.js`, `package*.json`, `jsconfig.json` or `.env*` is newer than
  `.next-prod/BUILD_ID`; otherwise it starts at once. `npm run fast -- --build` forces a build; other arguments go
  to `next start`. Use this to *use* the site and the dashboard. `next.config.js` picks the folder by phase, so the
  dev server's `.next` cache is never overwritten. Demo pages that call the mocked API in `getStatic*` import
  `src/@fake-db` themselves, because `next build` runs them without `_app.js`.
  Measured 2026-12-13 (owner: "the magazine takes 3 minutes to open"): under `npm run dev` the first `/magazine`
  took 134 s and the first `/magazine/{n}` 30 s (Turbopack compiles each page on first visit, on the hard disk),
  while hinnah.ae opens them in ~3 s. Slow local pages mean `npm run dev`, not the page; Turbopack's persistent
  cache is canary-only in Next 15.4, so it cannot be turned on here.
- `npx prettier --write <files>` — format. `npm run lint` / `npm run build` currently fail on a Babel version
  mismatch inherited from the template (see SETUP.md).

Backend (`backend/`, needs MySQL and Redis running):
- `composer dev` — API on http://127.0.0.1:8000 + queue worker + scheduler
- `php artisan migrate` — apply schema changes; `php artisan make:migration <name>` to add one
- `php artisan db:seed` — create the first super admin from `SEED_ADMIN_*` in `backend/.env`, plus local test
  data for every section (safe to rerun; `EnglishCommunitySeeder` adds the English community's `en-*@hinnah.test`
  accounts and content): clients, join requests, one staff account per role
  (`sales|finance|editor|broadcast|support|auditor@himma.local`, password `SEED_DEMO_PASSWORD` or else
  `SEED_ADMIN_PASSWORD`), client users, plans, subscriptions in every state, invoices, payments, bell alerts,
  content and events. Billing rows are created directly, so seeding sends no emails.
- `php artisan test` — run the tests (database `himma_test`)
- `vendor/bin/pint <files>` — format PHP
