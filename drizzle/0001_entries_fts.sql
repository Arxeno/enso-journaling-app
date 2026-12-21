-- Full-text index from the PRD schema, kept for search (B3, v1.1).
-- It is external-content and left empty for now: the v1.1 migration that ships
-- search adds the sync triggers and runs INSERT INTO entries_fts(entries_fts) VALUES('rebuild').
CREATE VIRTUAL TABLE `entries_fts` USING fts5(body, content='entries');
