ALTER TABLE clientes
  ADD COLUMN nome_fantasia VARCHAR(180) NULL AFTER nome,
  ADD COLUMN whatsapp VARCHAR(30) NULL AFTER telefone_normalizado,
  ADD COLUMN whatsapp_normalizado VARCHAR(30) NULL AFTER whatsapp,
  ADD INDEX idx_clientes_nome_fantasia (nome_fantasia),
  ADD INDEX idx_clientes_whatsapp_normalizado (whatsapp_normalizado);
