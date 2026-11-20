# opencut-wasm (build propio)

Compilado desde `rust/` de este repositorio. Incluye los shaders `color-adjust` y `rgb-split`
y la corrección del campo `effectPassGroups` de `FrameItemDescriptor::SceneEffect`.

El paquete publicado en npm (`opencut-wasm@0.2.10`) NO los trae. `scripts/apply-wasm.mjs`
copia estos archivos sobre el paquete instalado y se ejecuta solo tras `bun install` (postinstall).

Para regenerarlo tras cambiar el Rust: `bun run wasm:docker` (necesita Docker; no hace falta Visual Studio).
