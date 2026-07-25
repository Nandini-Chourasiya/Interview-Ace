-- Automatic refund workflow (provider-processed, with manual fallback).
--
-- Design note: payment.status stays the COARSE money state (SUCCESS →
-- REFUND_PENDING → REFUNDED) so every existing query, filter, settlement and
-- earnings aggregate keeps working untouched. The FINE-GRAINED refund workflow
-- lives in the new payment.refund_state column:
--
--   NONE → APPROVED → PROCESSING → COMPLETED
--                  ↘  FAILED → AWAITING_CANDIDATE_DETAILS
--                              → MANUAL_PENDING → COMPLETED
--
-- Mapping back to payment.status: APPROVED/PROCESSING/FAILED/
-- AWAITING_CANDIDATE_DETAILS/MANUAL_PENDING are all REFUND_PENDING; COMPLETED
-- is REFUNDED. Rows written before this migration (and by settlement/session
-- cancellation paths, which are deliberately left unchanged) are backfilled
-- below and fall back at read time via Payment.effectiveRefundState().

ALTER TABLE payment ADD COLUMN refund_state VARCHAR(30);
-- Provider refund id (rfnd_...). UNIQUE is the last line of defence against a
-- duplicate refund: two concurrent process attempts cannot both land a row.
ALTER TABLE payment ADD COLUMN razorpay_refund_id VARCHAR(80);
-- Structured reason for auditability; free-text notes are the admin's own words.
ALTER TABLE payment ADD COLUMN refund_reason_code VARCHAR(40);
ALTER TABLE payment ADD COLUMN refund_notes VARCHAR(1000);
-- Provider/manual failure description, shown to the admin and used to explain
-- to the candidate why details are now needed.
ALTER TABLE payment ADD COLUMN refund_failure_reason VARCHAR(500);
ALTER TABLE payment ADD COLUMN refund_initiated_at TIMESTAMP;
ALTER TABLE payment ADD COLUMN refund_completed_at TIMESTAMP;

-- Both PostgreSQL and H2 treat NULLs as distinct in a unique index, so unrefunded
-- rows are unaffected while a given provider refund id can exist only once.
CREATE UNIQUE INDEX uq_payment_razorpay_refund_id ON payment(razorpay_refund_id);
CREATE INDEX idx_payment_refund_state ON payment(refund_state);

-- Backfill existing refunds so the admin console and candidate tracker show a
-- correct state for history that predates this workflow.
UPDATE payment SET refund_state = 'COMPLETED' WHERE status = 'REFUNDED';
UPDATE payment SET refund_state = 'APPROVED'  WHERE status = 'REFUND_PENDING';
UPDATE payment SET refund_state = 'NONE'      WHERE refund_state IS NULL;

-- Structured reason on the business refund record too, so refunds can be
-- reported on by cause without parsing free text.
ALTER TABLE refund_history ADD COLUMN reason_code VARCHAR(40);
