CREATE TABLE IF NOT EXISTS opcoes_pedido (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('forma_pagamento','vendedor','senheiro') NOT NULL,
  nome VARCHAR(120) NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_opcao_pedido (tipo, nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO opcoes_pedido (tipo, nome)
SELECT 'forma_pagamento', iniciais.nome
FROM (
  SELECT 'Pix' AS nome UNION ALL SELECT 'Cartão de crédito'
  UNION ALL SELECT 'Cartão de débito' UNION ALL SELECT 'Dinheiro'
  UNION ALL SELECT 'Transferência'
) AS iniciais
WHERE NOT EXISTS (SELECT 1 FROM opcoes_pedido WHERE tipo = 'forma_pagamento');

CREATE TABLE IF NOT EXISTS sequencia_sku_pedido (
  id TINYINT UNSIGNED PRIMARY KEY,
  proximo INT UNSIGNED NOT NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO sequencia_sku_pedido (id, proximo) VALUES (1, 1);

SET @alteracao_sku = IF(
  EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pedidos_senha' AND COLUMN_NAME = 'sku'
  ),
  'DO 0',
  'ALTER TABLE pedidos_senha ADD COLUMN sku INT UNSIGNED NULL,
     ADD COLUMN campos_operacionais JSON NULL,
     ADD UNIQUE KEY uq_pedidos_senha_sku (sku)'
);
PREPARE stmt_sku FROM @alteracao_sku;
EXECUTE stmt_sku;
DEALLOCATE PREPARE stmt_sku;
