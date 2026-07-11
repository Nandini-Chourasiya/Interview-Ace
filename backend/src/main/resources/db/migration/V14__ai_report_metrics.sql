-- Extended report analytics: measured speech/text metrics (fluency,
-- professionalism, grammar, speaking speed, words-per-minute, filler count…)
-- stored as JSON so the analytics set can evolve without further DDL.
ALTER TABLE ai_report ADD COLUMN metrics_json TEXT;
