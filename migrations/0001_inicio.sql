CREATE TABLE usuarios (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE, rol TEXT NOT NULL CHECK (rol IN ('admin','equipo')),
  clave TEXT, invitacion TEXT, invitacion_vence INTEGER, visto INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL
);
CREATE TABLE clientes (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, negocio TEXT NOT NULL, foto TEXT, activo INTEGER NOT NULL DEFAULT 1,
  av_nuevo INTEGER NOT NULL DEFAULT 1, av_pedido INTEGER NOT NULL DEFAULT 1, visto INTEGER NOT NULL DEFAULT 0,
  entro INTEGER, creado INTEGER NOT NULL
);
CREATE TABLE codigos (codigo TEXT PRIMARY KEY, cliente TEXT NOT NULL UNIQUE REFERENCES clientes(id), vence INTEGER NOT NULL);
CREATE TABLE sesiones (
  token TEXT PRIMARY KEY, tipo TEXT NOT NULL CHECK (tipo IN ('equipo','cliente')), dueno TEXT NOT NULL, vence INTEGER NOT NULL, creado INTEGER NOT NULL
);
CREATE INDEX sesiones_dueno ON sesiones(dueno);
CREATE TABLE intentos (llave TEXT PRIMARY KEY, n INTEGER NOT NULL, hasta INTEGER NOT NULL);
CREATE TABLE carpetas (
  id TEXT PRIMARY KEY, cliente TEXT NOT NULL REFERENCES clientes(id), madre TEXT REFERENCES carpetas(id), nombre TEXT NOT NULL,
  especial TEXT, creado INTEGER NOT NULL
);
CREATE INDEX carpetas_cliente ON carpetas(cliente);
CREATE TABLE piezas (
  id TEXT PRIMARY KEY, cliente TEXT NOT NULL REFERENCES clientes(id), carpeta TEXT NOT NULL REFERENCES carpetas(id),
  nombre TEXT NOT NULL, nota TEXT NOT NULL DEFAULT '', clase TEXT, version INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','aprobada','cambio')),
  vista INTEGER, descargada INTEGER, papelera INTEGER, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL
);
CREATE INDEX piezas_cliente ON piezas(cliente);
CREATE TABLE versiones (
  pieza TEXT NOT NULL REFERENCES piezas(id), version INTEGER NOT NULL, publicada INTEGER,
  archivo TEXT, tipo TEXT, peso INTEGER,
  original TEXT, original_huella TEXT, muestra TEXT, muestra_huella TEXT, muestra_tipo TEXT, mini TEXT, mini_muestra TEXT,
  PRIMARY KEY (pieza, version)
);
CREATE TABLE notas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pieza TEXT NOT NULL REFERENCES piezas(id), version INTEGER NOT NULL, segundo INTEGER, texto TEXT NOT NULL, creado INTEGER NOT NULL
);
CREATE INDEX notas_pieza ON notas(pieza);
-- pieza NULL = debe pagar por todo el contenido
CREATE TABLE deudas (
  id TEXT PRIMARY KEY, cliente TEXT NOT NULL REFERENCES clientes(id), pieza TEXT REFERENCES piezas(id), monto INTEGER NOT NULL CHECK (monto > 0),
  pagada INTEGER, creado INTEGER NOT NULL, por TEXT NOT NULL, pagada_por TEXT
);
CREATE UNIQUE INDEX deudas_abiertas ON deudas(cliente, ifnull(pieza,'')) WHERE pagada IS NULL;
CREATE TABLE pedidos (id TEXT PRIMARY KEY, cliente TEXT NOT NULL REFERENCES clientes(id), texto TEXT NOT NULL, hecho INTEGER, creado INTEGER NOT NULL);
CREATE TABLE recibidos (
  id TEXT PRIMARY KEY, cliente TEXT NOT NULL REFERENCES clientes(id), pedido TEXT REFERENCES pedidos(id), nombre TEXT NOT NULL, tipo TEXT NOT NULL,
  peso INTEGER NOT NULL, llave TEXT NOT NULL, mensaje TEXT NOT NULL DEFAULT '', papelera INTEGER, creado INTEGER NOT NULL
);
CREATE INDEX recibidos_cliente ON recibidos(cliente);
-- para = 'equipo' o el id del cliente
CREATE TABLE avisos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, para TEXT NOT NULL, tipo TEXT NOT NULL, titulo TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '',
  cliente TEXT, pieza TEXT, creado INTEGER NOT NULL
);
CREATE INDEX avisos_para ON avisos(para, id);
CREATE TABLE registro (id INTEGER PRIMARY KEY AUTOINCREMENT, quien TEXT NOT NULL, accion TEXT NOT NULL, detalle TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL);
CREATE TABLE ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
