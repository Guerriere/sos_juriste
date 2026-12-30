-- =============================================================================
-- SOS Juriste + CabinetPro — POLITIQUES RLS, CONTRAINTES & TRIGGERS (LOT 1)
-- Statut : PROPOSITION SQL (PostgreSQL 15+) à intégrer dans une migration Prisma
--          après validation du monorepo et de schema.prisma.
--
-- Variables de session obligatoirement posées côté API (SET LOCAL dans chaque
-- transaction Prisma $transaction) :
--   - app.current_user_id    : UUID de l'utilisateur authentifié
--   - app.current_cabinet_id : UUID du cabinet actif (optionnel hors CabinetPro)
--   - app.current_role       : rôle global ou cabinet effectif vérifié serveur
--   - app.support_access_id  : UUID d'un ExceptionalSupportAccess actif (rare)
--
-- ⚠️ IMPORTANT :
--   - Le rôle PostgreSQL applicatif (`app_runtime`) ne doit PAS être superuser
--     ni avoir BYPASSRLS.
--   - Toujours combiner `forCabinet()` côté NestJS ET RLS côté PostgreSQL
--     (défense en profondeur — REC-01, REC-02, REC-04).
-- =============================================================================

-- 0. Extensions requises
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "unaccent";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Fonctions utilitaires null-safe pour lire le contexte de session
CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS uuid AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION app_current_cabinet_id() RETURNS uuid AS $$
  SELECT NULLIF(current_setting('app.current_cabinet_id', true), '')::uuid;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION app_current_role() RETURNS text AS $$
  SELECT NULLIF(current_setting('app.current_role', true), '');
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION app_support_access_valid(target_cabinet uuid, target_dossier uuid DEFAULT NULL)
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1
    FROM exceptional_support_accesses esa
    WHERE esa.id = NULLIF(current_setting('app.support_access_id', true), '')::uuid
      AND esa."supportUserId" = app_current_user_id()
      AND esa."cabinetId" = target_cabinet
      AND (esa."dossierId" IS NULL OR esa."dossierId" = target_dossier)
      AND esa."revokedAt" IS NULL
      AND esa."startsAt" <= now()
      AND esa."expiresAt" > now()
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

-- Helper : l'utilisateur courant est-il membre ACTIF (non expiré) du cabinet ?
CREATE OR REPLACE FUNCTION app_is_active_cabinet_member(target_cabinet uuid)
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1
    FROM cabinet_members cm
    WHERE cm."cabinetId" = target_cabinet
      AND cm."userId" = app_current_user_id()
      AND cm.status = 'ACTIVE'
      AND (cm."validUntil" IS NULL OR cm."validUntil" > now())
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

-- Helper : l'utilisateur courant a-t-il accès au dossier (incluant restriction nominative) ?
CREATE OR REPLACE FUNCTION app_can_access_dossier(target_cabinet uuid, target_dossier uuid)
RETURNS boolean AS $$
  SELECT
    (
      app_is_active_cabinet_member(target_cabinet)
      AND target_cabinet = app_current_cabinet_id()
      AND EXISTS (
        SELECT 1
        FROM dossiers d
        JOIN cabinet_members cm
          ON cm."cabinetId" = d."cabinetId"
         AND cm."userId" = app_current_user_id()
         AND cm.status = 'ACTIVE'
         AND (cm."validUntil" IS NULL OR cm."validUntil" > now())
        WHERE d.id = target_dossier
          AND d."cabinetId" = target_cabinet
          -- Comptable/caissier n'a pas accès au contenu juridique par défaut (§3.2)
          AND cm.role <> 'COMPTABLE_CAISSIER'
          AND (
            d.confidentiality = 'CABINET_STANDARD'
            OR cm.role = 'ASSOCIE_TITULAIRE'
            OR d."leadMemberId" = cm.id
            OR EXISTS (
              SELECT 1
              FROM dossier_members dm
              WHERE dm."dossierId" = d.id
                AND dm."memberId" = cm.id
                AND dm."revokedAt" IS NULL
            )
          )
      )
    )
    OR app_support_access_valid(target_cabinet, target_dossier);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

-- =============================================================================
-- 1. CONTRAINTES D'INTÉGRITÉ MÉTIER CRITIQUES
-- =============================================================================

-- Au moins un identifiant (email OU phone) par utilisateur
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_email_or_phone;
ALTER TABLE users
  ADD CONSTRAINT chk_users_email_or_phone
  CHECK (email IS NOT NULL OR phone IS NOT NULL);

-- Note 1..5 sur les avis
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS chk_reviews_rating_range;
ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_rating_range
  CHECK (rating BETWEEN 1 AND 5);

-- Tarif indicatif cohérent
ALTER TABLE professional_profiles DROP CONSTRAINT IF EXISTS chk_pro_fee_range;
ALTER TABLE professional_profiles
  ADD CONSTRAINT chk_pro_fee_range
  CHECK (
    "indicativeFeeMinXaf" IS NULL
    OR "indicativeFeeMaxXaf" IS NULL
    OR "indicativeFeeMaxXaf" >= "indicativeFeeMinXaf"
  );

-- Stagiaire : date de fin obligatoire + journalisation renforcée (§3.2)
ALTER TABLE cabinet_members DROP CONSTRAINT IF EXISTS chk_stagiaire_has_expiry_and_audit;
ALTER TABLE cabinet_members
  ADD CONSTRAINT chk_stagiaire_has_expiry_and_audit
  CHECK (
    role <> 'STAGIAIRE'
    OR ("validUntil" IS NOT NULL AND "strictAudit" = true)
  );

-- Une DossierNote ne peut jamais changer sa visibilité vers CLIENT_VISIBLE
ALTER TABLE dossier_notes DROP CONSTRAINT IF EXISTS chk_dossier_notes_always_internal;
ALTER TABLE dossier_notes
  ADD CONSTRAINT chk_dossier_notes_always_internal
  CHECK (visibility = 'INTERNAL_ONLY');

-- Un fil SOS_REQUEST ne peut contenir que des messages CLIENT_VISIBLE
CREATE OR REPLACE FUNCTION trg_check_message_visibility() RETURNS trigger AS $$
DECLARE
  conv_scope text;
BEGIN
  SELECT scope::text INTO conv_scope FROM conversations WHERE id = NEW."conversationId";
  IF conv_scope = 'SOS_REQUEST' AND NEW.visibility <> 'CLIENT_VISIBLE' THEN
    RAISE EXCEPTION 'Les messages internes ne sont jamais autorisés dans une conversation SOS_REQUEST';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS check_message_visibility ON messages;
CREATE TRIGGER check_message_visibility
  BEFORE INSERT OR UPDATE ON messages
  FOR EACH ROW EXECUTE FUNCTION trg_check_message_visibility();

-- Anti double réservation de rendez-vous (nécessite btree_gist)
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE appointments DROP CONSTRAINT IF EXISTS chk_appointment_time_order;
ALTER TABLE appointments
  ADD CONSTRAINT chk_appointment_time_order
  CHECK ("endsAt" > "startsAt");

ALTER TABLE appointments DROP CONSTRAINT IF EXISTS excl_appointments_no_overlap;
ALTER TABLE appointments
  ADD CONSTRAINT excl_appointments_no_overlap
  EXCLUDE USING gist (
    "professionalProfileId" WITH =,
    tsrange("startsAt", "endsAt", '[)') WITH &&
  )
  WHERE (status IN ('PROPOSED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'));

-- DossierParty : soit clientId, soit thirdPartyId (exclusif)
ALTER TABLE dossier_parties DROP CONSTRAINT IF EXISTS chk_dossier_party_exactly_one;
ALTER TABLE dossier_parties
  ADD CONSTRAINT chk_dossier_party_exactly_one
  CHECK (
    ("clientId" IS NOT NULL AND "thirdPartyId" IS NULL)
    OR ("clientId" IS NULL AND "thirdPartyId" IS NOT NULL)
  );

-- Diffusion multi-destinataires (M-02) :
-- 1) Au plus une demande ACCEPTEE par groupe d'envoi
CREATE UNIQUE INDEX IF NOT EXISTS uq_legal_requests_one_accepted_per_group
  ON legal_requests ("dispatchGroupId")
  WHERE "dispatchGroupId" IS NOT NULL AND status = 'ACCEPTEE';

-- 2) Cohérence du gagnant sur request_dispatch_groups."acceptedByRequestId"
CREATE OR REPLACE FUNCTION trg_check_dispatch_group_winner() RETURNS trigger AS $$
DECLARE
  req_group_id uuid;
  req_status text;
BEGIN
  IF NEW."acceptedByRequestId" IS NOT NULL THEN
    SELECT "dispatchGroupId", status::text
      INTO req_group_id, req_status
      FROM legal_requests
     WHERE id = NEW."acceptedByRequestId";

    IF req_group_id IS DISTINCT FROM NEW.id THEN
      RAISE EXCEPTION 'La demande gagnante (%) n''appartient pas au groupe (%)', NEW."acceptedByRequestId", NEW.id;
    END IF;

    IF req_status <> 'ACCEPTEE' THEN
      RAISE EXCEPTION 'La demande gagnante (%) doit être au statut ACCEPTEE (actuel: %)', NEW."acceptedByRequestId", req_status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS check_dispatch_group_winner ON request_dispatch_groups;
CREATE CONSTRAINT TRIGGER check_dispatch_group_winner
  AFTER INSERT OR UPDATE OF "acceptedByRequestId" ON request_dispatch_groups
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION trg_check_dispatch_group_winner();

-- =============================================================================
-- 2. CONTINUITÉ CABINET : INTERDICTION D'UN CABINET ACTIF SANS TITULAIRE
-- =============================================================================

CREATE OR REPLACE FUNCTION trg_ensure_cabinet_has_owner() RETURNS trigger AS $$
DECLARE
  target_cabinet uuid;
  cabinet_is_active boolean;
  owner_count integer;
BEGIN
  target_cabinet := COALESCE(NEW."cabinetId", OLD."cabinetId");

  SELECT (status = 'ACTIVE' AND "deletedAt" IS NULL)
    INTO cabinet_is_active
    FROM cabinets
   WHERE id = target_cabinet;

  IF cabinet_is_active THEN
    SELECT COUNT(*)
      INTO owner_count
      FROM cabinet_members
     WHERE "cabinetId" = target_cabinet
       AND role = 'ASSOCIE_TITULAIRE'
       AND status = 'ACTIVE'
       AND ("validUntil" IS NULL OR "validUntil" > now());

    IF owner_count < 1 THEN
      RAISE EXCEPTION 'Un cabinet actif doit conserver au moins un associé/titulaire actif (cabinetId=%)', target_cabinet;
    END IF;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ensure_cabinet_has_owner ON cabinet_members;
CREATE CONSTRAINT TRIGGER ensure_cabinet_has_owner
  AFTER INSERT OR UPDATE OR DELETE ON cabinet_members
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION trg_ensure_cabinet_has_owner();

-- =============================================================================
-- 3. IMMUABILITÉ : AUDIT_LOGS, KYC_DECISION_LOGS, DOSSIER_EVENTS, DEADLINES
-- =============================================================================

CREATE OR REPLACE FUNCTION trg_forbid_update_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Opération % interdite : table % en ajout seul (immuable)', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_immutable ON audit_logs;
CREATE TRIGGER audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION trg_forbid_update_delete();

DROP TRIGGER IF EXISTS kyc_decision_logs_immutable ON kyc_decision_logs;
CREATE TRIGGER kyc_decision_logs_immutable
  BEFORE UPDATE OR DELETE ON kyc_decision_logs
  FOR EACH ROW EXECUTE FUNCTION trg_forbid_update_delete();

DROP TRIGGER IF EXISTS dossier_events_immutable ON dossier_events;
CREATE TRIGGER dossier_events_immutable
  BEFORE UPDATE OR DELETE ON dossier_events
  FOR EACH ROW EXECUTE FUNCTION trg_forbid_update_delete();

DROP TRIGGER IF EXISTS share_link_access_logs_immutable ON share_link_access_logs;
CREATE TRIGGER share_link_access_logs_immutable
  BEFORE UPDATE OR DELETE ON share_link_access_logs
  FOR EACH ROW EXECUTE FUNCTION trg_forbid_update_delete();

-- Deadlines : suppression physique interdite (utiliser cancelled_at + cancel_reason)
CREATE OR REPLACE FUNCTION trg_forbid_physical_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Suppression physique interdite sur %. Utilisez une annulation tracée (cancelled_at + cancel_reason).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS deadlines_no_delete ON deadlines;
CREATE TRIGGER deadlines_no_delete
  BEFORE DELETE ON deadlines
  FOR EACH ROW EXECUTE FUNCTION trg_forbid_physical_delete();

-- =============================================================================
-- 4. ROW LEVEL SECURITY (RLS) — ISOLATION MULTI-CABINETS & DOSSIERS SENSIBLES
-- =============================================================================

-- Tables cabinet-scoped génériques
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'cabinet_sites',
    'cabinet_members',
    'cabinet_invitations',
    'cabinet_business_packs',
    'clients',
    'third_parties',
    'external_links',
    'sync_events',
    'share_links',
    'deadline_reminders'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- Politique stricte d'isolation cabinet sur clients / third_parties / sites / etc.
DROP POLICY IF EXISTS clients_cabinet_isolation ON clients;
CREATE POLICY clients_cabinet_isolation ON clients
  USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  );

DROP POLICY IF EXISTS third_parties_cabinet_isolation ON third_parties;
CREATE POLICY third_parties_cabinet_isolation ON third_parties
  USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  );

DROP POLICY IF EXISTS cabinet_sites_isolation ON cabinet_sites;
CREATE POLICY cabinet_sites_isolation ON cabinet_sites
  USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  );

-- Un utilisateur peut voir ses propres appartenances pour le sélecteur d'espace
DROP POLICY IF EXISTS cabinet_members_select ON cabinet_members;
CREATE POLICY cabinet_members_select ON cabinet_members
  FOR SELECT USING (
    "userId" = app_current_user_id()
    OR (
      "cabinetId" = app_current_cabinet_id()
      AND app_is_active_cabinet_member("cabinetId")
    )
  );

DROP POLICY IF EXISTS cabinet_members_modify ON cabinet_members;
CREATE POLICY cabinet_members_modify ON cabinet_members
  FOR ALL USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  );

DROP POLICY IF EXISTS external_links_isolation ON external_links;
CREATE POLICY external_links_isolation ON external_links
  USING ("cabinetId" = app_current_cabinet_id() AND app_is_active_cabinet_member("cabinetId"))
  WITH CHECK ("cabinetId" = app_current_cabinet_id() AND app_is_active_cabinet_member("cabinetId"));

DROP POLICY IF EXISTS sync_events_isolation ON sync_events;
CREATE POLICY sync_events_isolation ON sync_events
  USING ("cabinetId" = app_current_cabinet_id() AND app_is_active_cabinet_member("cabinetId"))
  WITH CHECK ("cabinetId" = app_current_cabinet_id() AND app_is_active_cabinet_member("cabinetId"));

-- Tables soumises à restriction nominative par dossier (REC-02, REC-04)
ALTER TABLE dossiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE dossiers FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dossiers_access ON dossiers;
CREATE POLICY dossiers_access ON dossiers
  USING (app_can_access_dossier("cabinetId", id))
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  );

-- Notes internes : JAMAIS visibles par SECRETAIRE_ACCUEIL ni COMPTABLE_CAISSIER (§3.2)
ALTER TABLE dossier_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dossier_notes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dossier_notes_strict_access ON dossier_notes;
CREATE POLICY dossier_notes_strict_access ON dossier_notes
  USING (
    app_can_access_dossier("cabinetId", "dossierId")
    AND EXISTS (
      SELECT 1
      FROM cabinet_members cm
      WHERE cm."cabinetId" = dossier_notes."cabinetId"
        AND cm."userId" = app_current_user_id()
        AND cm.status = 'ACTIVE'
        AND cm.role NOT IN ('SECRETAIRE_ACCUEIL', 'COMPTABLE_CAISSIER')
    )
  )
  WITH CHECK (
    visibility = 'INTERNAL_ONLY'
    AND app_can_access_dossier("cabinetId", "dossierId")
    AND EXISTS (
      SELECT 1
      FROM cabinet_members cm
      WHERE cm."cabinetId" = dossier_notes."cabinetId"
        AND cm."userId" = app_current_user_id()
        AND cm.status = 'ACTIVE'
        AND cm.role NOT IN ('SECRETAIRE_ACCUEIL', 'COMPTABLE_CAISSIER')
    )
  );

-- Événements, audiences, actes, tâches, échéances, documents
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'dossier_events',
    'hearings',
    'procedure_acts',
    'deadlines',
    'documents',
    'document_versions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

DROP POLICY IF EXISTS dossier_events_access ON dossier_events;
CREATE POLICY dossier_events_access ON dossier_events
  USING (app_can_access_dossier("cabinetId", "dossierId"))
  WITH CHECK (app_can_access_dossier("cabinetId", "dossierId"));

DROP POLICY IF EXISTS hearings_access ON hearings;
CREATE POLICY hearings_access ON hearings
  USING (app_can_access_dossier("cabinetId", "dossierId"))
  WITH CHECK (app_can_access_dossier("cabinetId", "dossierId"));

DROP POLICY IF EXISTS procedure_acts_access ON procedure_acts;
CREATE POLICY procedure_acts_access ON procedure_acts
  USING (app_can_access_dossier("cabinetId", "dossierId"))
  WITH CHECK (app_can_access_dossier("cabinetId", "dossierId"));

DROP POLICY IF EXISTS deadlines_access ON deadlines;
CREATE POLICY deadlines_access ON deadlines
  USING (app_can_access_dossier("cabinetId", "dossierId"))
  WITH CHECK (app_can_access_dossier("cabinetId", "dossierId"));

DROP POLICY IF EXISTS documents_access ON documents;
CREATE POLICY documents_access ON documents
  USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
    AND ("dossierId" IS NULL OR app_can_access_dossier("cabinetId", "dossierId"))
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
    AND ("dossierId" IS NULL OR app_can_access_dossier("cabinetId", "dossierId"))
  );

DROP POLICY IF EXISTS document_versions_access ON document_versions;
CREATE POLICY document_versions_access ON document_versions
  USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
  );

-- Tâches : rattachées au cabinet, filtrées par dossier si renseigné
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tasks_access ON tasks;
CREATE POLICY tasks_access ON tasks
  USING (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
    AND ("dossierId" IS NULL OR app_can_access_dossier("cabinetId", "dossierId"))
  )
  WITH CHECK (
    "cabinetId" = app_current_cabinet_id()
    AND app_is_active_cabinet_member("cabinetId")
    AND ("dossierId" IS NULL OR app_can_access_dossier("cabinetId", "dossierId"))
  );

-- Journal d'audit : insertion autorisée, lecture restreinte au cabinet ou ADMIN_PLATEFORME
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_insert ON audit_logs;
CREATE POLICY audit_logs_insert ON audit_logs
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS audit_logs_select ON audit_logs;
CREATE POLICY audit_logs_select ON audit_logs
  FOR SELECT USING (
    app_current_role() IN ('ADMIN_PLATEFORME', 'ADMIN_SOS', 'SUPPORT_AUDIT')
    OR (
      "cabinetId" = app_current_cabinet_id()
      AND app_is_active_cabinet_member("cabinetId")
      AND EXISTS (
        SELECT 1
        FROM cabinet_members cm
        WHERE cm."cabinetId" = audit_logs."cabinetId"
          AND cm."userId" = app_current_user_id()
          AND cm.status = 'ACTIVE'
          AND cm.role = 'ASSOCIE_TITULAIRE'
      )
    )
  );

-- =============================================================================
-- 5. INDEX RECHERCHE FRANÇAISE TOLÉRANTE (UNACCENT + PG_TRGM)
-- =============================================================================

-- Wrapper IMMUTABLE requis pour indexer unaccent() sous PostgreSQL
CREATE OR REPLACE FUNCTION f_unaccent(text)
RETURNS text AS $$
  SELECT public.unaccent('public.unaccent', COALESCE($1, ''));
$$ LANGUAGE sql IMMUTABLE PARALLEL SAFE;

-- Annuaire SOS Juriste (recherche sans accents, fautes légères)
CREATE INDEX IF NOT EXISTS idx_pro_profiles_name_trgm
  ON professional_profiles
  USING gin (lower(f_unaccent("displayName")) gin_trgm_ops)
  WHERE "isPubliclyListed" = true;

CREATE INDEX IF NOT EXISTS idx_pro_profiles_bio_trgm
  ON professional_profiles
  USING gin (lower(f_unaccent("bioFr")) gin_trgm_ops)
  WHERE "isPubliclyListed" = true;

CREATE INDEX IF NOT EXISTS idx_specialties_name_trgm
  ON specialties
  USING gin (lower(f_unaccent("nameFr")) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_cities_name_trgm
  ON cities
  USING gin (lower(f_unaccent("nameFr")) gin_trgm_ops);

-- CabinetPro : clients (détection doublons + recherche rapide) & dossiers
CREATE INDEX IF NOT EXISTS idx_clients_name_trgm
  ON clients
  USING gin (lower(f_unaccent("displayName")) gin_trgm_ops)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS idx_third_parties_name_trgm
  ON third_parties
  USING gin (lower(f_unaccent("displayName")) gin_trgm_ops)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS idx_dossiers_title_ref_trgm
  ON dossiers
  USING gin (lower(f_unaccent(reference || ' ' || title)) gin_trgm_ops)
  WHERE "deletedAt" IS NULL;
