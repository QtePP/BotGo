-- Bind proof values derived on the server. Issue the session in this transaction.
UPDATE uat_desktop_grant
   SET consumed_at = clock_timestamp()
 WHERE state_digest = :stateDigest
   AND nonce_digest = :nonceDigest
   AND client_id = :clientId
   AND instance_id = :instanceId
   AND code_challenge = :challengeFromVerifier
   AND consumed_at IS NULL
   AND issued_at <= clock_timestamp()
   AND expires_at > clock_timestamp()
 RETURNING account_id;
