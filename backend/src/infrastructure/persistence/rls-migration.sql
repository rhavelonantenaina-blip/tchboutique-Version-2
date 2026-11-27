-- ============================================================================
-- Techzone Cloud — M00/M03/M05 : Row-Level Security (RLS) PostgreSQL
-- À appliquer APRÈS les migrations Prisma, dans un environnement PostgreSQL.
-- Les guards NestJS restent l'autorité ; la RLS est une défense en profondeur.
-- Hypothèse : une variable de session `app.current_boutique` (uuid) et
-- `app.current_org` (uuid) est posée par le pool à chaque requête authentifiée.
-- ============================================================================

-- 1) Activer RLS sur les tables métier scopées boutique
ALTER TABLE "Boutique"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Membership"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaaSInvoice"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaaSPayment"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaaSQuotaCounter"    ENABLE ROW LEVEL SECURITY;

-- 2) Politiques : lecture/écriture limitées au contexte courant
CREATE POLICY boutique_isolation ON "Boutique"
  USING (id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY membership_isolation ON "Membership"
  USING (boutique_id IS NULL
         OR boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (boutique_id IS NULL
              OR boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY invoice_isolation ON "SaaSInvoice"
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY payment_isolation ON "SaaSPayment"
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY quota_isolation ON "SaaSQuotaCounter"
  USING (boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

-- 3) Superadmin plateforme : contournement NON automatique (pas de BYPASSRLS).
--    Un rôle technique dédié peut recevoir BYPASSRLS uniquement pour l'infra.
-- CREATE ROLE techzone_platform WITH BYPASSRLS LOGIN;

-- 4) Contraintes complémentaires (exemples)
ALTER TABLE "SaaSInvoice" ADD CONSTRAINT chk_invoice_total_nonneg CHECK (total >= 0);
ALTER TABLE "SaaSPayment" ADD CONSTRAINT chk_payment_amount_pos CHECK (amount > 0);
ALTER TABLE "SaaSPayment" ADD CONSTRAINT uq_provider_ref UNIQUE (provider, external_reference);

-- 5) Index utiles
CREATE INDEX IF NOT EXISTS idx_invoice_store_status ON "SaaSInvoice" (store_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_store_created ON "SaaSPayment" (store_id, created_at);
CREATE INDEX IF NOT EXISTS idx_membership_user_status ON "Membership" (user_id, status);

-- NB : adapter les noms de colonnes/tables au schéma Prisma réel avant exécution.