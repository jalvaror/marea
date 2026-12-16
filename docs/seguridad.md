# Cómo se protege el contenido

La regla central está en el servidor, no en la pantalla: si hay una deuda abierta, el original **no sale**, sin importar cómo se pida.

| Riesgo | Protección |
|---|---|
| Descargar sin pagar | El servidor responde 402 y solo entrega la muestra, también en miniaturas y descargas parciales |
| Ver lo de otro negocio | Cada consulta se filtra por el negocio de la sesión; lo ajeno responde igual que lo inexistente |
| Adivinar códigos | Un solo uso, vencen en dos días y se bloquean tras varios intentos |
| Robo de contraseñas | PBKDF2 con sal; nunca se guarda la contraseña |
| Robo de sesión | Cookie `HttpOnly` y `SameSite`; en la base solo queda su huella |
| Acciones desde otra página | Se exige que el origen sea la propia app |
| Archivos maliciosos | Solo se muestran tipos conocidos; lo demás se descarga, aislado |
| Enviar el original por error | Se rechaza una muestra idéntica al original |

**Límite honesto:** ninguna página web puede impedir que alguien grabe su pantalla. Por eso la muestra lleva marca de agua y baja calidad.

Cada fila de acceso, pago y aislamiento tiene una prueba en [`pruebas/seguridad.test.mjs`](../pruebas/seguridad.test.mjs).

## Qué no está en este repositorio

Contraseñas, llaves, datos de clientes, archivos subidos y configuración de producción. Viven fuera de Git y `.gitignore` los excluye.
