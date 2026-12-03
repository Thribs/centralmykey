SET @alteracao_vendedor = IF(
  EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'opcoes_pedido' AND COLUMN_NAME = 'usuario_id'
  ),
  'DO 0',
  'ALTER TABLE opcoes_pedido ADD COLUMN usuario_id INT UNSIGNED NULL,
    ADD UNIQUE KEY uq_opcoes_pedido_usuario (usuario_id)'
);
PREPARE stmt_vendedor FROM @alteracao_vendedor;
EXECUTE stmt_vendedor;
DEALLOCATE PREPARE stmt_vendedor;
