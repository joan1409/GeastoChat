# GastoChat 💬💵

Aplicación web progresiva (PWA) para controlar tus gastos personales conversando, como si fuera un chat de WhatsApp/Telegram. Funciona 100% offline, guarda todo en tu teléfono y no depende de servicios de pago ni de internet.

## Contenido del proyecto

Todos los archivos van en la misma carpeta (sin subcarpetas):

```
index.html
app.js
nlp.js
manifest.json
sw.js
icon-72.png
icon-96.png
icon-128.png
icon-144.png
icon-192.png
icon-192-maskable.png
icon-512.png
icon-512-maskable.png
README.md
```

## Cómo subir los archivos (desde tu celular, con GitHub Pages)

1. Crea una cuenta gratuita en [github.com](https://github.com).
2. Crea un repositorio nuevo (botón "+" → "New repository"), por ejemplo `gastochat`, márcalo como público.
3. Dentro del repositorio, toca "Add file" → "Upload files".
4. Selecciona **todos los archivos** de esta carpeta (los 14 archivos sueltos, incluyendo los `icon-*.png`) y súbelos.
5. Ve a **Settings → Pages**, en "Branch" elige `main` y carpeta `/ (root)`, guarda.
6. Espera 1-2 minutos. Te dará una URL como `https://tu-usuario.github.io/gastochat/`.
7. Abre esa URL en Chrome desde tu Android.

## Cómo instalar la app en tu pantalla de inicio (Android)

1. Abre la URL de tu app en **Google Chrome** (en el celular).
2. Espera unos segundos: aparecerá un botón "Instalar GastoChat" dentro del menú (☰) de la app, o un banner de Chrome.
3. Si no aparece automáticamente:
   - Toca el menú ⋮ (tres puntos) de Chrome, arriba a la derecha.
   - Selecciona **"Instalar app"** o **"Agregar a pantalla de inicio"**.
4. Confirma. El ícono de GastoChat aparecerá junto a tus demás apps, y se abrirá en pantalla completa, sin la barra del navegador.

## Cómo desinstalarla

Igual que cualquier app: mantén presionado el ícono de GastoChat en tu pantalla de inicio → "Desinstalar". Esto no borra automáticamente los datos guardados en el navegador a menos que también limpies los datos de Chrome para ese sitio, pero puedes exportar un respaldo antes desde el menú ☰ → "Crear respaldo (JSON)".

## Cómo usar la app

### Registrar gastos por voz 🎤

Mantén presionado el botón del micrófono (junto al campo de texto), di tu gasto en voz alta —por ejemplo "Gasté ocho dólares en gasolina"— y suelta. La app transcribe lo que dijiste y lo registra automáticamente, igual que si lo hubieras escrito.

- Deslizar el dedo hacia arriba mientras hablas cancela la grabación.
- La primera vez, Chrome pedirá permiso para usar el micrófono: acepta para que funcione.
- **Importante:** el reconocimiento de voz de Chrome generalmente requiere conexión a internet (el audio se procesa en los servidores de Google para transcribirlo a texto). No usa ninguna API de pago ni envía tus datos de gastos a internet — solo el audio se transcribe a texto, y todo el registro y almacenamiento del gasto sigue siendo local. Si no tienes internet, simplemente escribe el gasto como texto.

### Registrar gastos (escribe como en un chat)

- "Gasté 5 en café"
- "Gasté $12 en gasolina"
- "Compré carne por 15"
- "Almorcé y gasté 6"
- "Gasté 12 en 3 almuerzos" → se registra $12 (la cantidad de almuerzos no afecta el monto)

La app detecta automáticamente el monto (en USD) y la categoría. Si la categoría no es correcta, toca **✏️ Editar** en el recibo del gasto para corregirla.

### Hacer preguntas

- "¿Cuánto gasté hoy?"
- "¿Cuánto gasté esta semana?"
- "¿Cuánto gasté este mes?"
- "¿En qué he gastado más dinero?"
- "Muéstrame mis gastos de comida"
- "Muéstrame un reporte" → genera un gráfico circular con el desglose por categoría y un resumen textual debajo.

### Reportes personalizados

Desde el menú ☰ → "Reporte por rango de fechas", elige fecha inicial y final para ver un reporte de un periodo específico.

### Categorías personalizadas

Desde el menú ☰ puedes agregar nuevas categorías (ej. "Mascotas", "Regalos"). Una vez creadas, si las mencionas en tus mensajes (ej. "Gasté 20 en mascotas"), la app las detectará automáticamente.

### Exportar / Importar / Respaldo

Desde el menú ☰:
- **Exportar a CSV**: genera un archivo `.csv` compatible con Excel y Google Sheets.
- **Crear respaldo (JSON)**: guarda todos tus gastos y categorías en un archivo que puedes restaurar después.
- **Importar / Restaurar**: carga un archivo `.csv` o `.json` previamente exportado (útil si cambias de teléfono o reinstalas la app).

### Modo oscuro / claro

Toca el ícono 🌙/☀️ en la esquina superior derecha, o usa el interruptor en el menú ☰.

## Privacidad y datos

- Todos los datos se guardan **localmente** en tu dispositivo (localStorage del navegador). Nada se envía a internet.
- La app funciona completamente **sin conexión** una vez instalada (gracias al Service Worker).
- Si limpias los datos de navegación de Chrome para este sitio, o desinstalas y reinstalas borrando datos, perderás la información — por eso se recomienda exportar respaldos periódicamente.

## Notas técnicas

- No requiere backend, base de datos externa ni servicios de pago.
- El motor de lenguaje natural (`nlp.js`) es 100% local: no usa APIs externas de IA.
- Los gráficos circulares se generan con SVG nativo, sin librerías externas.
- Compatible con cualquier navegador moderno basado en Chromium (Chrome, Edge, Brave) en Android. En iOS funciona como PWA instalada desde Safari ("Agregar a pantalla de inicio"), aunque está optimizada para Android.
