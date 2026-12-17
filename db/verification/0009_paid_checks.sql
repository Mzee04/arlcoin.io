-- Paid record checks (packages/mcp/src/paidChecks.ts): each fee transaction pays for one check.
CREATE TABLE IF NOT EXISTS paid_checks (
  payment_tx TEXT PRIMARY KEY CHECK (payment_tx GLOB '0x[0-9a-f]*' AND length(payment_tx) = 66),
  kind TEXT NOT NULL CHECK (kind IN ('order-proof', 'handover')),
  records INTEGER NOT NULL CHECK (records > 0),
  paid_at INTEGER NOT NULL
);
