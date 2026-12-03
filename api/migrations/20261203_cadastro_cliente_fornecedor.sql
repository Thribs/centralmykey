ALTER TABLE clientes ADD COLUMN endereco VARCHAR(255) NULL;

ALTER TABLE fornecedores
  ADD COLUMN cpf CHAR(11) NULL,
  ADD COLUMN cnpj CHAR(14) NULL,
  ADD COLUMN endereco VARCHAR(255) NULL,
  ADD COLUMN cliente_id BIGINT NULL,
  ADD UNIQUE KEY uq_fornecedor_cpf (cpf),
  ADD UNIQUE KEY uq_fornecedor_cnpj (cnpj),
  ADD UNIQUE KEY uq_fornecedor_cliente (cliente_id);
