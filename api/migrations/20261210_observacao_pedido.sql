SET @alteracao_observacao = IF(
  EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pedidos_senha' AND COLUMN_NAME = 'observacao'
  ),
  'DO 0',
  'ALTER TABLE pedidos_senha ADD COLUMN observacao TEXT NULL'
);
PREPARE stmt_observacao FROM @alteracao_observacao;
EXECUTE stmt_observacao;
DEALLOCATE PREPARE stmt_observacao;
