-- REVIEW ONLY: not applied by this task. Preserve the historical migration file.
-- Run only after inspecting the migration state and the existing AuditLog table.
BEGIN;
CREATE OR REPLACE FUNCTION prevent_fundraising_audit_log_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'Fundraising audit log rows are append-only' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF left(OLD."entityType", 12) = 'FUNDRAISING_' OR left(NEW."entityType", 12) = 'FUNDRAISING_' THEN
      RAISE EXCEPTION 'Fundraising audit log rows are append-only' USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;
  IF left(OLD."entityType", 12) = 'FUNDRAISING_' THEN
    RAISE EXCEPTION 'Fundraising audit log rows are append-only' USING ERRCODE = '55000';
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS "AuditLog_fundraising_append_only" ON "AuditLog";
CREATE TRIGGER "AuditLog_fundraising_append_only"
BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW
EXECUTE FUNCTION prevent_fundraising_audit_log_mutation();
DROP TRIGGER IF EXISTS "AuditLog_fundraising_no_truncate" ON "AuditLog";
CREATE TRIGGER "AuditLog_fundraising_no_truncate"
BEFORE TRUNCATE ON "AuditLog" FOR EACH STATEMENT
EXECUTE FUNCTION prevent_fundraising_audit_log_mutation();
COMMIT;
