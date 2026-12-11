CREATE TABLE IF NOT EXISTS categorias_catalogo_servicos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome VARCHAR(80) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categorias_catalogo_nome (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE servicos
  ADD COLUMN sku VARCHAR(40) CHARACTER SET ascii COLLATE ascii_general_ci NULL,
  ADD COLUMN categoria_catalogo_id INT UNSIGNED NULL,
  ADD UNIQUE KEY uq_servicos_sku (sku),
  ADD CONSTRAINT fk_servicos_categoria_catalogo
    FOREIGN KEY (categoria_catalogo_id) REFERENCES categorias_catalogo_servicos (id);

UPDATE servicos SET sku = CONCAT('SRV', id) WHERE sku IS NULL;
