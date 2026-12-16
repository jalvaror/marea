# Arquitectura

```mermaid
flowchart LR
  C[Cliente<br>celular] -->|código de un uso| W
  E[Equipo<br>celular o computador] -->|correo y contraseña| W
  W[Cloudflare Worker<br>src/index.js] --> D[(D1 / SQLite)]
  W --> B[(Bodega de archivos<br>R2 local, luego Google Drive)]
```

Un solo Worker entrega las pantallas y la API. `src/index.js` tiene la tabla de rutas: cada una declara si la puede usar cualquiera, un cliente o el equipo, y ese permiso se revisa antes de ejecutar nada.

| Archivo | Responsabilidad |
|---|---|
| `src/sesion.js` | Códigos, contraseñas, invitaciones y sesiones |
| `src/archivos.js` | Subir y entregar archivos; decide entre muestra y original |
| `src/cliente.js` | Lo que puede hacer una persona del negocio |
| `src/equipo.js` | Clientes, personas, contenido, carpetas y cobros |

## Modelo de datos

```mermaid
erDiagram
  CLIENTES ||--|{ PERSONAS : "tiene"
  CLIENTES ||--o{ PIEZAS : "recibe"
  CLIENTES ||--o{ DEUDAS : "debe"
  CLIENTES ||--o{ CARPETAS : "organiza"
  PIEZAS ||--|{ VERSIONES : "tiene"
  PIEZAS ||--o{ NOTAS : "recibe"
  PERSONAS ||--o{ ACTIVIDAD : "vio, descargó, aprobó"
  PIEZAS ||--o{ ACTIVIDAD : ""
  PERSONAS ||--o{ NOTAS : "escribe"
  PERSONAS ||--o| CODIGOS : "entra con"
  PERSONAS ||--o{ SESIONES : "una por dispositivo"
```

## Un negocio, varias personas

El contenido, las deudas y las carpetas son **del negocio**. El código, las sesiones, los avisos y la actividad son **de la persona**. Por eso todos ven lo mismo y aun así se sabe quién hizo cada cosa.

| Situación | Qué pasa |
|---|---|
| La misma persona usa otro celular | Se le genera otro código; los dos dispositivos quedan conectados |
| Entra alguien más del negocio | Se agrega como persona, con su nombre, cargo y código |
| Aprueba quien **no** decide | Queda registrado, pero el contenido sigue pendiente |
| Aprueba quien decide | El contenido queda aprobado para todos |
| Nadie en el negocio decide | Vale la aprobación de cualquiera |
| Alguien pide un cambio | Pasa a "En cambios" para todos, con su nombre en la nota |
| Ya está aprobado y alguien quiere un cambio | Primero se deshace la aprobación |
| Se quita a una persona | Sale de todos sus dispositivos; los demás siguen igual |

`actividad` se guarda por versión: una versión nueva empieza sin aprobaciones y vuelve a aparecer como nueva para todos.

## Historial e informes

- Una pieza cuenta en el mes en que salió su **primera versión**. Las siguientes son ajustes, así un cambio hecho en enero no infla el paquete de enero.
- `piezas.nota` es la descripción y no cambia con las versiones; `versiones.nota` dice qué se cambió en cada una.
- Un flyer puede ser imagen o PDF. `piezas.flyer` solo decide cómo se cuenta y se nombra.
- El navegador envía dónde empieza y termina el periodo, para respetar la hora local.
- El PDF se arma en el dispositivo con pdf-lib, que se descarga solo al pedirlo. Si el negocio debe una pieza, el informe usa la miniatura de la muestra.

## Decisiones

- **Sin paso de compilación.** Preact y htm caben en un archivo; el código que se escribe es el que corre.
- **La app no genera la marca de agua.** El equipo exporta la muestra desde su editor y Marea verifica que no sea el mismo archivo que el original.
- **Borrador antes de enviar.** Primero suben los archivos y al final se publica todo junto, para que el cliente nunca vea algo a medias.
- **Actualización cada 12 segundos** con la app a la vista. Los avisos con la app cerrada llegan en la etapa 3.
