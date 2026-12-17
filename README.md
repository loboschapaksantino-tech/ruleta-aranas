# Ruleta de Arañas · Edición Argentina

Juego original para dos personas. Cada una usa su navegador. Un solo servidor Node sirve los archivos de Three.js, el cliente y el WebSocket. Las ilustraciones, los modelos y el audio se generan en el dispositivo.

## 1. Arrancar en la PC

1. Instalá [Node.js LTS](https://nodejs.org/es/download) versión 22 o superior, con npm. Cerrá y volvé a abrir la terminal si acabás de instalarlo.
2. Descomprimí el ZIP. Entrá a la carpeta que contiene `server.js` y `package.json`.
3. En Windows, escribí `cmd` en la barra de dirección de esa carpeta y presioná Enter. En la consola, ejecutá

```bat
npm install && npm start
```

En PowerShell también podés ejecutar estos comandos por separado.

```powershell
npm.cmd install
npm.cmd start
```

4. Abrí [http://localhost:3000](http://localhost:3000). Mantené la consola abierta. Para detener el servidor presioná Ctrl+C. En los próximos arranques alcanza con `npm start`.
5. La instalación inicial necesita internet. Después, los dos navegadores reciben los recursos desde la PC. Abrir el archivo HTML con doble clic no inicia el servidor.

## 2. Jugar por la misma WiFi

- Conectá la PC y el celular a la misma red privada. Si Windows te pregunta por Node, permití la conexión en redes privadas de confianza.
- La consola imprime las direcciones de red con la etiqueta «Por WiFi». Abrí en el celular la que corresponda a tu conexión, por ejemplo `http://192.168.1.25:3000`. Para identificarla en Windows ejecutá `ipconfig` y mirá «Dirección IPv4» del adaptador WiFi o Ethernet que estés usando. En el teléfono, localhost apunta al teléfono.
- En la PC escribí tu apodo, tocá **Crear sala** y usá **Copiar link de invitación**. Si hay varias redes, revisá que la IP del enlace sea la correcta. También podés abrir la dirección en el segundo dispositivo, tocar **Unirme con código** e ingresar las cuatro letras.
- Si el navegador no permite copiar por HTTP, seleccioná el enlace que aparece en pantalla o pasá el código. Una red de invitados puede aislar los dispositivos. No hace falta abrir puertos en el router.
- Para probar con una sola computadora usá una ventana normal y otra de incógnito. Dos pestañas del mismo perfil comparten sesión. La más reciente puede tomar el lugar de la primera.

## 3. Jugar desde casas distintas con Render

1. Iniciá sesión en [GitHub](https://github.com/new). Creá un repositorio nuevo sin README automático. Puede ser privado.
2. En el repositorio elegí **uploading an existing file** o **Add file → Upload files**. Arrastrá los archivos `package.json`, `server.js`, `README.md` y las carpetas `public` y `test`. Si ya generaste `package-lock.json`, también podés incluirlo. Confirmá con **Commit changes**. Revisá que `package.json` esté en la raíz. Excluí el ZIP y la carpeta `node_modules`.
3. Entrá al [panel de Render](https://dashboard.render.com/), elegí **New → Web Service** y conectá GitHub. Otorgá acceso al repositorio del juego y elegilo.
4. Usá esta configuración.

| Campo | Valor |
| --- | --- |
| Name | Un nombre disponible, por ejemplo ruleta-aranas-club |
| Branch | main, o la rama que subiste |
| Language / Runtime | Node |
| Root Directory | Vacío si el paquete está en la raíz |
| Build Command | npm install |
| Start Command | npm start |
| Instance Type | Free |
| Health Check Path, si lo pide | / |

5. Seleccioná **Deploy Web Service** o **Create Web Service**. Esperá que el estado sea **Live**. Abrí la dirección HTTPS que te asignó Render. El servidor lee `process.env.PORT` y escucha en todas las interfaces. WebSocket usa el mismo dominio y puerto con WSS.
6. Creá una sala desde esa dirección y mandale a tu hermano el enlace que genera el juego. El parámetro `?sala=MATE` ilustra el formato. El código real cambia en cada sala. Los dos deben usar el mismo servicio.

El plan gratuito puede dormir tras 15 minutos sin tráfico entrante y tardar cerca de un minuto en despertar. Tiene límites de uso. Las salas están en memoria, por lo que un reinicio, una suspensión del servicio o un nuevo despliegue las elimina. Usá una sola instancia. Evitá desplegar cambios durante una partida.

Documentación de Render sobre [servicios web](https://render.com/docs/web-services), [WebSockets](https://render.com/docs/websocket) y [plan gratuito](https://render.com/docs/free).

## 4. Reglas y controles

- Cada uno elige cuatro tazas distintas y confirma. Tocá otra vez una marcada para deshacer la selección antes de confirmar. La otra persona solo ve si ya confirmaste. Tus marcas quedan visibles para vos.
- En la primera mano comienza quien crea la sala. En cada revancha se alterna el inicio.
- Una taza vacía pasa el turno. Tu araña se escapa. Una del rival te saca una vida. Si están ambas, la tuya se escapa y la rival te pica una vez. En los tres casos la taza queda abierta y el turno cambia.
- Cada persona tiene tres vidas. Con cero perdés. Al abrir las 16 tazas, gana quien tenga más vidas. Si tienen las mismas, empatan. Cuando ambos aceptan la revancha, la sala se reutiliza con posiciones y vidas nuevas.
- Usá toque, mouse o Tab y Enter. El sonido empieza con la primera interacción. El botón de parlante silencia todo. En **Opciones** podés reducir el movimiento, eliminar los flashes y activar la calidad baja. El modo bajo limita la frecuencia a unos 30 FPS, quita el posprocesado y desactiva las sombras dinámicas.
- El modo 3D requiere WebGL 2 y un navegador moderno con mapas de importación. Si no se inicializa, se activa automáticamente la vista ilustrada 2D. Ambos modos comparten reglas y servidor. Revisá **Opciones** para ver cuál está activo.
- Si el servidor detecta un corte, pausa la partida y guarda la plaza 60 segundos. Volvé desde el mismo navegador, perfil y dirección. La clave privada de reingreso queda en localStorage. No borres los datos del sitio. Solo se conservan las elecciones ya confirmadas. El botón **Salir de la mesa** la cierra para los dos.

## 5. Comprobar el proyecto

Ejecutá `npm test` después de instalar las dependencias. Las pruebas levantan servidores en puertos temporales y abren clientes WebSocket reales. Verifican que las posiciones privadas queden ocultas, el límite de ocupantes, los turnos, las selecciones inválidas, las dos arañas en una taza, la eliminación, las 16 aperturas, el empate, la revancha, la pausa, el reingreso y el vencimiento. El caso de vencimiento acorta la espera solo en la prueba.

Para comprobar el renderizado, abrí **Opciones** y buscá «Mesa 3D». Empezá una mano en dos dispositivos, girá el teléfono, levantá una taza y recargá una de las ventanas. Al reconectar deben coincidir las vidas y las tazas abiertas. Cada persona tiene que seguir viendo únicamente sus propias ubicaciones ocultas.

## 6. Organización técnica

- `server.js` controla las salas, el reloj de reconexión, los mensajes privados, el turno y las vidas. No acepta resultados declarados por el cliente.
- `public/main.js`, `net.js`, `ui.js` y `audio.js` coordinan la partida, la conexión, el tablero y WebAudio.
- `public/scene.js` y `models.js` crean la escena, los modelos y las animaciones. `arte.js` genera las texturas y la curva de movimiento. `mesa.js` implementa la alternativa 2D.
- `public/index.html` y `style.css` definen la interfaz. `test/juego.test.js` contiene las pruebas de integración.
- Se usa Three.js r187 con PCFShadowMap para sombras suaves, de acuerdo con la [guía de migración](https://github.com/mrdoob/three.js/wiki/Migration-Guide). Los módulos se sirven desde la instalación local de npm.
