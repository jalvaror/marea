-- Un negocio puede tener varias personas (dueño, encargado de redes...), cada una con su código, su sesión y sus avisos.
CREATE TABLE personas (
  id TEXT PRIMARY KEY, cliente TEXT NOT NULL REFERENCES clientes(id), nombre TEXT NOT NULL, cargo TEXT NOT NULL DEFAULT '', foto TEXT,
  decide INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1,
  av_nuevo INTEGER NOT NULL DEFAULT 1, av_pedido INTEGER NOT NULL DEFAULT 1, visto INTEGER NOT NULL DEFAULT 0, entro INTEGER, creado INTEGER NOT NULL
);
CREATE INDEX personas_cliente ON personas(cliente);
INSERT INTO personas SELECT 'p' || id, id, nombre, '', NULL, 1, 1, av_nuevo, av_pedido, visto, entro, creado FROM clientes;

-- Qué hizo cada persona con cada versión.
CREATE TABLE actividad (
  pieza TEXT NOT NULL REFERENCES piezas(id), version INTEGER NOT NULL, persona TEXT NOT NULL REFERENCES personas(id),
  vista INTEGER, descargada INTEGER, aprobada INTEGER, PRIMARY KEY (pieza, version, persona)
);
INSERT INTO actividad SELECT id, version, 'p' || cliente, vista, descargada, CASE WHEN estado = 'aprobada' THEN actualizado END
  FROM piezas WHERE vista IS NOT NULL OR descargada IS NOT NULL OR estado = 'aprobada';

ALTER TABLE notas ADD COLUMN persona TEXT;
UPDATE notas SET persona = (SELECT 'p' || cliente FROM piezas WHERE id = notas.pieza);
ALTER TABLE recibidos ADD COLUMN persona TEXT;
UPDATE recibidos SET persona = 'p' || cliente;
UPDATE sesiones SET dueno = 'p' || dueno WHERE tipo = 'cliente';
UPDATE avisos SET para = 'p' || para WHERE para != 'equipo';

CREATE TABLE codigos_nuevos (codigo TEXT PRIMARY KEY, persona TEXT NOT NULL UNIQUE REFERENCES personas(id), vence INTEGER NOT NULL);
INSERT INTO codigos_nuevos SELECT codigo, 'p' || cliente, vence FROM codigos;
DROP TABLE codigos;
ALTER TABLE codigos_nuevos RENAME TO codigos;

ALTER TABLE clientes DROP COLUMN nombre;
ALTER TABLE clientes DROP COLUMN av_nuevo;
ALTER TABLE clientes DROP COLUMN av_pedido;
ALTER TABLE clientes DROP COLUMN visto;
ALTER TABLE clientes DROP COLUMN entro;
ALTER TABLE piezas DROP COLUMN vista;
ALTER TABLE piezas DROP COLUMN descargada;
