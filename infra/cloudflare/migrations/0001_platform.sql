-- D1 schema for Workers. A fresh database; legacy data is not copied automatically.
PRAGMA foreign_keys=ON;
CREATE TABLE app_user (
 id VARCHAR(36) PRIMARY KEY,
 email VARCHAR(254) NOT NULL UNIQUE,
 nickname VARCHAR(32) NOT NULL DEFAULT '',
 role VARCHAR(16) NOT NULL DEFAULT 'pending',
 language VARCHAR(16) NOT NULL DEFAULT 'system',
 onboarding_complete BOOLEAN NOT NULL DEFAULT FALSE,
 privacy_version VARCHAR(80) NOT NULL DEFAULT '',
 privacy_hash VARCHAR(64) NOT NULL DEFAULT '',
 analytics_consent BOOLEAN NOT NULL DEFAULT FALSE,
 business_version VARCHAR(80) NOT NULL DEFAULT '',
 business_hash VARCHAR(64) NOT NULL DEFAULT '',
 profile_revision BIGINT NOT NULL DEFAULT 0,
 created_at BIGINT NOT NULL
);
CREATE TABLE identity_link (
 provider VARCHAR(16) NOT NULL,
 subject VARCHAR(255) NOT NULL,
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 PRIMARY KEY(provider, subject),
 UNIQUE(provider, user_id)
);
CREATE TABLE auth_challenge (
 id VARCHAR(36) PRIMARY KEY,
 provider VARCHAR(16) NOT NULL,
 nonce_hash VARCHAR(64) NOT NULL,
 expires_at BIGINT NOT NULL
);
CREATE TABLE session_family (
 id VARCHAR(36) PRIMARY KEY,
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 created_at BIGINT NOT NULL,
 expires_at BIGINT NOT NULL,
 revoked BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE access_session (
 token_hash VARCHAR(64) PRIMARY KEY,
 family_id VARCHAR(36) NOT NULL REFERENCES session_family(id) ON DELETE CASCADE,
 expires_at BIGINT NOT NULL
);
CREATE TABLE refresh_session (
 token_hash VARCHAR(64) PRIMARY KEY,
 family_id VARCHAR(36) NOT NULL REFERENCES session_family(id) ON DELETE CASCADE,
 used BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE onboarding_draft (
 user_id VARCHAR(36) PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
 body TEXT NOT NULL,
 revision BIGINT NOT NULL DEFAULT 0,
 updated_at BIGINT NOT NULL
);
CREATE TABLE consent_receipt (
 id VARCHAR(36) PRIMARY KEY,
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 kind VARCHAR(24) NOT NULL,
 version VARCHAR(80) NOT NULL,
 document_hash VARCHAR(64) NOT NULL,
 language VARCHAR(16) NOT NULL,
 accepted BOOLEAN NOT NULL,
 created_at BIGINT NOT NULL
);
CREATE TABLE study_snapshot (
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 installation_id VARCHAR(80) NOT NULL,
 revision BIGINT NOT NULL,
 body TEXT NOT NULL,
 updated_at BIGINT NOT NULL,
 PRIMARY KEY(user_id, installation_id)
);
CREATE TABLE media_file (
 id VARCHAR(36) PRIMARY KEY,
 owner_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 created_at BIGINT NOT NULL
);
CREATE TABLE shop (
 id VARCHAR(36) PRIMARY KEY,
 owner_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 name VARCHAR(100) NOT NULL,
 city VARCHAR(60) NOT NULL,
 address VARCHAR(200) NOT NULL,
 description_ko VARCHAR(800) NOT NULL DEFAULT '',
 description_en VARCHAR(800) NOT NULL DEFAULT '',
 description_ja VARCHAR(800) NOT NULL DEFAULT '',
 hours VARCHAR(200) NOT NULL DEFAULT '',
 website VARCHAR(500) NOT NULL DEFAULT '',
 word_id VARCHAR(40) NOT NULL,
 photo_id VARCHAR(36) REFERENCES media_file(id),
 rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
 status VARCHAR(20) NOT NULL DEFAULT 'draft',
 review_note VARCHAR(500) NOT NULL DEFAULT '',
 revision BIGINT NOT NULL DEFAULT 0,
 updated_at BIGINT NOT NULL
);
CREATE TABLE campaign (
 id VARCHAR(36) PRIMARY KEY,
 shop_id VARCHAR(36) NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
 owner_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 product VARCHAR(40) NOT NULL,
 status VARCHAR(24) NOT NULL,
 trial BOOLEAN NOT NULL DEFAULT FALSE,
 starts_at BIGINT,
 ends_at BIGINT,
 created_at BIGINT NOT NULL
);
CREATE TABLE placement (
 id VARCHAR(36) PRIMARY KEY,
 campaign_id VARCHAR(36) NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
 shop_id VARCHAR(36) NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 word_id VARCHAR(40) NOT NULL,
 session_id VARCHAR(80) NOT NULL,
 expires_at BIGINT NOT NULL,
 UNIQUE(user_id, session_id)
);
CREATE TABLE activity_event (
 id VARCHAR(80) PRIMARY KEY,
 user_hash VARCHAR(64) NOT NULL,
 shop_id VARCHAR(36) NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
 placement_id VARCHAR(36) REFERENCES placement(id) ON DELETE CASCADE,
 kind VARCHAR(24) NOT NULL,
 source VARCHAR(24) NOT NULL,
 created_at BIGINT NOT NULL
);
CREATE INDEX activity_shop_time ON activity_event(shop_id, created_at);
CREATE TABLE place_report (
 id VARCHAR(36) PRIMARY KEY,
 shop_id VARCHAR(36) NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
 reporter_hash VARCHAR(64) NOT NULL,
 reason VARCHAR(32) NOT NULL,
 note VARCHAR(500) NOT NULL,
 resolved BOOLEAN NOT NULL DEFAULT FALSE,
 created_at BIGINT NOT NULL
);
CREATE TABLE audit_event (
 id VARCHAR(36) PRIMARY KEY,
 actor_hash VARCHAR(64) NOT NULL,
 action VARCHAR(80) NOT NULL,
 target VARCHAR(80) NOT NULL,
 created_at BIGINT NOT NULL
);
CREATE TABLE request_log (
 id VARCHAR(36) PRIMARY KEY,
 route VARCHAR(160) NOT NULL,
 method VARCHAR(10) NOT NULL,
 status INTEGER NOT NULL,
 duration_ms BIGINT NOT NULL,
 created_at BIGINT NOT NULL
);

ALTER TABLE shop ADD COLUMN sign_text VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE shop ADD COLUMN offerings_ko VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE shop ADD COLUMN offerings_en VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE shop ADD COLUMN offerings_ja VARCHAR(120) NOT NULL DEFAULT '';

-- Old approvals must not appear as published when required reading data is absent.
UPDATE campaign SET status = 'paused'
WHERE status = 'active' AND shop_id IN (
 SELECT id FROM shop WHERE status IN ('approved', 'pending') AND (
  sign_text = '' OR offerings_ko = '' OR offerings_en = '' OR offerings_ja = ''
 )
);
UPDATE shop SET status = 'draft', revision = revision + 1,
 review_note = '간판 전체 문구와 판매 상품 정보를 보완한 뒤 다시 심사를 요청해 주세요.'
WHERE status IN ('approved', 'pending') AND (
 sign_text = '' OR offerings_ko = '' OR offerings_en = '' OR offerings_ja = ''
);

CREATE TABLE media_deletion (
 id VARCHAR(36) PRIMARY KEY,
 created_at BIGINT NOT NULL
);

CREATE TABLE study_account (
 user_id VARCHAR(36) PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
 body TEXT NOT NULL,
 baseline TEXT NOT NULL,
 revision BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE study_import (
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 installation_id VARCHAR(80) NOT NULL,
 body TEXT NOT NULL,
 PRIMARY KEY(user_id, installation_id)
);
CREATE TABLE study_operation (
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 id VARCHAR(80) NOT NULL,
 kind VARCHAR(12) NOT NULL,
 target VARCHAR(240) NOT NULL,
 occurred_at BIGINT NOT NULL,
 body TEXT NOT NULL,
 PRIMARY KEY(user_id, id)
);
CREATE INDEX study_operation_target ON study_operation(user_id, kind, target, occurred_at);

ALTER TABLE shop ADD COLUMN sign_meaning_en VARCHAR(240) NOT NULL DEFAULT '';
ALTER TABLE shop ADD COLUMN sign_meaning_ja VARCHAR(240) NOT NULL DEFAULT '';

CREATE TABLE request_limit (
 bucket VARCHAR(80) PRIMARY KEY,
 window_id BIGINT NOT NULL,
 requests INTEGER NOT NULL
);
CREATE TABLE job_lease (
 name VARCHAR(80) PRIMARY KEY,
 owner VARCHAR(36) NOT NULL,
 expires_at BIGINT NOT NULL
);
INSERT INTO job_lease VALUES('maintenance','',0);

ALTER TABLE media_deletion ADD COLUMN last_attempt_at BIGINT NOT NULL DEFAULT 0;
CREATE INDEX media_deletion_fairness ON media_deletion(last_attempt_at, created_at);

ALTER TABLE shop ADD COLUMN menu_items TEXT NOT NULL DEFAULT '[]';
CREATE TABLE customer_review (
 id VARCHAR(36) PRIMARY KEY,
 shop_id VARCHAR(36) NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 body VARCHAR(1000) NOT NULL,
 language VARCHAR(2) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending',
 moderation_note VARCHAR(500) NOT NULL DEFAULT '',
 revision BIGINT NOT NULL DEFAULT 0,
 notice_version VARCHAR(40) NOT NULL,
 created_at BIGINT NOT NULL,
 updated_at BIGINT NOT NULL,
 UNIQUE(shop_id,user_id)
);
CREATE INDEX customer_review_shop_status ON customer_review(shop_id,status,updated_at);
CREATE TABLE customer_review_report (
 review_id VARCHAR(36) NOT NULL REFERENCES customer_review(id) ON DELETE CASCADE,
 user_id VARCHAR(36) NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 created_at BIGINT NOT NULL,
 PRIMARY KEY(review_id,user_id)
);

-- Only the QA profile can mark an illustrative business; ordinary owners cannot.
ALTER TABLE shop ADD COLUMN demo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE shop ADD COLUMN demo_photo_key VARCHAR(80) NOT NULL DEFAULT '';

ALTER TABLE activity_event ADD COLUMN session_id VARCHAR(80) NOT NULL DEFAULT '';
ALTER TABLE activity_event ADD COLUMN surface VARCHAR(20) NOT NULL DEFAULT '';
ALTER TABLE activity_event ADD COLUMN qualified BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX activity_exposure_lookup ON activity_event(user_hash,shop_id,session_id,surface);

ALTER TABLE shop ADD COLUMN publication_verified_at BIGINT;
ALTER TABLE shop ADD COLUMN publication_verification_note VARCHAR(500) NOT NULL DEFAULT '';

CREATE TABLE mutation_guard (id TEXT PRIMARY KEY, valid INTEGER NOT NULL CHECK(valid=1));
ALTER TABLE media_file ADD COLUMN size_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE media_file ADD COLUMN state TEXT NOT NULL DEFAULT 'ready';
CREATE TABLE usage_budget (bucket TEXT PRIMARY KEY, used INTEGER NOT NULL DEFAULT 0);
CREATE INDEX identity_user_lookup ON identity_link(user_id);
CREATE INDEX family_user_lookup ON session_family(user_id);
CREATE INDEX access_family_lookup ON access_session(family_id);
CREATE INDEX refresh_family_lookup ON refresh_session(family_id);
CREATE INDEX shop_owner_lookup ON shop(owner_id,updated_at);
CREATE INDEX shop_public_lookup ON shop(status,demo,id);
CREATE INDEX shop_photo_lookup ON shop(photo_id,status);
CREATE INDEX media_owner_lookup ON media_file(owner_id);
CREATE INDEX event_user_lookup ON activity_event(user_hash);
CREATE INDEX report_user_lookup ON place_report(reporter_hash);
CREATE UNIQUE INDEX qualified_exposure_unique ON activity_event(user_hash,shop_id,session_id,surface) WHERE qualified=TRUE;
CREATE INDEX campaign_shop_lookup ON campaign(shop_id,status);
CREATE INDEX campaign_owner_lookup ON campaign(owner_id,created_at);
CREATE INDEX customer_review_user_lookup ON customer_review(user_id);
CREATE INDEX customer_review_report_user_lookup ON customer_review_report(user_id);
CREATE INDEX auth_challenge_expiry ON auth_challenge(expires_at);
CREATE INDEX session_family_expiry ON session_family(expires_at);
CREATE INDEX access_session_expiry ON access_session(expires_at);
CREATE INDEX audit_expiry ON audit_event(created_at);
CREATE INDEX request_log_expiry ON request_log(created_at);
CREATE INDEX activity_expiry ON activity_event(created_at);
CREATE INDEX place_report_expiry ON place_report(created_at);
