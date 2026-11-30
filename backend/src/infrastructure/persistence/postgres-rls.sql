-- ============================================================================
-- TechBoutique — RLS adaptée aux tables tb_* (PostgreSQL)
-- À exécuter après les migrations. Défense en profondeur (les guards NestJS
-- restent l'autorité). Le pool pose app.current_boutique (uuid) par requête.
-- ============================================================================

ALTER TABLE IF EXISTS tb_stores          ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tb_products        ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tb_orders          ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tb_saas_invoices   ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tb_saas_payments   ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tb_memberships     ENABLE ROW LEVEL SECURITY;

CREATE POLICY tb_store_isolation ON tb_stores
  USING (id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY tb_product_isolation ON tb_products
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY tb_order_isolation ON tb_orders
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY tb_invoice_isolation ON tb_saas_invoices
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY tb_payment_isolation ON tb_saas_payments
  USING (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (store_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

CREATE POLICY tb_membership_isolation ON tb_memberships
  USING (boutique_id IS NULL OR boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid)
  WITH CHECK (boutique_id IS NULL OR boutique_id = NULLIF(current_setting('app.current_boutique', true), '')::uuid);

-- Index
CREATE INDEX IF NOT EXISTS idx_tb_orders_store ON tb_orders (store_id, created_at);
CREATE INDEX IF NOT EXISTS idx_tb_invoices_store ON tb_saas_invoices (store_id, status);
CREATE INDEX IF NOT EXISTS idx_tb_payments_store ON tb_saas_payments (store_id, created_at);

-- NB : adapter les noms de colonnes au schéma réel (store_id vs boutique_id).