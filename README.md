<div align="center">

<img src="public/iconos/512.png" width="96" alt="Logo de Marea">

# Marea

**Una app para entregar videos, fotos y documentos a clientes que no se entienden con Google Drive.**

![JavaScript](https://img.shields.io/badge/JavaScript-0A1533?style=flat-square&logo=javascript&logoColor=FF8A75)
![Preact](https://img.shields.io/badge/Preact-0A1533?style=flat-square&logo=preact&logoColor=A79BE8)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-0A1533?style=flat-square&logo=cloudflare&logoColor=FF8A75)
![SQLite](https://img.shields.io/badge/D1_·_SQLite-0A1533?style=flat-square&logo=sqlite&logoColor=A79BE8)
![PWA](https://img.shields.io/badge/PWA-0A1533?style=flat-square&logo=pwa&logoColor=FF8A75)

</div>

![La app del cliente: código de acceso, inicio, video y envío de archivos](docs/capturas/cliente.png)

## La idea

Trabajo en marketing con negocios locales. Entregar el material por WhatsApp le baja la calidad, los cambios se pierden en el chat y a muchos clientes Google Drive les resulta complicado. Marea les da un solo lugar, con botones grandes y sin contraseñas: entran una vez con un código y ya.

*Marea is a mobile-first PWA that lets a small marketing team deliver original-quality media to non-technical clients, collect second-by-second feedback and release files once they are paid.*

## Qué hace

**El cliente**
- Entra con un código de 6 números que sirve una sola vez.
- Ve lo nuevo de primero y descarga el archivo original, sin comprimir.
- Aprueba, o detiene el video y deja notas en un segundo exacto.
- Envía sus fotos y videos al equipo.

**El negocio con varias personas**
- El dueño y quien maneja las redes tienen cada uno su código y sus dispositivos, y ven el mismo contenido.
- Siempre se sabe quién aprobó, quién falta y quién pidió cada cambio.
- El equipo elige de quién es la aprobación final.

**El equipo**
- Organiza clientes, versiones, carpetas y papelera.
- Marca qué falta por pagar. Mientras tanto el cliente solo ve una muestra con marca de agua; al confirmar el pago, el original se libera solo.
- Recibe cada cambio junto al video y salta al segundo exacto.
- Ve el historial de cada negocio por mes o semana: cuántos videos, fotos y flyers se entregaron, qué se cambió y quién aprobó.
- Descarga ese historial como informe en PDF, listo para enviar al cliente.

| Muestra, pago y notas por segundo |
|---|
| ![Muestra con marca de agua, aviso de pago y notas en el video](docs/capturas/pago-y-cambios.png) |

| Dueño y encargado, cada uno con su aprobación |
|---|
| ![Aprobaciones de dos personas del mismo negocio](docs/capturas/personas.png) |

| Panel del equipo |
|---|
| ![Panel del equipo con clientes, pagos y personas](docs/capturas/equipo.png) |

| Historial del mes e informe en PDF |
|---|
| ![Calendario con lo entregado e informe en PDF](docs/capturas/historial.png) |

> Todos los nombres, negocios y archivos de las capturas son inventados.

## Con qué está hecha

| Parte | Tecnología |
|---|---|
| Lenguaje | JavaScript (módulos ES), SQL, CSS |
| Pantallas | Preact + htm, sin paso de compilación |
| Servidor | Cloudflare Workers, sin framework |
| Datos | Cloudflare D1 (SQLite) |
| Archivos | R2 simulado en local; Google Drive en la etapa 2 |
| Pruebas | `node:test` por HTTP y recorrido de pantallas con Playwright |
| Diseño | Mockup de 23 pantallas en HTML, en [docs/mockup](docs/mockup) |

## Probarla

Necesitas Node 22 o superior y, para los datos de prueba, Microsoft Edge.

```bash
npm install
npm run dev        # abre http://localhost:8787
npm run semilla    # en otra ventana: crea clientes y videos inventados
npm test           # pruebas de seguridad
```

`npm run semilla` genera un usuario con contraseña al azar y lo guarda solo en tu computador, en `seed/acceso-de-prueba.json`. Para ver al equipo y a un cliente a la vez, abre uno en `localhost:8787` y el otro en `127.0.0.1:8787`.

## Estructura

```
src/          servidor: rutas, sesiones, archivos, cliente y equipo
public/       pantallas, estilos, iconos y service worker
migrations/   base de datos
pruebas/      seguridad y recorrido de pantallas
scripts/      arranque local y datos de prueba
docs/         arquitectura, seguridad, capturas y mockup
```

- [Arquitectura y modelo de datos](docs/arquitectura.md)
- [Cómo se protege el contenido](docs/seguridad.md)

## Estado

- [x] Diseño y mockup
- [x] **Etapa 1:** versión local completa
- [x] Varias personas por negocio
- [ ] **Etapa 2:** Google Drive
- [ ] **Etapa 3:** publicación y avisos con la app cerrada
- [ ] **Etapa 4:** pruebas en iPhone y Android
- [ ] **Etapa 5:** piloto con clientes

## Autor

Idea, producto y dirección: **[Alvaro Fabrega](https://github.com/jalvaror)**, ingeniero de software en Colombia. Programada con ayuda de Claude Code.

© 2026 Alvaro Fabrega. Código publicado como muestra de portafolio; todos los derechos reservados. Las fuentes y librerías incluidas conservan sus propias licencias.
