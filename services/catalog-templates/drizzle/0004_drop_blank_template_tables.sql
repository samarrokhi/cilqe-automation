-- Retire legacy BlankTemplate persistence tables (ADR 0006 / Spec 005)
DROP TABLE IF EXISTS catalog.blank_template_revisions;
DROP TABLE IF EXISTS catalog.blank_template_variants;
DROP TABLE IF EXISTS catalog.blank_templates;
DROP TABLE IF EXISTS catalog.template_ingestion_runs;
