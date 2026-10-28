-- Runs once, when the local data volume is created. The same two roles as
-- production (PLAN.md, Fase 6): the migrator owns the schema and runs the
-- migrations, the API connects as archeion_app and only reads and writes rows.
CREATE ROLE archeion_migrator LOGIN PASSWORD 'change-me-local-migrator-password';
CREATE ROLE archeion_app LOGIN PASSWORD 'change-me-local-app-password';

ALTER DATABASE archeion OWNER TO archeion_migrator;

\connect archeion

ALTER SCHEMA public OWNER TO archeion_migrator;
GRANT USAGE ON SCHEMA public TO archeion_app;

-- Every table the migrator creates is readable and writable by the API, and nothing more.
ALTER DEFAULT PRIVILEGES FOR ROLE archeion_migrator IN SCHEMA public
	GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO archeion_app;
ALTER DEFAULT PRIVILEGES FOR ROLE archeion_migrator IN SCHEMA public
	GRANT USAGE, SELECT ON SEQUENCES TO archeion_app;
