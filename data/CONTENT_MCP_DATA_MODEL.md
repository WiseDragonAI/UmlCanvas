# CONTENT MCP DATA MODEL (Source of Truth)

Last updated: 2026-04-26
Status: Draft v0.1 (directional but implementable)

## 1) Objective
Create one central SQLite database used by DroidFleet as the canonical registry for:
- all content posts (meme, carousel, short, reel, long video, clip)
- all accounts and auth mappings
- all KPI analyses per platform-specific metric set
- all lead-producing interactions, including social messages, calls, email replies, and CRM webhooks
- all response-task and lead-operation lifecycle state
- campaign budget and Ads Manager spend/cost tracking through KPI collection

This DB is the cross-repo source of truth for content operations.

## 1.b) V1 Contract (explicit)
V1 must support real operations across:
- Instagram, TikTok, X, Facebook, YouTube, Reddit
- organic posting + paid delivery + message/comment ingestion APIs
- platform-local single identity tracking for participants and threads
- source-agnostic interaction tracking so comments, DMs, calls, email replies, and CRM events share one ingestion contract

Validation rule for V1:
- a cold-start Codex agent can publish, read comments, ingest one non-social lead event, and retrieve the same post/thread/lead interaction state through MCP methods without mocks.

## 2) Core Rules
- One logical post is the content object; scheduling and platform-specific execution are tasks, while delivery results are stored as delivery events.
- Post type is a free text label on `post`, not a canonical enum or taxonomy table.
- Platform-specific KPIs are normalized through metric definitions.
- Tokens are centralized in DB metadata (encrypted-at-rest policy required).
- SQLite file is versioned through GitFS workflow.
- Interaction state must be first-class (not ad-hoc chat logs or raw webhook blobs).
- `interaction` is the generic source-event contract. It does not own work; `pipeline_stage_run` links to an interaction only when a pipeline creates accountable work from that event.
- `social_message`, calls, email replies, and CRM events are subtype/evidence records linked to `interaction` when source-specific fields must be preserved.
- Every lead-operation task created from an inbound event must resolve to one `interaction_id`, one `lead_id` when identity is available, and one task-owned `payload_json` validated by `payload_contract_key`.
- Task model is fully generic and can represent social, app, agent, reviewer, Slack, WhatsApp, or future sources in one unified operator queue.
- Organization is the commercial and authorization root. Operational records resolve organization through the canonical chain `task -> pipeline stage run -> pipeline run -> workspace -> client -> team -> organization`; the runnable workflow definition resolves through `pipeline run -> pipeline version -> pipeline`.
- Enterprise delegation is modeled through organization, team membership, client/workspace access grants, pipeline version access grants, and task participants.
- Access is the intersection of org membership, team membership, and explicit team grants to resources or runnable pipeline versions. Sibling teams never inherit access implicitly.
- Child records must not store scope keys that are derivable through their parent chain. Use joins or views for read ergonomics instead of copied foreign keys.
- Task templates are the complete task definition surface: what the work is, why it exists, how it runs, who owns it, and its execution defaults.
- Pipelines are the runnable product surface. Pipeline versions are the approved team-granted releases, and stages link directly to task template versions.
- Pipelines use the same generic staged-execution pattern as Factory-style workflows: versioned definitions, ordered stages, runs, and stage runs. Every task belongs to exactly one pipeline stage run.
- Platform is first-class because social account identity, platform capabilities, and programmatic script bundles need a shared target model instead of copying platform strings.
- Lead qualification is modeled as agnostic natural-language analysis plus structured references, not as a fixed sales-field taxonomy.
- Immediate lead actions are represented as task/snapshot `next_action` recommendations with timeline fields, not as a separate hardcoded action domain.
- Knowledge base records are separate from tasks. Tasks point to their primary business subject through explicit subject fields and keep their editable execution payload on `pipeline_stage_run.payload_json`.
- Paid provider hierarchy is modeled as a graph. `campaign` are DroidMaster business campaigns; `ad_provider_object` store provider-native objects; `campaign_provider_binding` link the two.
- Campaign budget is owned by `campaign`; Ads Manager spend, cost, CPC, CPM, CPA, ROAS, and similar values are collected as `kpi_value` rows under `kpi_analysis`.
- `media_asset` is neutral; `post_asset` links organic posts to media, while `campaign_creative` links paid campaigns to media and optionally to the source `post_variant`.
- `chat_session` is the AI-assisted operator decision layer: every chat is between one user and an agent, belongs to one workspace, stores its message ledger as JSON, and may attach to one explicit decision context through a concrete foreign key.
- Provider object types are data, not hardcoded columns. Expected values include `campaign_group`, `campaign`, `ad_set`, `ad_group`, `line_item`, `ad_squad`, `asset_group`, `ad`, `creative`, `promoted_post`, `keyword`, `criterion`, `pixel`, `conversion_event`, and `budget`.
- `due_at` and `sla_due_at` are permissive planning fields; crossing them never deletes or auto-closes a task.
- Programmatic execution consumes the task-owned `payload_json`; the matching script bundle validator must pass before the task can be marked `validated` or executed.
- DB migrations must be idempotent and safely re-runnable.

## 3) Storage Artifacts
- `data/content_registry.db`
- `docs/analytics/CONTENT_MCP_DATA_MODEL.md`
- `docs/analytics/CONTENT_MCP_API_CONTRACT.md`
- `reports/content_registry_weekly.md`

## 4) Canonical Schema (DDL)
```sql
PRAGMA foreign_keys = ON;

-- @what: Stores the paying commercial root for accounts, teams, clients, and workspaces.
-- @why: Core Rules and Section 6.b define organization as the authorization and billing root.
CREATE TABLE IF NOT EXISTS organization (
  org_id TEXT PRIMARY KEY,
  org_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  plan_key TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- @what: Maps an organization to an external billing-provider customer record.
-- @why: Objective includes account/billing registry duties and Core Rules require organization-rooted operational records.
CREATE TABLE IF NOT EXISTS billing_customer (
  billing_customer_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  external_customer_id TEXT,
  status TEXT NOT NULL DEFAULT active,
  payload_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(provider_key, external_customer_id),
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Stores billing subscription lifecycle state for a billing customer.
-- @why: Objective requires one central registry for commercial state attached to organizations.
CREATE TABLE IF NOT EXISTS subscription (
  subscription_id TEXT PRIMARY KEY,
  billing_customer_id TEXT NOT NULL,
  plan_key TEXT NOT NULL,
  status TEXT NOT NULL,
  period_start TEXT,
  period_end TEXT,
  renewal_mode TEXT,
  payload_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (billing_customer_id) REFERENCES billing_customer(billing_customer_id)
);

-- @what: Stores feature or plan entitlements granted to an organization.
-- @why: Section 6.b makes organization the access root, so entitlements must be resolved from that root.
CREATE TABLE IF NOT EXISTS entitlement (
  entitlement_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  entitlement_key TEXT NOT NULL,
  entitlement_value TEXT,
  status TEXT NOT NULL DEFAULT active,
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(org_id, entitlement_key),
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Stores human operator identities independent from team membership and auth providers.
-- @why: Section 6.b says users can belong to multiple teams, so user identity must be separate from teams.
CREATE TABLE IF NOT EXISTS user (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  preferred_view_language TEXT,
  reply_mode TEXT NOT NULL DEFAULT user_language,
  readable_language_codes_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- @what: Links a user to a login identity from a provider or password credential.
-- @why: Section 6.b authorization starts from auth context resolving a user before team grants are checked.
CREATE TABLE IF NOT EXISTS auth_identity (
  auth_identity_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  identity_provider TEXT NOT NULL,
  provider_subject TEXT NOT NULL,
  password_hash_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(identity_provider, provider_subject),
  FOREIGN KEY (user_id) REFERENCES user(user_id)
);

-- @what: Stores server-side session context, active teams, scopes, and revocation state for a user.
-- @why: Authorization resolution requires auth_session or api_token to yield user, active teams, and scopes.
CREATE TABLE IF NOT EXISTS auth_session (
  auth_session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  auth_type TEXT NOT NULL,
  token_ref TEXT NOT NULL,
  active_team_ids_ref TEXT,
  scopes_ref TEXT,
  device_name TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user(user_id)
);

-- @what: Stores API token metadata and revocation state for non-interactive access.
-- @why: Section 6.b authorization allows api_token as an auth entry point with scoped access.
CREATE TABLE IF NOT EXISTS api_token (
  api_token_id TEXT PRIMARY KEY,
  user_id TEXT,
  token_kind TEXT NOT NULL,
  token_ref TEXT NOT NULL,
  scopes_ref TEXT,
  device_name TEXT,
  expires_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user(user_id)
);

-- @what: Stores a service-delivery client owned by a team.
-- @why: Section 6.b defines the hierarchy organization to team to client to workspace.
CREATE TABLE IF NOT EXISTS client (
  client_id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  client_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(team_id, client_key),
  FOREIGN KEY (team_id) REFERENCES team(team_id)
);

-- @what: Stores a client workspace that owns accounts, posts, interactions, leads, and campaigns.
-- @why: Core Rules resolve operational tenancy through workspace and Section 6.b exposes workspace visibility through grants.
CREATE TABLE IF NOT EXISTS workspace (
  workspace_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  workspace_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(client_id, workspace_key),
  FOREIGN KEY (client_id) REFERENCES client(client_id)
);

-- @what: Stores teams inside an organization for delegation and access grants.
-- @why: Section 6.b defines team membership and team grants as the delegation hierarchy.
CREATE TABLE IF NOT EXISTS team (
  team_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  team_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  inherit_parent_access INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(org_id, team_key),
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Links users to teams with membership lifecycle state.
-- @why: Section 6.b states users can belong to multiple teams and access is based on team membership.
CREATE TABLE IF NOT EXISTS team_membership (
  team_membership_id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  membership_status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(team_id, user_id),
  FOREIGN KEY (team_id) REFERENCES team(team_id),
  FOREIGN KEY (user_id) REFERENCES user(user_id)
);

-- @what: Grants a team explicit access to a client.
-- @why: Section 6.b requires client visibility through explicit team grants with no sibling inheritance.
CREATE TABLE IF NOT EXISTS client_team_access (
  client_team_access_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  grantee_team_id TEXT NOT NULL,
  access_policy_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(client_id, grantee_team_id),
  FOREIGN KEY (client_id) REFERENCES client(client_id),
  FOREIGN KEY (grantee_team_id) REFERENCES team(team_id)
);

-- @what: Grants a team explicit access to a workspace.
-- @why: Section 6.b requires workspace visibility through explicit team grants before operating on workspace records.
CREATE TABLE IF NOT EXISTS workspace_team_access (
  workspace_team_access_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  grantee_team_id TEXT NOT NULL,
  access_policy_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(workspace_id, grantee_team_id),
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (grantee_team_id) REFERENCES team(team_id)
);

-- @what: Stores a first-class platform catalog used by accounts, capabilities, and scripts.
-- @why: Core Rules require platform-specific operations without copying platform strings across social account and automation records.
CREATE TABLE IF NOT EXISTS platform (
  platform_id TEXT PRIMARY KEY,
  platform_key TEXT NOT NULL UNIQUE,
  platform_type TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  docs_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- @what: Stores a social platform account within a workspace.
-- @why: Workspace access is the authorization boundary for social accounts, while platform_id implies the external auth provider.
CREATE TABLE IF NOT EXISTS social_account (
  social_account_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  platform_id TEXT NOT NULL,
  handle TEXT,
  display_name TEXT,
  primary_language_code TEXT,
  language_profile_json TEXT,
  external_account_id TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (platform_id) REFERENCES platform(platform_id)
);

-- @what: Stores auth subject, scopes, and encrypted token material for one social account.
-- @why: Each social account has exactly one platform-implied provider, so auth metadata and token state stay on one general auth record.
CREATE TABLE IF NOT EXISTS social_account_auth (
  social_account_auth_id TEXT PRIMARY KEY,
  social_account_id TEXT NOT NULL,
  provider_subject_ref TEXT,
  scopes_json TEXT,
  token_kind TEXT NOT NULL,
  encrypted_token_blob TEXT NOT NULL,
  key_version TEXT,
  expires_at TEXT,
  rotated_at TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(social_account_id),
  FOREIGN KEY (social_account_id) REFERENCES social_account(social_account_id)
);

-- @what: Stores the canonical logical content item before platform-specific targeting.
-- @why: Objective and Section 6 require one logical post to fan out into publication targets.
CREATE TABLE IF NOT EXISTS post (
  post_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  post_type_label TEXT,
  project_key TEXT,
  source_type TEXT NOT NULL,
  source_ref TEXT,
  canonical_title TEXT,
  canonical_description TEXT,
  editorial_angle TEXT,
  label_text TEXT,
  status TEXT NOT NULL,
  created_by TEXT,
  created_by_user_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (created_by_user_id) REFERENCES user(user_id)
);

-- @what: Stores neutral media assets, checksums, and technical dimensions reusable by organic posts and paid creatives.
-- @why: Media is not inherently organic or paid; posts and campaigns attach to the same asset registry without forcing one to derive from the other.
CREATE TABLE IF NOT EXISTS media_asset (
  asset_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  source_type TEXT,
  source_ref TEXT,
  file_path TEXT,
  checksum_sha256 TEXT,
  mime_type TEXT,
  duration_sec REAL,
  width INTEGER,
  height INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id)
);

-- @what: Links an organic post to a neutral media asset with a post-specific role.
-- @why: Organic posts use media assets, but media assets can also be used by paid campaign creatives without creating fake posts.
CREATE TABLE IF NOT EXISTS post_asset (
  post_asset_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  asset_id TEXT NOT NULL,
  asset_role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(post_id, asset_id, asset_role),
  FOREIGN KEY (post_id) REFERENCES post(post_id),
  FOREIGN KEY (asset_id) REFERENCES media_asset(asset_id)
);

-- @what: Stores copy and creative variants for A/B testing a logical post before or during targeting.
-- @why: Objective covers content posts across formats, and variants only exist to compare hooks, captions, templates, or creative hypotheses.
CREATE TABLE IF NOT EXISTS post_variant (
  variant_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  experiment_key TEXT,
  variant_label TEXT,
  hypothesis_text TEXT,
  hook_text TEXT,
  caption_text TEXT,
  template_id TEXT,
  music_ref TEXT,
  allocation_weight REAL,
  success_metric_key TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (post_id) REFERENCES post(post_id),
  FOREIGN KEY (success_metric_key) REFERENCES metric_definition(metric_key)
);

-- @what: Stores normalized metric definitions across platforms and content formats.
-- @why: Core Rules require platform-specific KPIs to normalize through metric definitions.
CREATE TABLE IF NOT EXISTS metric_definition (
  metric_key TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  metric_name TEXT NOT NULL,
  value_type TEXT NOT NULL,
  priority_weight REAL NOT NULL DEFAULT 1.0,
  is_core INTEGER NOT NULL DEFAULT 0,
  applies_to_label TEXT,
  notes TEXT
);

-- @what: Stores one KPI analysis for exactly one measurable subject and time window.
-- @why: Section 6 requires KPI analysis on schedule windows, and KPI review must cover posts, campaigns, and paid provider bindings without separate paid KPI tables.
CREATE TABLE IF NOT EXISTS kpi_analysis (
  kpi_analysis_id TEXT PRIMARY KEY,
  post_id TEXT,
  social_account_id TEXT,
  campaign_id TEXT,
  campaign_provider_binding_id TEXT,
  captured_at TEXT NOT NULL,
  window_tag TEXT NOT NULL,
  source_tool TEXT,
  analysis_kind TEXT,
  natural_language_assessment TEXT,
  structured_observations_ref TEXT,
  recommendation_ref TEXT,
  next_action_label TEXT,
  next_action_summary TEXT,
  next_action_due_at TEXT,
  next_action_timeline_ref TEXT,
  confidence_score REAL,
  payload_ref TEXT,
  CHECK (
    (CASE WHEN post_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN campaign_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN campaign_provider_binding_id IS NOT NULL THEN 1 ELSE 0 END) = 1
  ),
  CHECK (social_account_id IS NULL OR post_id IS NOT NULL),
  FOREIGN KEY (post_id) REFERENCES post(post_id),
  FOREIGN KEY (social_account_id) REFERENCES social_account(social_account_id),
  FOREIGN KEY (campaign_id) REFERENCES campaign(campaign_id),
  FOREIGN KEY (campaign_provider_binding_id) REFERENCES campaign_provider_binding(campaign_provider_binding_id)
);

-- @what: Stores one metric value under a KPI analysis.
-- @why: Section 6 requires each KPI analysis to own multiple persisted KPI values with coverage flags.
CREATE TABLE IF NOT EXISTS kpi_value (
  kpi_value_id TEXT PRIMARY KEY,
  kpi_analysis_id TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  value_num REAL,
  value_text TEXT,
  coverage TEXT NOT NULL DEFAULT direct,
  FOREIGN KEY (kpi_analysis_id) REFERENCES kpi_analysis(kpi_analysis_id),
  FOREIGN KEY (metric_key) REFERENCES metric_definition(metric_key)
);

-- @what: Stores the generic inbound source event used to route work across comments, DMs, calls, email replies, CRM webhooks, and future sources.
-- @why: A pipeline task needs one source-agnostic event reference; interaction does not own task work, pipeline_stage_run references interaction only after work is created.
CREATE TABLE IF NOT EXISTS interaction (
  interaction_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  lead_id TEXT,
  source_system TEXT NOT NULL,
  source_event_type TEXT NOT NULL,
  source_event_id TEXT NOT NULL,
  thread_ref TEXT,
  actor_external_id TEXT,
  actor_handle TEXT,
  interaction_text TEXT,
  language_code TEXT,
  event_created_at TEXT,
  ingested_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT ingested,
  dedupe_key TEXT NOT NULL,
  payload_ref TEXT,
  analysis_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (lead_id) REFERENCES lead_profile(lead_id)
);

-- @what: Stores platform-local conversation thread identity for a social account.
-- @why: V1 requires platform-local identity tracking for participants and threads.
CREATE TABLE IF NOT EXISTS social_thread (
  thread_id TEXT PRIMARY KEY,
  social_account_id TEXT NOT NULL,
  platform_thread_ref TEXT,
  root_platform_message_id TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (social_account_id) REFERENCES social_account(social_account_id)
);

-- @what: Stores social message evidence linked to a generic interaction and thread.
-- @why: Core Rules make social messages subtype evidence records linked to interaction.
CREATE TABLE IF NOT EXISTS social_message (
  message_id TEXT PRIMARY KEY,
  interaction_id TEXT NOT NULL UNIQUE,
  thread_id TEXT NOT NULL,
  platform_message_id TEXT NOT NULL,
  parent_platform_message_id TEXT,
  author_external_id TEXT,
  author_handle TEXT,
  message_type TEXT NOT NULL,
  message_text TEXT,
  language_code TEXT,
  english_message_text TEXT,
  english_translation_ref TEXT,
  ingested_at TEXT NOT NULL,
  event_created_at TEXT,
  dedupe_key TEXT NOT NULL,
  coverage TEXT NOT NULL DEFAULT direct,
  FOREIGN KEY (interaction_id) REFERENCES interaction(interaction_id),
  FOREIGN KEY (thread_id) REFERENCES social_thread(thread_id)
);

-- @what: Stores the canonical lead identity resolved from interactions.
-- @why: Objective includes lead-producing interactions while avoiding separate platform and CRM identity tables.
CREATE TABLE IF NOT EXISTS lead_profile (
  lead_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  origin_system TEXT NOT NULL DEFAULT social,
  canonical_handle TEXT,
  display_name TEXT,
  primary_email TEXT,
  primary_phone TEXT,
  company_name TEXT,
  crm_contact_ref TEXT,
  crm_company_ref TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  notes TEXT,
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id)
);

-- @what: Stores CRM-specific evidence such as stage changes, outcomes, values, and external CRM entity refs for a lead.
-- @why: interaction captures the generic inbound event for routing; crm_event preserves CRM-native facts when the source is a CRM webhook or sync result.
CREATE TABLE IF NOT EXISTS crm_event (
  crm_event_id TEXT PRIMARY KEY,
  interaction_id TEXT,
  lead_id TEXT NOT NULL,
  crm_system TEXT NOT NULL,
  external_entity_type TEXT,
  external_entity_id TEXT,
  event_type TEXT NOT NULL,
  stage_key TEXT,
  outcome_key TEXT,
  value_amount REAL,
  currency TEXT,
  payload_ref TEXT,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (interaction_id) REFERENCES interaction(interaction_id),
  FOREIGN KEY (lead_id) REFERENCES lead_profile(lead_id)
);

-- @what: Stores workspace-scoped knowledge documents available to tasks and analysis.
-- @why: Core Rules separate knowledge base records from tasks while allowing task context through payload refs.
CREATE TABLE IF NOT EXISTS knowledge_document (
  knowledge_document_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  workspace_scope TEXT,
  knowledge_domain TEXT NOT NULL,
  title TEXT NOT NULL,
  source_kind TEXT NOT NULL,
  source_ref TEXT,
  canonical_status TEXT NOT NULL DEFAULT active,
  payload_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id)
);

-- @what: Stores retrievable text chunks for a knowledge document.
-- @why: Knowledge records must support content and lead analysis without embedding knowledge directly in task rows.
CREATE TABLE IF NOT EXISTS knowledge_chunk (
  knowledge_chunk_id TEXT PRIMARY KEY,
  knowledge_document_id TEXT NOT NULL,
  chunk_kind TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  embedding_ref TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (knowledge_document_id) REFERENCES knowledge_document(knowledge_document_id)
);

-- @what: Links a knowledge document to a typed business entity.
-- @why: Core Rules allow knowledge records to remain separate while relating them to operational entities.
CREATE TABLE IF NOT EXISTS knowledge_entity_link (
  knowledge_link_id TEXT PRIMARY KEY,
  knowledge_document_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  relation_role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (knowledge_document_id) REFERENCES knowledge_document(knowledge_document_id)
);

-- @what: Stores a prompt family owned by an organization or shared library.
-- @why: Section 6.a treats prompts as operational agent instruction assets with versions and contracts.
CREATE TABLE IF NOT EXISTS system_prompt (
  system_prompt_id TEXT PRIMARY KEY,
  org_id TEXT,
  prompt_key TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  purpose TEXT NOT NULL,
  owner_ref TEXT,
  status TEXT NOT NULL DEFAULT draft,
  payload_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Stores an immutable version of a system prompt with refs, hashes, contracts, and policy refs.
-- @why: Section 6.a requires agent tasks to bind to exact system_prompt_version records.
CREATE TABLE IF NOT EXISTS system_prompt_version (
  system_prompt_version_id TEXT PRIMARY KEY,
  system_prompt_id TEXT NOT NULL,
  version_no INTEGER NOT NULL,
  prompt_role TEXT NOT NULL DEFAULT system,
  prompt_text_ref TEXT NOT NULL,
  prompt_hash TEXT NOT NULL,
  model_policy_ref TEXT,
  input_contract_ref TEXT,
  output_contract_ref TEXT,
  tool_policy_ref TEXT,
  eval_policy_ref TEXT,
  status TEXT NOT NULL DEFAULT draft,
  created_at TEXT NOT NULL,
  approved_at TEXT,
  retired_at TEXT,
  UNIQUE(system_prompt_id, version_no),
  FOREIGN KEY (system_prompt_id) REFERENCES system_prompt(system_prompt_id)
);

-- @what: Stores a reusable programmatic automation bundle family.
-- @why: Section 6.a treats script bundles as versioned execution assets; platform and social account targeting belongs to the bundle version that is approved for that target.
CREATE TABLE IF NOT EXISTS script_bundle (
  script_bundle_id TEXT PRIMARY KEY,
  org_id TEXT,
  script_bundle_key TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  purpose TEXT NOT NULL,
  runtime_key TEXT NOT NULL,
  owner_ref TEXT,
  status TEXT NOT NULL DEFAULT draft,
  bundle_manifest_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Stores an immutable version of a script bundle with target, aggregate hash, payload contract, output contract, and policy refs.
-- @why: Section 6.a requires programmatic tasks to bind to exact script_bundle_version records while preserving this ledger position after the script-to-bundle rename.
CREATE TABLE IF NOT EXISTS script_bundle_version (
  script_bundle_version_id TEXT PRIMARY KEY,
  script_bundle_id TEXT NOT NULL,
  platform_id TEXT NOT NULL,
  social_account_id TEXT,
  version_no INTEGER NOT NULL,
  bundle_hash TEXT NOT NULL,
  payload_contract_key TEXT NOT NULL,
  output_contract_ref TEXT,
  tool_policy_ref TEXT,
  status TEXT NOT NULL DEFAULT draft,
  created_at TEXT NOT NULL,
  approved_at TEXT,
  retired_at TEXT,
  UNIQUE(script_bundle_id, version_no),
  UNIQUE(script_bundle_version_id, payload_contract_key),
  FOREIGN KEY (script_bundle_id) REFERENCES script_bundle(script_bundle_id),
  FOREIGN KEY (platform_id) REFERENCES platform(platform_id),
  FOREIGN KEY (social_account_id) REFERENCES social_account(social_account_id)
);

-- @what: Stores one file asset that belongs to one script bundle version.
-- @why: A script bundle is a combination of files, so entrypoints, payload validators, tests, schemas, fixtures, helpers, and manifests must be visible as first-class versioned assets.
CREATE TABLE IF NOT EXISTS script_bundle_asset (
  script_bundle_asset_id TEXT PRIMARY KEY,
  script_bundle_version_id TEXT NOT NULL,
  asset_role TEXT NOT NULL,
  asset_path TEXT NOT NULL,
  asset_ref TEXT NOT NULL,
  asset_hash TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  is_executable INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(script_bundle_version_id, asset_path),
  FOREIGN KEY (script_bundle_version_id) REFERENCES script_bundle_version(script_bundle_version_id)
);

-- @what: Links users to a pipeline stage run with a role such as operator, reviewer, legal, supervisor, or watcher.
-- @why: A pipeline stage run is the task instance, so collaboration attaches directly to the executable stage run.
CREATE TABLE IF NOT EXISTS task_participant (
  task_participant_id TEXT PRIMARY KEY,
  pipeline_stage_run_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  participant_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  added_by_user_id TEXT,
  added_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(pipeline_stage_run_id, user_id, participant_role),
  FOREIGN KEY (pipeline_stage_run_id) REFERENCES pipeline_stage_run(pipeline_stage_run_id),
  FOREIGN KEY (user_id) REFERENCES user(user_id),
  FOREIGN KEY (added_by_user_id) REFERENCES user(user_id)
);

-- @what: Stores a pipeline family, the named runnable product surface.
-- @why: Core Rules define pipelines as the runnable product surface and pipeline versions as team-granted releases.
CREATE TABLE IF NOT EXISTS pipeline (
  pipeline_id TEXT PRIMARY KEY,
  org_id TEXT,
  pipeline_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  description TEXT,
  owner_type TEXT NOT NULL DEFAULT product,
  owner_id TEXT,
  owner_ref TEXT,
  status TEXT NOT NULL DEFAULT draft,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Grants a team access to run or schedule a pipeline version.
-- @why: Section 6.b requires runnable and scheduled workflow access through explicit pipeline_version_team_access grants.
CREATE TABLE IF NOT EXISTS pipeline_version_team_access (
  pipeline_version_team_access_id TEXT PRIMARY KEY,
  pipeline_version_id TEXT NOT NULL,
  grantee_team_id TEXT NOT NULL,
  access_policy_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(pipeline_version_id, grantee_team_id),
  FOREIGN KEY (pipeline_version_id) REFERENCES pipeline_version(pipeline_version_id),
  FOREIGN KEY (grantee_team_id) REFERENCES team(team_id)
);

-- @what: Stores an approved versioned release of a pipeline definition.
-- @why: Core Rules require versioned runnable definitions granted to teams.
CREATE TABLE IF NOT EXISTS pipeline_version (
  pipeline_version_id TEXT PRIMARY KEY,
  pipeline_id TEXT NOT NULL,
  version_no INTEGER NOT NULL,
  definition_format TEXT NOT NULL,
  definition_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT draft,
  created_at TEXT NOT NULL,
  activated_at TEXT,
  retired_at TEXT,
  UNIQUE(pipeline_id, version_no),
  FOREIGN KEY (pipeline_id) REFERENCES pipeline(pipeline_id)
);

-- @what: Stores ordered immutable task definitions inside a pipeline version.
-- @why: A pipeline stage is the canonical task definition; reusable templates may author stages, but runtime execution binds directly to pipeline_stage.
CREATE TABLE IF NOT EXISTS pipeline_stage (
  pipeline_stage_id TEXT PRIMARY KEY,
  pipeline_version_id TEXT NOT NULL,
  template_id TEXT,
  stage_key TEXT NOT NULL,
  stage_order INTEGER NOT NULL,
  stage_kind TEXT NOT NULL DEFAULT task,
  execution_kind TEXT NOT NULL CHECK (execution_kind IN ('programmatic', 'agent')),
  script_bundle_version_id TEXT,
  system_prompt_version_id TEXT,
  payload_contract_key TEXT,
  output_contract_ref TEXT,
  tool_policy_ref TEXT,
  schema_version INTEGER NOT NULL DEFAULT 1,
  definition_format TEXT NOT NULL DEFAULT json,
  definition_blob TEXT NOT NULL DEFAULT '{}',
  parser_status TEXT NOT NULL DEFAULT valid,
  parser_errors TEXT,
  semantic_status TEXT NOT NULL DEFAULT valid,
  semantic_errors TEXT,
  route_key TEXT,
  blocking_policy TEXT NOT NULL DEFAULT operator_review,
  timeout_sec INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(pipeline_version_id, stage_key),
  UNIQUE(pipeline_stage_id, payload_contract_key),
  CHECK (
    (execution_kind = 'programmatic' AND script_bundle_version_id IS NOT NULL AND system_prompt_version_id IS NULL) OR
    (execution_kind = 'agent' AND system_prompt_version_id IS NOT NULL AND script_bundle_version_id IS NULL)
  ),
  CHECK (execution_kind != 'programmatic' OR payload_contract_key IS NOT NULL),
  FOREIGN KEY (pipeline_version_id) REFERENCES pipeline_version(pipeline_version_id),
  FOREIGN KEY (template_id) REFERENCES task_template(template_id),
  FOREIGN KEY (script_bundle_version_id, payload_contract_key) REFERENCES script_bundle_version(script_bundle_version_id, payload_contract_key),
  FOREIGN KEY (system_prompt_version_id) REFERENCES system_prompt_version(system_prompt_version_id)
);

-- @what: Stores one execution of a pipeline version for a workspace and source subject.
-- @why: Section 6.a requires an approved pipeline version to create script-bundle-backed or prompt-backed pipeline runs.
CREATE TABLE IF NOT EXISTS pipeline_run (
  pipeline_run_id TEXT PRIMARY KEY,
  pipeline_version_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  source_system TEXT NOT NULL,
  source_event_type TEXT,
  source_event_id TEXT,
  subject_type TEXT,
  subject_id TEXT,
  correlation_id TEXT,
  status TEXT NOT NULL DEFAULT queued,
  payload_ref TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (pipeline_version_id) REFERENCES pipeline_version(pipeline_version_id),
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id)
);

-- @what: Stores the executable task instance for one stage within a pipeline run, including assignment, payload, retry, failure, and lead/interaction context.
-- @why: A pipeline stage run is the canonical executable task record; no second runtime task model is used.
CREATE TABLE IF NOT EXISTS pipeline_stage_run (
  pipeline_stage_run_id TEXT PRIMARY KEY,
  pipeline_run_id TEXT NOT NULL,
  pipeline_stage_id TEXT NOT NULL,
  interaction_id TEXT,
  lead_id TEXT,
  status TEXT NOT NULL DEFAULT queued,
  assignee_type TEXT,
  assignee_ref TEXT,
  claimed_at TEXT,
  priority INTEGER NOT NULL DEFAULT 100,
  priority_band TEXT NOT NULL DEFAULT normal,
  queue_key TEXT NOT NULL DEFAULT operator_inbox,
  source_system TEXT NOT NULL,
  source_event_type TEXT,
  source_event_id TEXT,
  app_scope TEXT,
  user_scope_ref TEXT,
  droid_ref TEXT,
  session_ref TEXT,
  thread_ref TEXT,
  subject_type TEXT,
  subject_id TEXT,
  title TEXT,
  summary TEXT,
  instruction_ref TEXT,
  spawn_reason TEXT,
  payload_contract_key TEXT,
  payload_status TEXT NOT NULL DEFAULT draft CHECK (payload_status IN ('draft', 'invalid', 'valid', 'validated')),
  payload_json TEXT NOT NULL DEFAULT '{}',
  payload_validation_json TEXT,
  payload_validated_at TEXT,
  payload_validated_by_user_id TEXT,
  visible_after TEXT,
  due_at TEXT,
  sla_due_at TEXT,
  dedupe_key TEXT NOT NULL,
  route_key TEXT,
  max_retries INTEGER NOT NULL DEFAULT 3,
  retry_count INTEGER NOT NULL DEFAULT 0,
  timeout_sec INTEGER,
  input_ref TEXT,
  output_ref TEXT,
  error_summary TEXT,
  started_at TEXT,
  completed_at TEXT,
  failed_at TEXT,
  canceled_at TEXT,
  next_retry_at TEXT,
  failure_code TEXT,
  failure_message TEXT,
  terminal_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (payload_status != 'validated' OR payload_contract_key IS NOT NULL),
  UNIQUE(pipeline_run_id, pipeline_stage_id, dedupe_key),
  FOREIGN KEY (pipeline_run_id) REFERENCES pipeline_run(pipeline_run_id),
  FOREIGN KEY (pipeline_stage_id) REFERENCES pipeline_stage(pipeline_stage_id),
  FOREIGN KEY (pipeline_stage_id, payload_contract_key) REFERENCES pipeline_stage(pipeline_stage_id, payload_contract_key),
  FOREIGN KEY (interaction_id) REFERENCES interaction(interaction_id),
  FOREIGN KEY (lead_id) REFERENCES lead_profile(lead_id),
  FOREIGN KEY (payload_validated_by_user_id) REFERENCES user(user_id)
);

-- @what: Stores reusable scheduler job kinds and runtime defaults.
-- @why: Section 6.c exposes scheduled operations and reliability notes require retryable monitored jobs.
CREATE TABLE IF NOT EXISTS job_definition (
  job_definition_id TEXT PRIMARY KEY,
  job_key TEXT NOT NULL UNIQUE,
  job_kind TEXT NOT NULL,
  description TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  default_timeout_sec INTEGER,
  default_retry_max INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- @what: Stores schedule rules for jobs, including optional pipeline version, workspace, and scheduled team.
-- @why: Section 6.b requires scheduled workflow access to use the same pipeline_version_team_access grant as manual runs.
CREATE TABLE IF NOT EXISTS job_schedule (
  job_schedule_id TEXT PRIMARY KEY,
  job_definition_id TEXT NOT NULL,
  pipeline_version_id TEXT,
  workspace_id TEXT,
  grantee_team_id TEXT,
  schedule_mode TEXT NOT NULL,
  cron_expr TEXT,
  interval_sec INTEGER,
  jitter_sec INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  next_run_at TEXT,
  last_run_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (job_definition_id) REFERENCES job_definition(job_definition_id),
  FOREIGN KEY (pipeline_version_id) REFERENCES pipeline_version(pipeline_version_id),
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (grantee_team_id) REFERENCES team(team_id),
  FOREIGN KEY (pipeline_version_id, grantee_team_id) REFERENCES pipeline_version_team_access(pipeline_version_id, grantee_team_id)
);

-- @what: Stores an individual execution attempt for a scheduled job.
-- @why: Reliability notes require scheduled KPI/comment loops to be monitored, retried, and inspectable.
CREATE TABLE IF NOT EXISTS job_run (
  job_run_id TEXT PRIMARY KEY,
  job_definition_id TEXT NOT NULL,
  job_schedule_id TEXT,
  pipeline_run_id TEXT,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  stats_json TEXT,
  FOREIGN KEY (job_definition_id) REFERENCES job_definition(job_definition_id),
  FOREIGN KEY (job_schedule_id) REFERENCES job_schedule(job_schedule_id),
  FOREIGN KEY (pipeline_run_id) REFERENCES pipeline_run(pipeline_run_id)
);

-- @what: Stores platform capability coverage for actions such as comment, reply, and API support.
-- @why: Open Items require a platform capability matrix with direct, derived, or unavailable coverage.
CREATE TABLE IF NOT EXISTS platform_capability (
  capability_id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL,
  capability_key TEXT NOT NULL,
  capability_type TEXT NOT NULL,
  coverage TEXT NOT NULL,
  notes TEXT,
  checked_at TEXT NOT NULL,
  FOREIGN KEY (platform_id) REFERENCES platform(platform_id)
);

-- @what: Stores a reusable task definition preset, ownership, queue defaults, retry policy, approval policy, and visibility.
-- @why: Task templates author pipeline stages, but pipeline_stage is the canonical versioned task definition used at runtime.
CREATE TABLE IF NOT EXISTS task_template (
  template_id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL UNIQUE,
  org_id TEXT,
  domain TEXT NOT NULL,
  purpose TEXT NOT NULL,
  trigger_mode TEXT NOT NULL,
  template_owner_type TEXT NOT NULL DEFAULT org,
  template_owner_id TEXT,
  default_assignee_type TEXT NOT NULL DEFAULT team,
  default_assignee_ref TEXT,
  default_queue_key TEXT NOT NULL DEFAULT operator_inbox,
  approval_policy TEXT NOT NULL DEFAULT operator_review,
  max_retries INTEGER NOT NULL DEFAULT 3,
  timeout_sec INTEGER,
  retry_policy_ref TEXT,
  visibility_scope TEXT NOT NULL DEFAULT org_shared,
  scope_type TEXT NOT NULL,
  scope_id TEXT,
  owner_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (org_id) REFERENCES organization(org_id)
);

-- @what: Stores a DroidMaster business campaign in a workspace.
-- @why: Core Rules distinguish DroidMaster campaigns from provider-native campaign objects, while budget caps must be visible before provider-specific campaign or ad-set delivery is created.
CREATE TABLE IF NOT EXISTS campaign (
  campaign_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  created_by_user_id TEXT,
  campaign_key TEXT NOT NULL,
  campaign_name TEXT NOT NULL,
  campaign_type TEXT NOT NULL,
  objective TEXT,
  budget_currency TEXT,
  budget_strategy TEXT NOT NULL DEFAULT unset,
  provider_budget_scope TEXT,
  provider_budget_ref TEXT,
  daily_budget_cap_micros INTEGER,
  lifetime_budget_cap_micros INTEGER,
  total_budget_cap_micros INTEGER,
  spend_cap_micros INTEGER,
  pacing_mode TEXT,
  status TEXT NOT NULL DEFAULT draft,
  start_at TEXT,
  end_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(workspace_id, campaign_key),
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (created_by_user_id) REFERENCES user(user_id)
);

-- @what: Stores provider-native advertising account references attached to a social account.
-- @why: Objective includes paid delivery and Ads Manager KPI collection across provider systems.
CREATE TABLE IF NOT EXISTS ad_provider_account (
  ad_account_id TEXT PRIMARY KEY,
  provider_key TEXT NOT NULL,
  social_account_id TEXT NOT NULL,
  external_ad_account_id TEXT NOT NULL,
  external_business_id TEXT,
  account_name TEXT,
  currency TEXT,
  timezone TEXT,
  billing_scope_ref TEXT,
  payload_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(provider_key, external_ad_account_id),
  FOREIGN KEY (social_account_id) REFERENCES social_account(social_account_id)
);

-- @what: Stores provider-native paid-delivery objects such as campaigns, ad sets, ads, pixels, and budgets.
-- @why: Core Rules require provider object types to be data rather than hardcoded columns.
CREATE TABLE IF NOT EXISTS ad_provider_object (
  provider_object_id TEXT PRIMARY KEY,
  provider_key TEXT NOT NULL,
  ad_account_id TEXT NOT NULL,
  object_type TEXT NOT NULL,
  external_object_id TEXT NOT NULL,
  external_resource_name TEXT,
  object_name TEXT,
  status TEXT,
  effective_status TEXT,
  objective TEXT,
  buying_type TEXT,
  bid_strategy TEXT,
  budget_scope TEXT,
  currency TEXT,
  payload_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(provider_key, ad_account_id, object_type, external_object_id),
  FOREIGN KEY (ad_account_id) REFERENCES ad_provider_account(ad_account_id)
);

-- @what: Links a DroidMaster campaign to provider-native paid-delivery objects.
-- @why: Core Rules model paid provider hierarchy as a graph between business campaigns and provider objects.
CREATE TABLE IF NOT EXISTS campaign_provider_binding (
  campaign_provider_binding_id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  provider_object_id TEXT NOT NULL,
  relation_role TEXT NOT NULL DEFAULT delivery_root,
  status TEXT NOT NULL DEFAULT active,
  payload_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(campaign_id, provider_object_id, relation_role),
  FOREIGN KEY (campaign_id) REFERENCES campaign(campaign_id),
  FOREIGN KEY (provider_object_id) REFERENCES ad_provider_object(provider_object_id)
);

-- @what: Stores paid campaign creative using a neutral media asset and optional organic post variant reference.
-- @why: Paid creatives can be created directly for campaigns or derived from organic variants; they must not depend on post_asset.
CREATE TABLE IF NOT EXISTS campaign_creative (
  campaign_creative_id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  asset_id TEXT NOT NULL,
  post_variant_id TEXT,
  creative_role TEXT NOT NULL,
  cta_text TEXT,
  copy_text TEXT,
  format_hint TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaign(campaign_id),
  FOREIGN KEY (asset_id) REFERENCES media_asset(asset_id),
  FOREIGN KEY (post_variant_id) REFERENCES post_variant(variant_id)
);

-- @what: Stores delivery lifecycle events for organic post/social-account delivery or paid campaign bindings.
-- @why: Objective requires organic posting plus paid delivery tracking without a separate publication-target table; scheduling remains task work, while this table records delivery results.
CREATE TABLE IF NOT EXISTS delivery_event (
  delivery_event_id TEXT PRIMARY KEY,
  delivery_kind TEXT NOT NULL,
  post_id TEXT,
  social_account_id TEXT,
  campaign_provider_binding_id TEXT,
  platform_ref_id TEXT,
  state TEXT NOT NULL,
  payload_ref TEXT,
  event_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (
    (CASE WHEN post_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN campaign_provider_binding_id IS NOT NULL THEN 1 ELSE 0 END) = 1
  ),
  CHECK (
    (post_id IS NULL AND social_account_id IS NULL) OR
    (post_id IS NOT NULL AND social_account_id IS NOT NULL)
  ),
  FOREIGN KEY (post_id) REFERENCES post(post_id),
  FOREIGN KEY (social_account_id) REFERENCES social_account(social_account_id),
  FOREIGN KEY (campaign_provider_binding_id) REFERENCES campaign_provider_binding(campaign_provider_binding_id)
);

-- @what: Stores a user-agent decision conversation attached to one operator decision context.
-- @why: AI-assisted workflows use chat as the operator's cognitive-load reduction surface for understanding, summarizing, deciding, approving, debugging, or completing work against a concrete model record.
CREATE TABLE IF NOT EXISTS chat_session (
  chat_session_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  post_id TEXT,
  post_variant_id TEXT,
  media_asset_id TEXT,
  interaction_id TEXT,
  lead_id TEXT,
  pipeline_run_id TEXT,
  pipeline_stage_id TEXT,
  pipeline_stage_run_id TEXT,
  job_run_id TEXT,
  campaign_id TEXT,
  campaign_creative_id TEXT,
  kpi_analysis_id TEXT,
  system_prompt_version_id TEXT,
  script_bundle_version_id TEXT,
  pipeline_version_id TEXT,
  user_id TEXT NOT NULL,
  chat_kind TEXT NOT NULL,
  title TEXT,
  model_provider TEXT,
  model_name TEXT,
  model_effort TEXT,
  external_session_ref TEXT,
  messages_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (CASE WHEN post_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN post_variant_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN media_asset_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN interaction_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN lead_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN pipeline_run_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN pipeline_stage_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN pipeline_stage_run_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN job_run_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN campaign_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN campaign_creative_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN kpi_analysis_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN system_prompt_version_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN script_bundle_version_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN pipeline_version_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
  ),
  FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id),
  FOREIGN KEY (post_id) REFERENCES post(post_id),
  FOREIGN KEY (post_variant_id) REFERENCES post_variant(variant_id),
  FOREIGN KEY (media_asset_id) REFERENCES media_asset(asset_id),
  FOREIGN KEY (interaction_id) REFERENCES interaction(interaction_id),
  FOREIGN KEY (lead_id) REFERENCES lead_profile(lead_id),
  FOREIGN KEY (pipeline_run_id) REFERENCES pipeline_run(pipeline_run_id),
  FOREIGN KEY (pipeline_stage_id) REFERENCES pipeline_stage(pipeline_stage_id),
  FOREIGN KEY (pipeline_stage_run_id) REFERENCES pipeline_stage_run(pipeline_stage_run_id),
  FOREIGN KEY (job_run_id) REFERENCES job_run(job_run_id),
  FOREIGN KEY (campaign_id) REFERENCES campaign(campaign_id),
  FOREIGN KEY (campaign_creative_id) REFERENCES campaign_creative(campaign_creative_id),
  FOREIGN KEY (kpi_analysis_id) REFERENCES kpi_analysis(kpi_analysis_id),
  FOREIGN KEY (system_prompt_version_id) REFERENCES system_prompt_version(system_prompt_version_id),
  FOREIGN KEY (script_bundle_version_id) REFERENCES script_bundle_version(script_bundle_version_id),
  FOREIGN KEY (pipeline_version_id) REFERENCES pipeline_version(pipeline_version_id),
  FOREIGN KEY (user_id) REFERENCES user(user_id)
);

CREATE INDEX IF NOT EXISTS idx_organization_status ON organization(status);
CREATE INDEX IF NOT EXISTS idx_user_status ON user(status);
CREATE INDEX IF NOT EXISTS idx_auth_session_user ON auth_session(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_api_token_user ON api_token(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_client_team_status ON client(team_id, status);
CREATE INDEX IF NOT EXISTS idx_workspace_client_status ON workspace(client_id, status);
CREATE INDEX IF NOT EXISTS idx_team_org_status ON team(org_id, status);
CREATE INDEX IF NOT EXISTS idx_team_membership_user ON team_membership(user_id, membership_status);
CREATE INDEX IF NOT EXISTS idx_client_team_access_grantee ON client_team_access(grantee_team_id, client_id, status);
CREATE INDEX IF NOT EXISTS idx_workspace_team_access_grantee ON workspace_team_access(grantee_team_id, workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_pipeline_version_team_access_grantee ON pipeline_version_team_access(grantee_team_id, pipeline_version_id, status);
CREATE INDEX IF NOT EXISTS idx_post_status ON post(status);
CREATE INDEX IF NOT EXISTS idx_post_workspace_status ON post(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_post_type_label ON post(post_type_label);
CREATE INDEX IF NOT EXISTS idx_chat_session_user ON chat_session(user_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_workspace ON chat_session(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_post ON chat_session(post_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_post_variant ON chat_session(post_variant_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_media_asset ON chat_session(media_asset_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_interaction ON chat_session(interaction_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_lead ON chat_session(lead_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_pipeline_run ON chat_session(pipeline_run_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_pipeline_stage ON chat_session(pipeline_stage_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_stage_run ON chat_session(pipeline_stage_run_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_job_run ON chat_session(job_run_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_campaign ON chat_session(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_campaign_creative ON chat_session(campaign_creative_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_kpi_analysis ON chat_session(kpi_analysis_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_prompt_version ON chat_session(system_prompt_version_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_script_bundle_version ON chat_session(script_bundle_version_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_session_pipeline_version ON chat_session(pipeline_version_id, status);
CREATE INDEX IF NOT EXISTS idx_media_asset_workspace ON media_asset(workspace_id, created_at);
CREATE INDEX IF NOT EXISTS idx_post_asset_post ON post_asset(post_id, asset_role);
CREATE INDEX IF NOT EXISTS idx_post_variant_experiment ON post_variant(post_id, experiment_key);
CREATE INDEX IF NOT EXISTS idx_kpi_analysis_post_time ON kpi_analysis(post_id, captured_at);
CREATE INDEX IF NOT EXISTS idx_kpi_analysis_post_social_account_time ON kpi_analysis(post_id, social_account_id, captured_at);
CREATE INDEX IF NOT EXISTS idx_kpi_analysis_campaign_time ON kpi_analysis(campaign_id, captured_at);
CREATE INDEX IF NOT EXISTS idx_kpi_analysis_binding_time ON kpi_analysis(campaign_provider_binding_id, captured_at);
CREATE INDEX IF NOT EXISTS idx_kpi_analysis_next_action_time ON kpi_analysis(next_action_due_at, analysis_kind);
CREATE INDEX IF NOT EXISTS idx_kpi_value_analysis_metric ON kpi_value(kpi_analysis_id, metric_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_interaction_dedupe ON interaction(source_system, dedupe_key);
CREATE INDEX IF NOT EXISTS idx_interaction_workspace_time ON interaction(workspace_id, ingested_at);
CREATE INDEX IF NOT EXISTS idx_interaction_status ON interaction(status, ingested_at);
CREATE INDEX IF NOT EXISTS idx_social_message_thread_ingested ON social_message(thread_id, ingested_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_social_message_dedupe ON social_message(dedupe_key);
CREATE INDEX IF NOT EXISTS idx_lead_profile_workspace_last_seen ON lead_profile(workspace_id, last_seen_at);
CREATE INDEX IF NOT EXISTS idx_interaction_lead ON interaction(lead_id, ingested_at);
CREATE INDEX IF NOT EXISTS idx_crm_event_lead_time ON crm_event(lead_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_knowledge_domain_status ON knowledge_document(knowledge_domain, canonical_status);
CREATE INDEX IF NOT EXISTS idx_knowledge_entity_link_entity ON knowledge_entity_link(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_system_prompt_domain_status ON system_prompt(domain, status);
CREATE INDEX IF NOT EXISTS idx_system_prompt_version_prompt_status ON system_prompt_version(system_prompt_id, status);
CREATE INDEX IF NOT EXISTS idx_script_bundle_domain_status ON script_bundle(domain, status);
CREATE INDEX IF NOT EXISTS idx_social_account_platform ON social_account(platform_id, status);
CREATE INDEX IF NOT EXISTS idx_social_account_auth_account ON social_account_auth(social_account_id, status);
CREATE INDEX IF NOT EXISTS idx_script_bundle_version_bundle_status ON script_bundle_version(script_bundle_id, status);
CREATE INDEX IF NOT EXISTS idx_script_bundle_version_platform_social_account ON script_bundle_version(platform_id, social_account_id, status);
CREATE INDEX IF NOT EXISTS idx_script_bundle_asset_version_role ON script_bundle_asset(script_bundle_version_id, asset_role, sort_order);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_status_due ON pipeline_stage_run(status, due_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pipeline_stage_run_dedupe ON pipeline_stage_run(pipeline_run_id, pipeline_stage_id, dedupe_key);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_queue_priority ON pipeline_stage_run(queue_key, priority, due_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_subject ON pipeline_stage_run(subject_type, subject_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_interaction ON pipeline_stage_run(interaction_id, status);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_lead ON pipeline_stage_run(lead_id, status);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_assignee ON pipeline_stage_run(assignee_type, assignee_ref, status, due_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_payload_status ON pipeline_stage_run(payload_status, payload_contract_key, status);
CREATE INDEX IF NOT EXISTS idx_task_participant_user ON task_participant(user_id, status);
CREATE INDEX IF NOT EXISTS idx_task_participant_stage_run ON task_participant(pipeline_stage_run_id, status);
CREATE INDEX IF NOT EXISTS idx_pipeline_status ON pipeline(status, domain);
CREATE INDEX IF NOT EXISTS idx_pipeline_version_pipeline_status ON pipeline_version(pipeline_id, status);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_version_order ON pipeline_stage(pipeline_version_id, stage_order);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_template ON pipeline_stage(template_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_execution_kind ON pipeline_stage(execution_kind, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_script_bundle ON pipeline_stage(script_bundle_version_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_prompt ON pipeline_stage(system_prompt_version_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_run_subject ON pipeline_run(subject_type, subject_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_run_workspace_time ON pipeline_run(workspace_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_run_status ON pipeline_run(status, created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_run_run_stage ON pipeline_stage_run(pipeline_run_id, pipeline_stage_id);
CREATE INDEX IF NOT EXISTS idx_job_schedule_pipeline_team ON job_schedule(pipeline_version_id, grantee_team_id, is_enabled, next_run_at);
CREATE INDEX IF NOT EXISTS idx_job_schedule_workspace ON job_schedule(workspace_id, is_enabled, next_run_at);
CREATE INDEX IF NOT EXISTS idx_job_run_definition_started ON job_run(job_definition_id, started_at);
CREATE INDEX IF NOT EXISTS idx_job_run_pipeline_run ON job_run(pipeline_run_id, started_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_capability_unique ON platform_capability(platform_id, capability_key);
CREATE INDEX IF NOT EXISTS idx_task_template_domain_status ON task_template(domain, status);
CREATE INDEX IF NOT EXISTS idx_campaign_type_status ON campaign(campaign_type, status);
CREATE INDEX IF NOT EXISTS idx_campaign_workspace_status ON campaign(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_created_by ON campaign(created_by_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ad_provider_account_provider ON ad_provider_account(provider_key, status);
CREATE INDEX IF NOT EXISTS idx_ad_provider_account_social_account ON ad_provider_account(social_account_id, provider_key, status);
CREATE INDEX IF NOT EXISTS idx_ad_provider_object_account_type ON ad_provider_object(ad_account_id, object_type, status);
CREATE INDEX IF NOT EXISTS idx_campaign_provider_binding_campaign ON campaign_provider_binding(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_provider_binding_object ON campaign_provider_binding(provider_object_id, relation_role);
CREATE INDEX IF NOT EXISTS idx_campaign_creative_campaign ON campaign_creative(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_creative_variant ON campaign_creative(post_variant_id, status);
CREATE INDEX IF NOT EXISTS idx_delivery_event_post_social_account_time ON delivery_event(post_id, social_account_id, event_at);
CREATE INDEX IF NOT EXISTS idx_delivery_event_binding_time ON delivery_event(campaign_provider_binding_id, event_at);
```

## 5) Required Label Taxonomy (minimum)
- `type:short_video`
- `type:carousel`
- `type:tweet_text`
- `type:tweet_thread`
- `origin:live`
- `origin:manual`
- `campaign:<name>`
- `audience:<segment>`

## 6) Source-to-Post Pipeline Contract
1. Ingest source into `post` (`source_type`, `source_ref`).
2. Attach labels and first variant.
3. Register neutral `media_asset` rows, then link organic usage through `post_asset`.
4. Create scheduling or publishing `pipeline_stage_run` rows when a post needs platform/social-account-specific work.
5. Execute publish work through a task/pipeline stage.
6. Store organic platform IDs/URLs through `delivery_event.post_id`, `delivery_event.social_account_id`, `delivery_event.platform_ref_id`, and payload refs; store paid delivery events through `delivery_event.campaign_provider_binding_id`.
7. Collect KPI analyses on schedule windows for posts, campaigns, or paid provider bindings.
8. Persist KPI metric values as one-to-many `kpi_value` children of `kpi_analysis`, with one row per normalized metric and coverage flag; Ads Manager spend/cost values are KPI values, not separate cost ledger rows.
9. Run analysis and write recommendations into `kpi_analysis` for KPI review and `chat_session` for operator-agent discussion.
10. Paid campaign creatives attach to `media_asset` through `campaign_creative`; when a paid creative reuses organic copy/creative, it references `post_variant`.

## 6.a Lead-Generation Execution Model Contract
This document is the canonical model source for DroidMaster lead-generation operations.

Technical decisions:
1. Task templates define the complete task contract: work category, purpose, execution kind, runner binding, ownership, queueing, retry, approval, and I/O contracts.
2. Script bundles are operational execution assets whose versions bind platform/social-account target, aggregate hash, payload contract, output contract, and tool policy.
3. Prompts are operational agent instruction assets with versions, hashes, contracts, and tool policy refs.
4. `pipeline` is the workflow family, and `pipeline_version` is the approved runnable release granted to teams.
5. Pipeline versions follow the Factory-style staged execution pattern: ordered stages, pipeline runs, and stage runs.
6. Pipeline stages are the lower-level versioned work units; task templates can author stages but are not part of the runtime execution graph.
7. Lead analysis is task output: `pipeline_stage_run` carries lead/interaction context, status, summary, and task-owned `payload_json` for natural-language qualification, structured refs, predictions, and next-action recommendations.
8. No fixed sales qualification taxonomy is embedded in the schema.
9. Immediate action is not a separate model. Lead next actions are task outputs on `pipeline_stage_run.payload_json`, while KPI next actions are represented on `kpi_analysis`, then surfaced through tasks.
10. Campaign operations use `kpi_analysis` to preserve metric/provider-state analysis and next-action recommendations without hardcoding business-specific outcome fields.
11. CRM feedback remains generic through `crm_event` and `payload_ref`; the external CRM decides its own stage/outcome vocabulary.
12. Programmatic tasks consume only `pipeline_stage_run.payload_json`; the run's `payload_contract_key` must match its canonical `pipeline_stage.payload_contract_key`, which in turn matches the bound `script_bundle_version.payload_contract_key`.
13. Agent tasks get their prompt from `pipeline_stage.system_prompt_version_id`; stage runs do not independently choose prompt versions.
14. Programmatic tasks get their script bundle from `pipeline_stage.script_bundle_version_id`; stage runs do not independently choose script bundle versions.
15. Script bundle files are modeled as `script_bundle_asset` rows, not compressed into version-level refs; asset roles distinguish entrypoint, payload validator, tests, schema, fixture, helper, and manifest files.

Canonical lead-generation loop:
1. provider/source event enters `interaction`,
2. `interaction.lead_id` links to `lead_profile` when identity is available,
3. an approved pipeline version creates a script-bundle-backed or prompt-backed pipeline run,
4. lead analysis tasks record natural-language qualification and timed next action in `pipeline_stage_run.summary` and `payload_json`,
5. `pipeline_stage_run` carries the operator/agent work item, assignment, status, retry/failure state, and lead/interaction context,
6. `crm_event`, `kpi_analysis`, and `kpi_value` close the feedback loop.

## 6.b Enterprise Delegation and Decision-Layer Contract
This document is also the canonical model source for the DroidMaster enterprise delegation substrate.

Technical decisions imported from the team-system and ownership-plane specs:
1. `organization` is the paying commercial root.
2. `organization -> team -> client -> workspace` is the service-delivery hierarchy.
3. `team -> team_memberships` is the delegation hierarchy.
4. Users can belong to multiple teams.
5. Client/workspace visibility is explicit through `client_team_access` and `workspace_team_access`.
6. Runnable workflow access and scheduled workflow access are explicit through `pipeline_version_team_access`; a schedule can only target a pipeline version granted to the scheduled team.
7. Social accounts are owned by a workspace and inherit access through workspace access policy.
8. Tasks are `pipeline_stage_run` rows carrying assignee, participants, queue, priority, subject, retry/failure fields, and execution state; tenancy and route scope resolve through `pipeline_run.workspace_id`, while team authorization is checked before run creation through `pipeline_version_team_access`.
9. Operator collaboration is modeled through `task_participant`; adding legal/reviewer/supervisor users to a task is not a separate handoff domain.

Authorization resolution rule:
1. request resolves to `auth_session` or `api_token`,
2. auth context yields `user_id`, active teams, and scopes,
3. resource organization is resolved through its canonical parent chain and must equal the caller's `org_id`,
4. caller must have client/workspace access through team grants,
5. caller must have access to the requested runnable `pipeline_version` through `pipeline_version_team_access`,
6. sibling teams do not inherit access unless a grant explicitly permits it.
7. pipeline schedules bind `job_schedule.pipeline_version_id` and `job_schedule.grantee_team_id` to the same `pipeline_version_team_access` grant.

## 6.c Single MCP Entry/Exit Contract (DB Access Policy)
- Agents and operator tools must use MCP endpoints, not direct SQL queries.
- `task.claim` updates `pipeline_stage_run.status`, `assignee_type`, `assignee_ref`, and `claimed_at`; it does not create a separate claim record.
- `task.participant.add` shares an existing task with another user and records their role on `task_participant`.
- Single ingress family:
  - `post.ingest`
  - `post.plan`
  - `post.schedule`
  - `post.publish`
- Egress query family:
  - `post.get`, `post.list`
  - `message.list_unanswered`, `message.get_thread`
  - `message.get_translated`
  - `task.list`, `task.claim`, `task.complete`
  - `prompt.list`, `prompt.get`, `prompt.version.get`
  - `pipeline.get`, `pipeline.run.get`, `pipeline.stage_run.list`
  - `kpi.get`, `kpi.list`
  - `template.list`, `template.get`
- Outbound operator or agent actions are represented as dynamically spawned `pipeline_stage_run` rows in the current pipeline context.

Translation command family:
- `translation.detect_language`
- `translation.translate_for_operator`
- `translation.translate_outbound`

## 6.d AI-Assisted Decision Conversation Contract
1. `chat_session` is the operator-agent conversation surface used to reduce operator cognitive load while deciding, approving, debugging, reviewing, or completing work.
2. A chat session always belongs to one `workspace` and one `user`; anonymous or userless agent conversations are not valid product conversations.
3. A chat session may be workspace-level, or it may attach to exactly one concrete decision context through an explicit nullable foreign key.
4. Explicit chat attachment foreign keys are intentionally preferred over dynamic `subject_type` / `subject_id` pairs so the UML, constraints, and query paths show every supported decision surface.
5. Content decision contexts are `post`, `post_variant`, and `media_asset`.
6. Inbound and lead decision contexts are `interaction` and `lead_profile`; CRM facts are read through those contexts, not attached directly.
7. Work execution decision contexts are `pipeline_run`, `pipeline_stage`, `pipeline_stage_run`, and `job_run`.
8. Paid delivery and KPI decision contexts are `campaign`, `campaign_creative`, and `kpi_analysis`; provider binding facts are read through campaign or KPI analysis context, not attached directly.
9. Automation definition decision contexts are `system_prompt_version`, `script_bundle_version`, `pipeline_stage`, and `pipeline_version`.
10. Chat message history is stored on `chat_session.messages_json` rather than normalized into a separate message table.
11. If a conversation creates accountable work, the resulting action must be represented by a `pipeline_stage_run`; the `chat_session` remains the decision conversation, not the execution record.

Template command family:
- `template.create` / `template.update` / `template.disable`
- `template.validate` (parser + semantic validation)
- `template.compile_preview`
- `template.apply`

Prompt command family:
- `prompt.create` / `prompt.update` / `prompt.disable`
- `prompt.version.create` / `prompt.version.approve` / `prompt.version.retire`

Script bundle command family:
- `script_bundle.create` / `script_bundle.update` / `script_bundle.disable`
- `script_bundle.version.create` / `script_bundle.version.approve` / `script_bundle.version.retire`

Pipeline command family:
- `pipeline.create` / `pipeline.update` / `pipeline.disable`
- `pipeline.version.create` / `pipeline.version.activate` / `pipeline.version.retire`
- `pipeline.run.start`
- `pipeline.stage_run.complete`

Enterprise command family:
- `org.create` / `org.update`
- `user.invite` / `user.disable`
- `team.create` / `team.membership.add` / `team.membership.remove`
- `client.create` / `client.grant_team_access`
- `workspace.create` / `workspace.grant_team_access`
- `pipeline.version.grant_team_access`
- `task.participant.add`

## 7) Token Centralization Policy
- Tokens must not be stored plaintext in `.env` for long-term production operation.
- `.env` can bootstrap only initial credentials.
- Operational tokens live on `social_account_auth.encrypted_token_blob`.
- Rotation events must update `rotated_at`, `status`, and `key_version`.

## 8) KPI Prioritization Guidance
- Short-form video (reel/short/tiktok): retention + completion + watch duration are core.
- Carousel: completion-through-slide-end + saves + shares are core.
- Meme/static: shares + saves + profile actions are core.

## 9) Platform Scope
- Instagram
- TikTok
- X
- Facebook
- YouTube
- Reddit

Identity resolution rule:
- Identity resolution is **platform-local only**.
- No cross-platform identity merging in current scope.

## 10) Open Items
- Encryption/key management adapter for `social_account_auth`.
- Cross-repo read/write API around this SQLite store.
- Conflict policy for concurrent writers.
- Backup + restore policy for GitFS snapshots.
- Platform capability matrix for comment/reply APIs with `direct/derived/unavailable` coverage.
- Cost source adapters (ad APIs, paid API invoices, and compute/runtime exporters).

## 11) Baseline Task Template Keys
- `publish_target`
- `sync_publish_status`
- `ingest_comments`
- `ingest_mentions`
- `collect_kpi`
- `generate_response`
- `dispatch_reply`
- `analyze_performance`
- `analyze_lead`
- `recommend_next_action`
- `review_campaign_metrics`
- `recommend_campaign_next_action`
- `reconcile_cost`

Reliability note:
- KPI collection and comment ingestion are mandatory operational loops and must be continuously retried/monitored until resolved.

## 12) Migration Strategy (idempotent)
- Maintain ordered SQL migration files and execute all migrations on each startup.
- Every migration must be idempotent (`IF NOT EXISTS`, guarded updates, re-runnable DDL/DML).
- Keep migration bookkeeping outside the business schema through ordered migration files and SQLite `PRAGMA user_version`.
- Add migration verification tests:
  - bootstrap from empty DB -> expected final schema
  - replay full migration chain on already-migrated DB -> no drift/no failure
  - fixture DB on older version -> upgraded schema/data matches expected state
