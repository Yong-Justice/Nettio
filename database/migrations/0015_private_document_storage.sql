-- Prevent a private object key from being registered as multiple review documents.
CREATE UNIQUE INDEX IF NOT EXISTS partner_documents_storage_key_uidx
  ON public.partner_documents(storage_key);
CREATE UNIQUE INDEX IF NOT EXISTS field_agent_documents_storage_key_uidx
  ON public.field_agent_documents(storage_key);
