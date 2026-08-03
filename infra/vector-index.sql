-- Optional: run after first successful embed for faster cosine search
-- psql $DATABASE_URL -f infra/vector-index.sql

CREATE INDEX IF NOT EXISTS chunks_embedding_ivfflat
  ON chunks
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);
