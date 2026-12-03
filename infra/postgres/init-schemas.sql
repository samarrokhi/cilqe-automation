-- Isolated PostgreSQL schemas per DDD Bounded Context (no cross-schema FKs/joins)
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS catalog;
CREATE SCHEMA IF NOT EXISTS creative;
CREATE SCHEMA IF NOT EXISTS hitl;
CREATE SCHEMA IF NOT EXISTS merchandising;
CREATE SCHEMA IF NOT EXISTS commerce;
CREATE SCHEMA IF NOT EXISTS publisher;
