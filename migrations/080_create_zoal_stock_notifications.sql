-- Back-in-stock notification subscriptions
CREATE TABLE IF NOT EXISTS zoal_stock_notifications (
  user_id TEXT NOT NULL REFERENCES zoal_users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_zoal_stock_notifications_product ON zoal_stock_notifications(product_id);

ALTER TABLE zoal_stock_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own stock notifications" ON zoal_stock_notifications;
CREATE POLICY "Users can manage own stock notifications" ON zoal_stock_notifications
  FOR ALL USING (user_id = auth.uid()::text) WITH CHECK (user_id = auth.uid()::text);