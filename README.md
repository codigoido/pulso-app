# Pulso — Monitor cardíaco con la cámara del celular

App web simple (sin dependencias ni build) que estima el pulso cardíaco mediante **fotopletismografía (PPG)** usando la cámara trasera y el flash del teléfono.

## ¿Por qué Netlify y no Google Apps Script para la app?

Google Apps Script corre dentro de un `iframe` restringido (`script.googleusercontent.com`) que suele bloquear o romper el acceso a la **cámara** y al **flash (`torch`)** en navegadores móviles.

En **Netlify**, la app se publica directo sobre HTTPS, así que `getUserMedia` y el flash funcionan sin problemas. Y podés seguir usando **Google Apps Script** como "base de datos" para guardar tus lecturas en una planilla de Google Sheets.

## Cómo subirla a Netlify en 30 segundos

1. Entrá a [app.netlify.com/drop](https://app.netlify.com/drop).
2. Arrastrá la carpeta `pulso-app` completa (incluye `index.html`, `manifest.json` e `icon.svg`).
3. Netlify te da un link `https://...netlify.app` al instante.
4. Abrilo desde el celular y tocá **Medir pulso**.

*(Tip: en Android podés tocar el menú del navegador → "Agregar a la pantalla principal" para usarla como app.)*

## Cómo conectarla opcionalmente con Google Sheets

1. Creá una planilla nueva en Google Sheets.
2. Andá a **Extensiones → Apps Script**.
3. Pegá este código y guardá:

```javascript
function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Fecha', 'LPM', 'Calidad', 'Momento', 'Modo']);
  }
  const data = JSON.parse(e.postData.contents);
  sheet.appendRow([
    data.timestamp,
    data.bpm,
    data.quality,
    data.tag,
    data.mode
  ]);
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

4. Tocá **Implementar → Nueva implementación → Aplicación web**.
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
5. Copiá la URL terminada en `/exec`, abrí la app **Pulso**, tocá el ícono de planilla arriba a la derecha, pegala y probá el envío.

## Notas importantes

- **Android (Chrome / Edge / Samsung Internet)**: prende el flash automáticamente.
- **iPhone (Safari)**: iOS no permite que una página web encienda el flash desde el navegador; podés medir acercando la mano a una lámpara o ventana con buena luz.
- **No es un dispositivo médico**: es una estimación experimental y orientativa. No sirve para diagnóstico.

## Pruebas

Las pruebas corren el código real de `index.html` con señales de cámara simuladas (requiere Node 20 o más, sin instalar nada):

```
node --test tests/pulso.test.js tests/camera.test.js   # pruebas
node tests/report.js              # tabla de resultados por escenario
node tests/calibrate.js datos.txt # repite una medición copiada desde la app
```
