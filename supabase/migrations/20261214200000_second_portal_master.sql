-- Keep the exact login addresses out of published source. Compare the UTF-8
-- bytes of the stored email without expanding aliases or matching by domain.
-- Eligibility only: assignment and revocation are separate staff operations.
ALTER TABLE nova_evidence_private.hub_staff
  DROP CONSTRAINT hub_admin_owner_only,
  ADD CONSTRAINT hub_admin_owner_only CHECK (
    -- The existing portal owner alone can manage accounts.
    sha256(convert_to(email, 'UTF8')) =
      decode('e8378c0f560c7e06c366014a5e0e1c925a1c0831d79957ceca54627b92f4819c', 'hex')
    OR (
      accounts_manage IS FALSE
      AND (
        role <> 'master'
        OR sha256(convert_to(email, 'UTF8')) =
          decode('8d8f28755b183e24143547d1d4d792e8bdc3576c7d8f989cdd613ae11928a89a', 'hex')
      )
    )
  );
