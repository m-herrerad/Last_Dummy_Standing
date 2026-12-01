# To The Death

Documento base del proyecto **To The Death**, organizado en seis puntos clave e integrando las imágenes de referencia originales como guía para los siguientes pasos de diseño y desarrollo.

---

## 1. Qué hace la app

**To The Death** es un videojuego multijugador 3D de combate en arena en tercera persona cuyo objetivo es eliminar a todos los competidores para ser el último jugador en pie.

- **Arena y peligro ambiental:** Los jugadores pelean sobre una isla plana rodeada por un líquido tóxico oscuro (parecido al petróleo). Salir de la isla o caer en ese líquido resta vida de forma continua.
- **Límite de tiempo y muerte súbita:** Cada ronda tiene un límite máximo de **10 minutos**. Si al cumplirse ese tiempo queda más de 1 jugador con vida, la isla comienza a encogerse y aparecen criaturas hostiles (cocodrilos o pejelagartos) que persiguen y dañan a los jugadores hasta que solo quede 1 en pie.
- **Sistema de rondas y victoria:** Las partidas se desarrollan como una serie de pequeñas batallas. Al crear una sala se elige cuántas rondas debe ganar un jugador para llevarse la victoria total (por ejemplo, 5 rondas). Tras cada ronda se muestra un marcador acumulado (por ejemplo: *Partidas ganadas — Jugador 1: 3, Jugador 2: 4, Jugador 3: 1, Jugador 4: 0, Jugador 5: 5*) y el juego termina cuando un competidor alcanza el objetivo.
- **Dinámica de combate y progresión:** Todos los jugadores comienzan con combate básico cuerpo a cuerpo (golpes con los brazos tipo boxeo, salto y agacharse) y durante cada ronda se fortalecen recolectando **poderes especiales**:
  - **Poderes básicos:** aparecen libremente sobre el terreno.
  - **Poderes de desafío:** son más fuertes e infligen mayor daño, pero exigen superar un mini-desafío de máximo **15 segundos** en puntos de referencia especiales del mapa.
  - Cada jugador puede portar máximo **2 poderes a la vez** (1 básico y 1 de desafío) y solo puede recoger otro poder de esa categoría cuando gasta el que tiene equipado.

---

## 2. Quién la usa

- **Público objetivo:** Jugadores casuales que buscan partidas rápidas, caóticas y entretenidas en grupo.
- **Plataforma:** PC (jugado con teclado y mouse).
- **Capacidad de las salas:** Partidas de **mínimo 2 y máximo 7 jugadores**.
- **Acceso sin cuentas:** No requiere registro ni perfiles; basta con ingresar un **apodo** (y un código de sala en partidas privadas).
- **Tipos de salas:**
  - **Salas privadas (entre amigos):** El jugador que crea la sala define el número de rondas para ganar y reglas opcionales, comparte el código o enlace de invitación y es quien da inicio a la partida.
  - **Salas públicas:** El usuario elige con cuántos jugadores le gustaría jugar y el sistema lo asigna a una sala compatible. El tiempo máximo de espera antes de comenzar es de **5 minutos**, o la partida arranca antes en cuanto se llena el aforo de la sala.

---

## 3. Qué elementos 3D tendrá y con qué estética (formas, colores, materiales)

### Estética general
- **Estilo visual:** *Low-poly* caricaturesco con acabado de **plastilina mate** (referencia: *Gang Beasts*), priorizando volúmenes redondeados, simples y muy legibles durante el combate.
- **Iluminación y paleta de colores:** Iluminación de **día con atardecer**, con una paleta predominantemente de **colores cálidos** para el entorno, contrastada con acentos llamativos (verde lima, azul tóxico, rosado neón, amarillo/naranja brillante) en poderes, trampas y puntos de desafío.
- **Materiales:**
  - Superficies mate tipo plastilina/arcilla para personajes, terreno y rocas.
  - Líquido oscuro, denso y viscoso (aspecto de petróleo tóxico) para el perímetro dañino de la isla y el fondo del cráter.
  - Materiales con brillo sutil o emisivo para puntos de desafío, proyectiles y efectos energéticos.
  - Materiales translúcidos o gelatinosos para el escudo esférico y el muro de slime.

### Personajes
- Figuras humanoides minimalistas y redondeadas (cabeza esférica grande, torso suave y extremidades redondeadas) con un **color sólido personalizable** elegido por cada jugador en el lobby.

![Boceto de personaje y HUD](assets/personaje-y-hud.jpeg)

### Escenario y entorno
- **Isla:** Terreno principalmente plano de contorno orgánico en tonos cálidos, con capacidad de encogerse al activarse la muerte súbita (pasados los 10 minutos).
- **Líquido tóxico ("agua"):** Rodea toda la isla con estética de líquido tóxico oscuro parecido al petróleo; quita vida al contacto.
- **Rocas normales:** Rocas decorativas distribuidas por la isla y sus bordes.
- **Puntos de referencia para desafíos:** Rocas especiales y elementos de vegetación (una **flor** o un **cactus**) que emiten un **pequeño brillo** diferenciador para indicar que contienen un desafío.
- **Criaturas de muerte súbita:** Cocodrilos o pejelagartos *low-poly* que aparecen cuando la isla se encoge pasados los 10 minutos para dañar a los sobrevivientes.

![Boceto del escenario de la isla](assets/escenario-isla.jpeg)

### Objetos y efectos 3D de poderes y desafíos

#### Poderes de desafío (5 usos cada uno)
- **Eye Bomb:** Esfera gris oscuro con un ojo reptiliano brillante (amarillo y naranja), parte posterior rojiza y mecha encendida que indica la cuenta regresiva hacia su explosión. Al activarse muestra siluetas de los demás jugadores y genera una estela de velocidad.

![Referencia de Eye Bomb](assets/poder-eye-bomb.jpg)

- **Cubo de Slime:** Cubo verde lima brillante con dos pequeños ojos (apariencia juguetona similar a un enemigo) que al lanzarse o activarse se expande en un gran muro gelatinoso capaz de bloquear jugadores y recibir golpes hasta destruirse.

![Referencia de Cubo de Slime](assets/poder-cubo-slime.jpg)

- **Planta carnívora interdimensional:** Estética en **azul tóxico**, con forma de **rosa con dientes en el centro**; se proyecta como un látigo que atrapa a otro jugador para intercambiar posiciones.

#### Poderes básicos
- **Rayo dócil (3 usos):** Ítem con forma de rayo azul eléctrico; al activarse genera nubes grises de tormenta sobre todos los jugadores y descarga un rayo azul sobre uno al azar.

![Referencia de Rayo dócil](assets/poder-rayo-docil.jpg)

- **Salto y hueco (1 uso, 30 s en la arena):** Deja un **pequeño cráter tóxico** en el terreno con paredes resbalosas que dificultan salir (el jugador debe saltar y avanzar varias veces) y que quita vida mientras alguien esté dentro o caiga en él.
- **Mina (1 uso, 30 s en la arena):** Su forma visible es una **bomba rosada neón**; una vez colocada en el terreno pierde su color y se camufla únicamente como un pequeño **turupe/bulto** en el piso.
- **Espinas (1 uso, 30 s en la arena):** Arbusto plano de espinas (similar a un nido de serpientes o ramas espinosas entrelazadas) que ocupa una zona pequeña en el suelo y daña por contacto continuo.

#### Elementos 3D de los desafíos
- **Escudo esférico:** Esfera translúcida que rodea al personaje durante los 15 segundos que dura un desafío para protegerlo de cualquier ataque.
- **Jaula con blancos:** Pequeña jaula 3D con huecos/blancos en sus costados que desciende únicamente cuando el jugador logra acertar en todos ellos.

---

## 4. Qué ve la persona en pantalla

### Vista en partida (tercera persona y HUD fijo)
- **Cámara en tercera persona:** El jugador observa el cuerpo completo de su personaje y su entorno inmediato en la isla (no en primera persona).
- **HUD fijo en pantalla:**
  - **Barra de vida:** Fija en la interfaz, refleja el daño recibido según el tipo e intensidad del golpe (los golpes con extremidades causan menos daño y los poderes de desafío son los más dañinos).
  - **Poderes equipados y recarga/usos:** Indicadores fijos (como se muestra en el boceto del personaje) con los poderes actuales y sus usos/recarga restantes.
  - **Apuntador:** Un pequeño **triángulo** que señala la dirección hacia la que el personaje está apuntando con el mouse.
- **Elementos visuales contextuales:**
  - **Siluetas de rivales** visibles en el mapa cuando está activo *Eye Bomb*.
  - **Interfaces de mini-desafíos** (duración máxima de 15 s): tablero tipo *Wordle* para contraseña, ecuación sencilla para encontrar `x`, cuadrícula de ritmo 3×3 (9 botones) o los blancos de la jaula.

### Pantallas de la aplicación
1. **Menú de inicio:** Ingreso del apodo, acceso a crear/unirse a sala privada, opción de unirse a sala pública y acceso a instrucciones.
2. **Pantalla de instrucciones:** Explica cómo moverse, qué botones usar para atacar, recoger y lanzar poderes, y las reglas generales del juego.
3. **Lobby de sala:** Selección del color del personaje, lista de jugadores en espera, chat de texto, control para decidir si se activa el micrófono en partida, código/enlace de invitación y (en salas privadas) configuración de rondas/reglas y botón de inicio.
4. **Arena en partida + modo espectador:** Vista principal del combate. Cuando un jugador es eliminado, se queda observando la partida de los demás competidores hasta que termine la ronda.
5. **Pantalla de marcador entre rondas:** Aparece después de cada batalla mostrando la cantidad de victorias acumuladas por cada jugador (ej.: *Partidas ganadas: Jugador 1: 3, Jugador 2: 4...*).
6. **Pantalla de victoria / resumen final:** Se despliega cuando un jugador alcanza el número de rondas configurado, mostrando al ganador y el resumen de la partida.

---

## 5. Qué puede hacer

### En menús y lobby
- Elegir un **apodo** y seleccionar el **color** de su personaje.
- Consultar la **pantalla de instrucciones**.
- **Crear una sala privada** (definiendo cuántas rondas hacen falta para ganar y reglas opcionales como excluir poderes) o **unirse** con un código/enlace.
- **Unirse a una sala pública** eligiendo la cantidad de jugadores deseada (de 2 a 7).
- Conversar en el **chat de texto del lobby** y activar o desactivar su **micrófono** para hablar durante las partidas.

### Controles en partida

| Acción | Control | Detalle |
| --- | --- | --- |
| Moverse adelante / izquierda / atrás / derecha | `W` / `A` / `S` / `D` | Desplazamiento del personaje sobre la isla |
| Apuntar y orientar el movimiento | **Mouse** | Controla hacia dónde mira/apunta el personaje (triángulo apuntador) |
| Saltar | `↑` (Flecha arriba) | Disponible en cualquier momento, sin depender de poderes |
| Agacharse | `↓` (Flecha abajo) | Disponible en cualquier momento, sin depender de poderes |
| Ataque básico con brazos (boxeo) | `←` / `→` (Flechas laterales) | Golpes cuerpo a cuerpo disponibles siempre |
| Recoger poder o activar desafío | `R` | Recoge poderes básicos o inicia un desafío en rocas/plantas brillantes |
| Usar poder básico | `B` | Dispara o coloca el poder básico equipado |
| Usar poder de desafío | `Espacio` | Activa o lanza el poder de desafío equipado |

### Combate, desafíos y poderes
- **Administrar poderes:** Llevar como máximo 1 poder básico y 1 poder de desafío; solo puede recoger otro poder de esa categoría cuando termina los usos del actual.
- **Resolver mini-desafíos (límite de 15 s, con escudo esférico protector):**
  - *Jaula con blancos:* disparar exactamente a todos los huecos laterales con `número de huecos + 3` oportunidades (si falla, pierde el poder).
  - *Tipo Wordle:* adivinar una contraseña.
  - *Ecuación sencilla:* despejar `x`.
  - *Ritmo en cuadrícula de 9 botones (3×3):* repetir una secuencia que empieza en 3 botones y suma 1 botón adicional cada vez.
  - *(Con posibilidad de integrar más tipos de desafíos en futuras fases).*
- **Activar cada poder según sus reglas:**
  - **Eye Bomb** *(desafío, 5 usos)*: permite ver siluetas de rivales y otorga mayor velocidad, pero su mecha indica que va a explotar; para quitárselo debe lanzarlo o tocar a otro jugador y pasárselo (tipo nube de rayo de *Mario Kart Wii*).
  - **Cubo de Slime** *(desafío, 5 usos)*: al lanzarse o activarse se convierte en una pared temporal que bloquea a otros jugadores; puede atacarse de cualquier forma para destruirlo más rápido.
  - **Planta carnívora interdimensional** *(desafío, 5 usos)*: lanza un proyectil tipo látigo que, al atrapar a otro jugador, intercambia posiciones con él.
  - **Rayo dócil** *(básico, 3 usos)*: forma nubes sobre todos los jugadores y electrocuta a uno al azar (incluyendo la probabilidad de golpear al propio lanzador), aplicando daño/debuff u otro efecto.
  - **Salto y hueco** *(básico, 1 uso, activo 30 s)*: da un gran salto lejos de su posición y deja un cráter tóxico resbaloso donde otros jugadores pueden caer y recibir daño.
  - **Mina** *(básico, 1 uso, activa 30 s)*: se coloca camuflada como un pequeño turupe en el terreno; al detonar daña al jugador que la activa, lo empuja lejos y ralentiza sus movimientos durante 30 segundos.
  - **Espinas** *(básico, 1 uso, activas 30 s)*: se colocan en un punto del mapa y aplican daño continuo por contacto mientras un jugador permanezca encima.
- **Seguir la ronda al ser eliminado:** Permanecer en modo espectador viendo a los demás competidores hasta que termine la ronda y avanzar a la siguiente batalla.

---

## 6. Qué se comparte entre usuarios

- **Invitación, emparejamiento y reglas de sala:**
  - **Código o enlace de invitación** para entrar a salas privadas.
  - **Emparejamiento y temporizador compartido** en salas públicas (máximo 5 minutos de espera o inicio inmediato al llenarse el cupo elegido).
  - **Configuración de la sala:** número de rondas necesarias para ganar y reglas personalizadas definidas por el anfitrión (como la exclusión de determinados poderes; *Rayo dócil* opera siempre al azar sin preferencias).
- **Estado de la partida en tiempo real:**
  - Posiciones, orientación, animaciones (salto, agacharse, golpes), colores elegidos y barras de vida de todos los jugadores.
  - Aparición de poderes básicos, puntos de desafío brillantes y escudos esféricos activos (15 s).
  - Objetos y efectos activos sobre la isla: muros de slime (y su desgaste), minas camufladas, espinas, cráteres tóxicos, nubes y descargas de *Rayo dócil*, transferencias de *Eye Bomb* e intercambios de *Planta carnívora*.
  - Reloj de la ronda (10 min), encogimiento sincronizado de la isla y aparición/ataques de los cocodrilos/pejelagartos en muerte súbita.
- **Comunicación social:**
  - **Chat de texto en el lobby** para conversar antes de iniciar y acordar el uso del micrófono.
  - **Chat de voz durante la partida** (opcional, activado desde el lobby).
- **Resultados e historial:**
  - **Marcador compartido** después de cada ronda con las victorias acumuladas de cada jugador.
  - **Tabla de resultados e historial de victorias** al cierre de la sesión.
