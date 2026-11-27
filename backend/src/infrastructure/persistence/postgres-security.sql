-- ============================================================================
-- Techzone Cloud — Durcissement & sécurité PostgreSQL (production)
-- À exécuter APRÈS les migrations Prisma, avec un rôle de migration (owner).
-- Les guards NestJS restent l'autorité ; RLS + rôles = défense en profondeur.
-- Hypothèse : le pool applicatif pose `app.current_boutique` (uuid) par requête.
-- ============================================================================

-- 1) Rôles least-privilege (pas de BYPASSRLS pour l'app)
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'techzone_app') THEN
    CREATE ROLE techzone_app LOGIN NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'techzone_readonly') THEN
    CREATE ROLE techzone_readonly LOGIN NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'techzone_migrator') THEN
    CREATE ROLE techzone_migrator LOGIN;
  END IF;
END $$;

-- 2) Révoquer les privilèges publics par défaut sur le schéma
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO techzone_app, techzone_readonly;

-- 3) Activer RLS sur les tables scopées boutique
ALTER TABLE IF EXISTS "Boutique"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Membership"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "SaaSInvoice"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "SaaSPayment"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "SaaSQuotaCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "AccessRoleGrant"  ENABLE ROW LEVEL SECURITY;

-- 4) Politiques d'isolation (contexte serveur, jamais le body client)
CREATE POLICY boutique_isolation ON "Boutique"
  USING (id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY membership_isolation ON "Membership"
  USING (boutique_id IS NULL OR boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (boutique_id IS NULL OR boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY invoice_isolation ON "SaaSInvoice"
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY payment_isolation ON "SaaSPayment"
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY quota_isolation ON "SaaSQuotaCounter"
  USING (boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY grant_isolation ON "AccessRoleGrant"
  USING (boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

-- 5) Contraintes d'intégrité (montants, unicités)
ALTER TABLE IF EXISTS "SaaSInvoice" DROP CONSTRAINT IF EXISTS chk_invoice_total_nonneg;
ALTER TABLE IF EXISTS "SaaSInvoice" ADD CONSTRAINT chk_invoice_total_nonneg CHECK (total >= 0);

ALTER TABLE IF EXISTS "SaaSPayment" DROP CONSTRAINT IF EXISTS chk_payment_amount_pos;
ALTER TABLE IF EXISTS "SaaSPayment" ADD CONSTRAINT chk_payment_amount_pos CHECK (amount > 0);

ALTER TABLE IF EXISTS "SaaSPayment" DROP CONSTRAINT IF EXISTS uq_provider_ref;
ALTER TABLE IF EXISTS "SaaSPayment" ADD CONSTRAINT uq_provider_ref UNIQUE (provider, external_reference);

-- 6) Index de performance/isolation
CREATE INDEX IF NOT EXISTS idx_invoice_store_status  ON "SaaSInvoice" (store_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_store_created ON "SaaSPayment" (store_id, created_at);
CREATE INDEX IF NOT EXISTS idx_membership_user_status ON "Membership" (user_id, status);
CREATE INDEX IF NOT EXISTS idx_grant_boutique_user    ON "AccessRoleGrant" (boutique_id, user_id, status);

-- 7) Journal d'audit append-only (empêcher UPDATE/DELETE applicatif)
CREATE TABLE IF NOT EXISTS "SecurityAudit" (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    UUID,
  action      TEXT NOT NULL,
  target_type TEXT,
  target_id   TEXT,
  request_id  TEXT,
  ip          INET,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
REVOKE UPDATE, DELETE ON "SecurityAudit" FROM techzone_app;
GRANT SELECT, INSERT ON "SecurityAudit" TO techzone_app;

-- 8) Grants minimaux (schéma public)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO techzone_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO techzone_readonly;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO techzone_app;

-- 9) Durcissement connexion (à appliquer côté serveur / postgresql.conf)
--    ssl = on
--    password_encryption = scram-sha-256
--    log_connections = on ; log_disconnections = on ; log_min_duration_statement = 1000
--    pgaudit.log = write, ddl, role (si pgaudit installé)

-- 10) Vérifications post-exécution
--    SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public';
--    SET app.current_boutique = '<uuid>'; SELECT count(*) FROM "SaaSInvoice"; -- doit être 0 hors périmètre
-- NB : adapter noms de tables/colonnes au schéma Prisma réel avant exécution.