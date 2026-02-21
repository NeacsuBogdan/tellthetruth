-- CreateIndex
CREATE INDEX "locations_status_created_at_idx" ON "locations"("status", "created_at");

-- CreateIndex
CREATE INDEX "locations_owner_user_id_created_at_idx" ON "locations"("owner_user_id", "created_at");

-- CreateIndex
CREATE INDEX "reviews_status_created_at_idx" ON "reviews"("status", "created_at");

-- CreateIndex
CREATE INDEX "events_user_id_created_at_idx" ON "events"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "events_session_id_created_at_idx" ON "events"("session_id", "created_at");
