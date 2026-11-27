# API local de edición

`/api/editing` controla un proyecto abierto en el editor web. Los comandos usan la misma línea de tiempo, historial y autoguardado que la interfaz. Mantené abierta la pestaña del proyecto mientras usás la API.

## Web publicada con usuarios

Cuando hay usuarios configurados (`OPENCUT_AUTH_USERS`) no se usa `OPENCUT_EDITING_API_TOKEN`: cada usuario genera su propio token con **Conectar mi IA** en la pantalla de proyectos, copia las instrucciones para su IA y abre el proyecto; la pestaña se conecta sola. Cada token ve solo las sesiones de su dueño. Los tokens (solo su hash) se guardan en `OPENCUT_DATA_DIR`.

Lo que sigue describe el modo local, sin usuarios.

## Conectar un proyecto

1. Generá un token aleatorio, por ejemplo con `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Configuralo en el entorno del servidor como `OPENCUT_EDITING_API_TOKEN`. La API se habilita con un token de 32 a 128 caracteres ASCII entre letras, números, guiones y guiones bajos.
2. Con Docker Compose, poné esa variable en el entorno de la terminal o en un `.env` local junto a `docker-compose.yml` y ejecutá `docker compose up -d --build web`. El Compose del repo publica el puerto **3100** en el host. Si tu despliegue publica **3000**, usá ese puerto.
3. Abrí tu proyecto en el navegador y agregá `?editing-api=1` a la URL, por ejemplo `http://localhost:3100/editor/ID_DEL_PROYECTO?editing-api=1`. Pegá el token en el campo **Editing API token** y presioná **Connect**. Abrí una sola pestaña para el proyecto durante la edición.

## Enviar comandos desde PowerShell

El ejemplo usa el token definido en el entorno de PowerShell. Si configuraste el token solo en el `.env` de Compose, cargalo también en la terminal antes de ejecutar el ejemplo.

```powershell
$editingUrl = 'http://localhost:3100/api/editing'
$editingHeaders = @{ Authorization = "Bearer $env:OPENCUT_EDITING_API_TOKEN" }

# Consulta qué pestañas están conectadas. Elegí el sessionId del proyecto.
(Invoke-RestMethod -Uri $editingUrl -Headers $editingHeaders).sessions
$editingSessionId = 'REEMPLAZAR_CON_SESSION_ID'

function Invoke-OpenCutEdit($command) {
    $commandId = [guid]::NewGuid().ToString()
    $request = @{
        Uri = $editingUrl
        Method = 'Post'
        ContentType = 'application/json'
        Headers = $editingHeaders
        Body = @{
            action = 'submit'
            sessionId = $editingSessionId
            commandId = $commandId
            command = $command
        } | ConvertTo-Json -Depth 8
    }
    $response = Invoke-RestMethod @request
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    while ($response.status -in 'queued', 'running') {
        if ([DateTime]::UtcNow -ge $deadline) {
            throw "Resultado pendiente. Consultá el comando $commandId."
        }
        Start-Sleep -Milliseconds 500
        $statusUrl = $editingUrl + "?commandId=$commandId"
        $response = Invoke-RestMethod -Uri $statusUrl -Headers $editingHeaders
    }
    if ($response.status -ne 'succeeded') { throw $response.error }
    $response.result
}

$timeline = Invoke-OpenCutEdit @{ type = 'inspect' }
Invoke-OpenCutEdit @{
    type = 'add_text'
    sceneId = $timeline.sceneId
    text = 'Mi primer título'
    startSeconds = 0
    durationSeconds = 3
}
```

## Comandos

Los tiempos se expresan en segundos. `inspect` devuelve los identificadores de la escena activa, sus pistas y elementos, y los archivos ya importados al proyecto.

| Tipo | Campos del comando |
| --- | --- |
| `inspect` | Solo `type`. |
| `add_text` | `sceneId`, `text`, `startSeconds` y `durationSeconds` opcional (5 segundos por defecto). |
| `add_media` | `sceneId`, `assetId` y `startSeconds`. El archivo debe estar importado. |
| `set_text` | `sceneId`, `trackId`, `elementId` y `text`. |
| `move` | `sceneId`, `trackId`, `elementId`, `startSeconds` y `targetTrackId` opcional. Devuelve la posición efectiva. |
| `split` | `sceneId`, `trackId`, `elementId`, `atSeconds` (tiempo en la línea de tiempo) y `keep` opcional. Usá `left` o `right` para recortar y `both` (por defecto) para conservar ambas partes. |
| `delete` | `sceneId`, `trackId`, `elementId`. |

Además hay `catalog`, `trim`, `close_gaps`, `set_params`, `add_effect`, `add_transition`, `remove_transition` y `batch` (todo o nada); `add_text` admite `template` y `params`. El detalle de campos está en `apps/web/src/ai/instructions.ts`.

Para el contenido: `transcribe` (texto con tiempos y silencios) y `frames` (capturas JPEG); y para editar según eso, `cut_ranges` y `add_captions`. El procesamiento ocurre en el navegador; `transcribe` puede tardar minutos y la primera vez descarga el modelo.

Stickers y movimiento: `add_sticker`, `add_animation`, `remove_animation`, `set_keyframes` y `set_speed`.

Cada petición requiere `Authorization: Bearer <token>`. `GET /api/editing` lista las sesiones. `POST /api/editing` con `action: "submit"` encola un comando. Consultá `GET /api/editing?commandId=<UUID>` hasta ver un estado final. Se admite un comando en curso por sesión.

`succeeded` confirma que la pestaña aplicó el comando en memoria. A continuación, el editor guarda mediante su autoguardado habitual. Los estados `failed`, `expired` y `unknown` traen un mensaje en `error`. Si recibís `unknown`, volvé a inspeccionar la línea de tiempo antes de repetir la edición. Podés reenviar la misma solicitud con el mismo `commandId` durante la ventana de retención de dos minutos para consultar el resultado sin ejecutarla de nuevo. Las sesiones y los resultados viven en memoria de una sola instancia del servidor. La creación de proyectos, la carga de archivos y la exportación se hacen desde la interfaz web.
