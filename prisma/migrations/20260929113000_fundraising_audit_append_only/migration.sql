CREATE OR REPLACE FUNCTION prevent_fundraising_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'TRUNCATE' THEN
        RAISE EXCEPTION 'Fundraising audit log rows are append-only'
            USING ERRCODE = '55000';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF left(OLD."entityType", 12) = 'FUNDRAISING_'
            OR left(NEW."entityType", 12) = 'FUNDRAISING_' THEN
            RAISE EXCEPTION 'Fundraising audit log rows are append-only'
                USING ERRCODE = '55000';
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        IF left(OLD."entityType", 12) = 'FUNDRAISING_' THEN
            RAISE EXCEPTION 'Fundraising audit log rows are append-only'
                USING ERRCODE = '55000';
        END IF;
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "AuditLog_fundraising_append_only"
BEFORE UPDATE OR DELETE OR TRUNCATE ON "AuditLog"
FOR EACH ROW
EXECUTE FUNCTION prevent_fundraising_audit_log_mutation();