-- Un flyer es una imagen o un PDF, pero se cuenta aparte en los paquetes del mes.
ALTER TABLE piezas ADD COLUMN flyer INTEGER NOT NULL DEFAULT 0;
-- Qué se cambió en esta versión. La descripción original queda en piezas.nota.
ALTER TABLE versiones ADD COLUMN nota TEXT NOT NULL DEFAULT '';
CREATE INDEX versiones_publicada ON versiones(publicada);
