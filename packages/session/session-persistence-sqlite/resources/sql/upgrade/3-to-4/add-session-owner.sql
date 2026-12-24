-- Adds the owning tenant and user of each Session and exposes them on the Session summary view.
ALTER TABLE sessions ADD COLUMN tenant_id INTEGER;
ALTER TABLE sessions ADD COLUMN user_id INTEGER;

DROP VIEW session_summary;

CREATE VIEW session_summary AS
  SELECT s.session_id, s.created_at, s.cwd, s.parent_session, s.origin, s.agent_preset, s.tenant_id, s.user_id,
    s.inherited_count, COALESCE(t.seq + 1, g.base_seq) AS event_count, t.time AS last_event_time
  FROM sessions s JOIN segments g ON g.segment_id = s.head_segment_id
  LEFT JOIN events t ON t.segment_id = s.head_segment_id
    AND t.seq = (SELECT max(seq) FROM events WHERE segment_id = s.head_segment_id);
