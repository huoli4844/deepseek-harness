-- Reads the recorded owning tenant and user of one Session.
-- Binds: session_id.
SELECT tenant_id, user_id FROM sessions WHERE session_id = ?;
