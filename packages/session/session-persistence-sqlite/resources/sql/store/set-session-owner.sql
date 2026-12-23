-- Records the owning tenant and user of one Session.
-- Binds: tenant_id, user_id, session_id.
UPDATE sessions SET tenant_id = ?, user_id = ? WHERE session_id = ?;
