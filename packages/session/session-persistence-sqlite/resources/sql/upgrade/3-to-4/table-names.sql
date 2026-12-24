-- Lists the names of the stored tables, to check that version 3 holds the event-row tables before upgrading.
SELECT name FROM sqlite_schema WHERE type = 'table';
