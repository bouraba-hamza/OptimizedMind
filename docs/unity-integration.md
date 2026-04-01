# Unity WebGL Integration Guide

## 1. Build a Unity WebGL scene

1. Open Unity Hub and create a 3D project.
2. Create a simple factory scene with placeholder machines.
3. Add scriptable IDs for each machine (`M1`, `M2`, etc.) so they match twin IDs.
4. Build target: `WebGL`.
5. Build output to a host folder (for example, static hosting in Azure Storage).

## 2. Data contract

Use messages that match backend twin packets:

```json
{
  "type": "tick",
  "timestamp": "2026-03-23T10:00:00Z",
  "twins": [
    {
      "$dtId": "M1",
      "temperature": 55,
      "status": "running",
      "position": { "x": 0, "y": 0, "z": 0 }
    }
  ]
}
```

## 3. Unity communication options

1. WebSocket client in Unity:
   - Connect Unity WebGL to `ws://localhost:4000/ws`.
   - Parse `tick` packets and update object transforms/materials.
2. JavaScript bridge:
   - Angular receives packets.
   - Angular sends state to Unity via `SendMessage` in the WebGL template.

## 4. Angular embed

In the immersive view, replace iframe source in `src/app/pages/immersive/immersive-page.component.html`:

- `src="https://<your-unity-webgl-host>/index.html"`

## 5. Object sync logic in Unity

1. For each twin ID, map to GameObject in scene.
2. Update transform position from twin position.
3. Update material color from temperature threshold.
4. Animate status transitions (`running`, `idle`, `maintenance`).

## 6. Production notes

1. Serve Unity files with gzip/brotli enabled.
2. Use HTTPS for browser + WebSocket (`wss://`).
3. Add auth token between Angular and backend.
4. For Azure, route simulation updates through Azure Functions/Event Hub if scaling.
