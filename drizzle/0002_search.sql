-- B3: keeps entries_fts in step with every change to an entry's text, and fills it
-- from what is already written. The index finds entries by rowid, so never VACUUM
-- while there are entries: SQLite may renumber them.
CREATE TRIGGER `entries_fts_insert` AFTER INSERT ON `entries` BEGIN
	INSERT INTO entries_fts(rowid, body) VALUES (new.rowid, new.body);
END;
--> statement-breakpoint
CREATE TRIGGER `entries_fts_delete` AFTER DELETE ON `entries` BEGIN
	INSERT INTO entries_fts(entries_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
END;
--> statement-breakpoint
CREATE TRIGGER `entries_fts_update` AFTER UPDATE OF `body` ON `entries` WHEN old.body IS NOT new.body BEGIN
	INSERT INTO entries_fts(entries_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
	INSERT INTO entries_fts(rowid, body) VALUES (new.rowid, new.body);
END;
--> statement-breakpoint
INSERT INTO entries_fts(entries_fts) VALUES ('rebuild');
