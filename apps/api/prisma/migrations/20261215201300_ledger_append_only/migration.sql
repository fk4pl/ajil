-- Hard rule: the ledger is append-only.
-- Corrections are made by inserting a REVERSAL entry, never by changing history.
-- This trigger makes the rule hold even for code or people that bypass the application.

CREATE OR REPLACE FUNCTION ledger_entry_block_changes()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'LedgerEntry is append-only: % is not allowed. Add a REVERSAL entry instead.', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_entry_append_only
BEFORE UPDATE OR DELETE ON "LedgerEntry"
FOR EACH ROW
EXECUTE FUNCTION ledger_entry_block_changes();
