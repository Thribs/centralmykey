START TRANSACTION;

SELECT proximo INTO @sku_inicial
FROM sequencia_sku_pedido WHERE id = 1 FOR UPDATE;

UPDATE pedidos_senha p
JOIN (
  SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS posicao
  FROM pedidos_senha WHERE sku IS NULL
) pendentes ON pendentes.id = p.id
SET p.sku = @sku_inicial + pendentes.posicao - 1, p.atualizado_em = p.atualizado_em
WHERE p.sku IS NULL;

SET @quantidade_numerada = ROW_COUNT();

UPDATE sequencia_sku_pedido
SET proximo = @sku_inicial + @quantidade_numerada
WHERE id = 1;

COMMIT;
