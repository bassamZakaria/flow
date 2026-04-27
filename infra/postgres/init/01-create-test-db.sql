-- Create the test database alongside the dev database. Both share the
-- `flow` Postgres role so tests don't need separate credentials.
SELECT 'CREATE DATABASE flow_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flow_test')\gexec
