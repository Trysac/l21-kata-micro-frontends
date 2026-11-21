# KataJam micro-frontends

La misma app construida dos veces: como **shell y cinco remotos compuestos en tiempo de ejecución
con Module Federation 2**, y como **SPA modular de React** (el control). Mismas pantallas, mismos
24 flujos de extremo a extremo y mismas capturas de referencia, para que el precio de los
micro-frontends aparezca en cifras.

[English](README.md) · Licencia MIT · Estado: v1.0.1, repositorio privado · Validación local:
`pnpm run ci` / `pnpm e2e` / `pnpm eval` (sin GitHub Actions)

![Evaluación con el canary 2.x fijado: estrellas por criterio](docs/img/preview.png)

<img src="docs/img/jam-dark.png" alt="Página de la jam, tema oscuro" width="49%"> <img src="docs/img/platform-dark.png" alt="Página Platform: versión por remoto, cubeta canary, integridad" width="49%">

<img src="docs/img/jam-mobile-light.png" alt="Página de la jam en el móvil, tema claro" width="24%"> <img src="docs/img/judging-mobile-dark.png" alt="Evaluación en el móvil, tema oscuro" width="24%">

## Qué hace

La app de participantes y jurados de KataJam, el dominio de las katas de arquitectura R2
(`r2-katajam-spec` v1.0.0): ver jams, formar equipo, entregar un juego con declaración de uso de
IA, calificar entregas, ver el ranking y borrar la cuenta. El backend es el núcleo de la
[kata hexagonal L13](https://github.com/Trysac/l13-kata-hexagonal-ddd) ejecutándose **en un
service worker**: la demo funciona en hosting estático, sin servidor y sin costo.

Partes: `apps/shell` (React 19: layout, sesión, rutas por hash, registro, fallbacks, página
Platform), los remotos `jams`, `teams`, `submissions`, `judging` (v1.x con selectores, v2.x con
estrellas en canary al 20 %) y `leaderboard` (**Svelte 5** como custom element), los paquetes
`ds`, `bus`, `api-client`, `platform` y `frame`, y `apps/control-spa` con las mismas pantallas.

Cada remoto expone un único módulo `./mount`: `mount(el, ctx) → unmount`. Ningún remoto importa a
otro (0 violaciones, [grafo de dependencias](docs/dependency-graph.md)).

## Qué demuestra

- **Composición en tiempo de ejecución** desde un registro versionado (`remotes.json`).
- **Despliegue independiente**: `node tools/publish-remote.ts judging` publica un remoto y el
  registro sin tocar el shell.
- **Canary por cubeta de sesión**, **compatibilidad N-1** (`?mfe=judging@1.0.0`) y selector de
  versiones. Salvedad: aquí las versiones anteriores se reconstruyen desde el código actual
  con su etiqueta y su variante de UI ([ADR-0011](docs/adr/0011-versions-as-build-variants.md)).
- **Aislamiento de fallos**: un remoto roto o alterado muestra un fallback accesible con
  reintento y el resto sigue funcionando. El **SHA-384** de cada manifiesto se verifica antes de
  que el runtime lo lea.
- **Singletons compartidos** (React, ReactDOM, sistema de diseño) con una validación que lee el
  manifiesto de cada remoto. Detectó que cada remoto empaquetaba su propio `react-dom/client`
  (ADR-0002).

## Micro-frontends frente a la SPA modular

Cifras medidas por scripts (`evidence/`, `metrics/`), válidas para esta app, esta semilla y esta
laptop (Windows 11, Ryzen 5 7520U, 8 vCPU, 16 GB de los que 14 utilizables, compartida).

| Medida                                            | Micro-frontends            | SPA de control    |
| ------------------------------------------------- | -------------------------- | ----------------- |
| JS por ruta en frío (gzip)                        | 133–135 kB; ranking 153 kB | 77–79 kB          |
| JS inicial del shell / ruta de votación           | 113 kB / 133 kB            | 84 kB toda la app |
| LCP primera visita, 4× CPU + Fast 3G (meta 2,0 s) | **2,40 s** ✗               | 1,99 s ✓          |
| LCP visita repetida                               | 1,35 s ✓                   | 0,92 s ✓          |
| LCP jurado que vuelve a la votación               | **2,25 s** ✗               | 1,74 s ✓          |
| INP (meta 200 ms)                                 | 56–64 ms ✓                 | 40–88 ms ✓        |
| Build de producción                               | 9,5 s                      | 1,0 s             |
| Unidades de despliegue / archivos de config       | 6 / 15                     | 1 / 2             |
| Líneas de código                                  | 3.247                      | 2.627             |

El LCP de primera visita supera la meta en unos 0,4 s solo en micro-frontends (era 4,0 s antes de
ajustarlo). El [ADR-0012](docs/adr/0012-accept-cold-lcp-cost.md) recomienda aceptarlo como costo
medido; la decisión es de Miguel.

Cambios de UI (CS1, CS2, CS4, CS5): el código de negocio es el mismo en ambas apps; el MFE paga en
versiones, registro y pruebas de plataforma (3–7 archivos frente a 2–3) y gana en alcance de
despliegue (CS4 publica un solo remoto de unos 21 kB). Detalle en
[docs/change-scenarios.md](docs/change-scenarios.md).

## Cuándo NO usar micro-frontends

- **Un solo equipo**: la maquinaria de composición resuelve coordinación entre equipos.
- **Un producto pequeño**: aquí cada ruta carga ~56 kB más de JS y la primera visita es ~0,4 s más
  lenta en un teléfono.
- **Sin necesidad de desplegar partes por separado**: una SPA modular con rutas _lazy_ da los mismos
  límites de código por menos.
- **Mezclar frameworks "porque se puede"**: el remoto Svelte se ve idéntico y cuesta 18,4 kB.

## Ejecutar

```sh
corepack pnpm install
corepack pnpm build
corepack pnpm serve          # http://127.0.0.1:22102/ (MFE) y /control/ (control)
```

Comandos y documentación: ver el [README en inglés](README.md#run-it).
