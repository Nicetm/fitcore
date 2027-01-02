# FitCoach: la app es tu coach

Documento de trabajo. Lo marcado **[DECIDIR]** espera una decisión; lo marcado **[PROPUESTA]** es lo recomendado y se
puede cambiar. Cada sección indica qué está **hecho** y qué está **pendiente** en la app (`fitcoach-app`); la sección 10
resume el estado por fase.

## 1. Qué es

Una app aparte de la del gimnasio, para quien entrena por su cuenta en una o varias disciplinas. **La app es el coach**:
arma lo que toca cada día, recuerda moverse, mide el avance cada cierto tiempo y lleva la salud del día a día
(calorías, comida, agua).

El usuario:

1. **Elige dónde entrena**: en el gimnasio, en casa o en ambos. Por ahora FitCoach cubre solo entrenamiento de gimnasio
   (pilates, crossfit, ciclismo, aerobox y baile quedan fuera hasta nuevo aviso).
2. **Se mide cada cierto tiempo** y ve sus resultados.
3. **Registra su actividad** de cada disciplina.
4. **Lleva su salud**: calorías que consume y que gasta, su dieta semanal y el agua que toma.
5. **Recibe recordatorios**: moverse, hacer sus ejercicios según lo que eligió y la rutina que armó la app, tomar agua.

**Decidido: dos apps distintas.** La app del gimnasio (FitCore) sigue como está. FitCoach es otra app en la tienda, con
su nombre e ícono, para que ninguna de las dos cargue lo que no usa. Se arman desde el mismo repositorio y comparten lo común
(catálogo de ejercicios, progresión, pantallas de serie y descanso), así una mejora en el entrenamiento llega a las dos.

**Cuenta y respaldo (hecho).** La app es nativa (Capacitor, Android) y pide una cuenta de FitCoach (Google o correo y
clave, con Firebase Authentication). Todo se calcula y se guarda en el teléfono, y además se respalda en Firestore
(`users/{uid}` y `users/{uid}/sessions/{id}`): al cambiar de teléfono basta con entrar con la misma cuenta. No tiene
servidor propio, coach humano ni pagos. Los términos y la autorización de datos se aceptan **antes** de crear la cuenta,
y nada se sube sin haberlos aceptado en su versión vigente. Entrenar no necesita internet; entrar y respaldar, sí.

| Hoy en FitCore (gimnasio) | En FitCoach |
|---|---|
| Entrar con RUT y clave | Cuenta propia con Google o correo y clave |
| El coach arma el plan en la web | Lo arma la app |
| Membresía, renovación, pagos (Flow) | No existen |
| Avisos del coach (Firebase) | Recordatorios locales del propio teléfono |
| Escribir al coach (WhatsApp) | No existe; el coach de la app responde por voz |
| Envío de entrenamientos al gimnasio | Se respaldan en la cuenta del usuario |

## 2. Primer ingreso: la app conoce al usuario

Preguntas cortas, una por pantalla, con «Paso N de M». Todas se pueden cambiar después en Perfil.

1. **Datos básicos**: nombre, sexo, fecha de nacimiento, peso y altura. Sirven para calcular calorías, agua y
   resultados.
2. **Objetivo**: ganar músculo, bajar grasa, recomposición, fuerza o salud.
3. **Qué deportes hace** (uno o varios) y **cuántos días por semana** cada uno. Ejemplo: gimnasio 3 días, pilates 1,
   ciclismo 1.
4. **Qué días** hace cada uno. Con eso la app arma la semana y los recordatorios.
5. **Gimnasio** (si lo eligió): experiencia, duración de la sesión, dónde entrena (gimnasio, casa o ambos) y equipo en
   casa.
6. **Zonas a cuidar**: hombro, rodilla, lumbar, etc.
7. **Recordatorios**: horario aproximado de entrenamiento y si quiere avisos de moverse y de agua.
8. **Aviso de salud**: las cifras (calorías, gasto, cargas) son estimaciones, no consejo médico; ante dolor o una
   condición de salud, consultar a un profesional.

## 3. Disciplinas

**Gimnasio**: la app arma las rutinas completas, igual que hoy las arma el coach, y se entrena serie a serie con la
progresión actual (sección 4).

**Pilates, crossfit, ciclismo, aerobox y baile entretenido**: **decidido**, cada una tiene **sesión guiada** y además
**registro** (para cuando la hace en una clase o por su cuenta sin la app).

- **Sesión guiada**: la app arma la sesión del día según el nivel, el objetivo, el equipo y las zonas a cuidar, y la
  guía paso a paso con temporizador. Al terminar se registra sola (duración, calorías) y pide una valoración, como en
  gimnasio, para ajustar la próxima.
- **Registro**: si fue a una clase o salió en bicicleta, anota la actividad (duración, intensidad y, en ciclismo,
  distancia). Cuenta igual en la semana y en las calorías.

**[PROPUESTA]** Cómo es la sesión guiada de cada una:

| Disciplina | Sesión guiada | Se ajusta con |
|---|---|---|
| Pilates | Secuencia de ejercicios de colchoneta (calentamiento, bloque central, elongación), cada uno con imagen, repeticiones o tiempo | Nivel, zonas a cuidar (lumbar, cuello) y valoración |
| Crossfit | Entrenamiento del día en formato AMRAP (máximas rondas en un tiempo), EMOM (cada minuto) o por tiempo, con ejercicios del catálogo según su equipo | Nivel, equipo, valoración y rondas logradas |
| Ciclismo | Sesión por intervalos (calentamiento, bloques suaves y fuertes por esfuerzo percibido, vuelta a la calma), en bicicleta fija o al aire libre | Nivel y valoración; registra distancia si es al aire libre |
| Aerobox | Rounds de combinaciones de golpes y desplazamientos con tiempo de trabajo y descanso | Nivel, zonas a cuidar (hombro, muñeca) y valoración |
| Baile entretenido | Bloques de pasos con tiempo, de menor a mayor intensidad | Nivel y valoración |

**Contenido que hay que crear**: el gimnasio ya tiene su catálogo de ejercicios con imágenes. Las otras cinco
disciplinas necesitan el suyo (nombre, imagen o animación, cómo se hace, qué zona exige y su intensidad). **Baile
entretenido** es la más difícil de guiar sin video y música. **[DECIDIR]** ¿Empezamos baile con bloques de pasos
descritos y temporizador, o dejamos baile solo con registro hasta tener videos?

**Calorías gastadas por actividad**: se estiman con el valor MET de cada disciplina e intensidad (tabla estándar de
actividades físicas), el peso y la duración: `kcal = (MET − 1) × peso (kg) × horas`. Se resta 1 MET, el del reposo,
porque el gasto del día ya lo cuenta; así esa hora no se suma dos veces.

## 4. Gimnasio: cómo arma y ajusta las rutinas

**Hecho**:

- **Qué trabaja cada día lo elige el usuario** en «¿Qué días?»: cuerpo completo (viene marcado), o superior, inferior
  y cardio, que se pueden combinar. Si un día se repite, la app arma variantes con otros ejercicios («Superior A»,
  «Superior B»). Los perfiles anteriores conservan el reparto que tenían (1 a 3 días cuerpo completo; 4, torso y
  pierna; 5 o más, empuje, tirón y pierna).
- **Qué entrena**: pesas, cardio o ambos; el cardio va antes o después de las pesas, en minutos según el objetivo.
- **Experiencia** (recién empiezo, retomando, menos o más de un año): peso de partida, series y si entran los
  ejercicios técnicos. El peso de partida se ajusta además por sexo y peso corporal.
- **Cada rutina es una lista de patrones** (sentadilla, bisagra, empuje, tirón, core…). Para cada uno la app elige un
  ejercicio del catálogo que se pueda hacer con el equipo del lugar, que no exija una zona a cuidar y que calce con la
  experiencia.
- **Duración y objetivo** ajustan la cantidad de ejercicios, el rango de repeticiones y los descansos.
- **Después de cada sesión**: la misma progresión de hoy (valoración, «No llegué» con lo que hizo en cada serie,
  molestias, energía baja, reemplazos).
- **Valoración por ejercicio** (hecho): muy fácil, fácil, justo, al fallo o no llegué; se marca en pantalla o se
  responde por voz cuando el coach pregunta. Con eso se calcula la carga de la próxima sesión.
- **Control por voz** (hecho): órdenes durante la sesión y fuera de ella, avisos del descanso y conversación.
- **Lo que hoy decide el coach**:
  - «No llegué» 2 sesiones seguidas en un ejercicio → ofrece una variante más fácil.
  - Molestia repetida en una zona → recomienda consultar y ofrece agregarla a zonas a cuidar.
  - **[DECIDIR] (pendiente)** Semana de descarga (ver la explicación abajo). El steering
    (`fitcore_steering_y_plan_de_desarrollo.md`, §3.3) propone otra regla: hay que elegir una.

**Qué es la semana de descarga**: después de varias semanas subiendo cargas, el cuerpo acumula cansancio y el avance se
frena. Una semana de descarga es una semana más suave a propósito: la misma rutina, pero con una serie menos por
ejercicio y un poco menos de peso (alrededor de 10 %). Sirve para recuperarse y volver a progresar la semana
siguiente, y baja el riesgo de lesión. **[PROPUESTA]** La app la propone cada 6 semanas, o antes si en 3 sesiones
seguidas marcó casi todo «Al fallo» o llegó con energía baja. El usuario puede aceptarla o saltarla.

## 5. Mediciones y resultados

- **Control periódico** (hecho): cada 4 semanas la app pide un control: peso obligatorio y 14 medidas opcionales
  (cuello, hombros, pecho, espalda, cintura, cadera, y brazos y piernas por lado). Al tocar el peso o una medida en
  Estadísticas se abre un gráfico de líneas con su valor en cada control (una línea por lado en brazos y piernas).
  **Pendiente**: % de grasa, foto y la
  pregunta de si cambió el objetivo al terminar.
- **Resultados** (hecho): racha semanal, días y kilos de la semana, y «Tu progreso» con cada sesión terminada; al
  revisarla se ve su resumen, el peso y las medidas frente al control anterior, y cada ejercicio frente a la vez
  anterior con su valoración. **Pendiente**: gráficos de peso y actividad por mes.

## 6. Salud del día a día

Hecho: calorías que gasta según cómo fue el día, meta de calorías y proteína, aviso de la semana, agua y comidas, en la
pestaña «Salud». Pendiente: dieta semanal, pasos del teléfono y alimentos chilenos en la lista.

- **Salud** (hecho): lo consumido frente a lo gastado. El gasto es el reposo (Mifflin-St Jeor) por el tipo de día
  (sentado 1,2; caminé algo 1,375; activo 1,55) más el entrenamiento del día. El tipo de día sale del «día más común»
  de Tus datos y se cambia para cada día en «Hoy fue». La meta es el gasto + 300 kcal para ganar músculo, − 400 kcal
  para bajar grasa y el gasto para los demás objetivos, con 1,6 g de proteína por kilo. Con 4 o más días anotados en
  los 7 anteriores, avisa si el promedio comido va en contra del objetivo (o si bajó de peso entre los dos últimos
  controles queriendo ganar músculo) y, si hace cardio, sugiere acortarlo.

- **Comidas y balance** (hecho): en la pestaña «Comidas» solo se registra, por día y por comida (desayuno, almuerzo,
  once, cena, colaciones); se busca el alimento escribiendo y viene con su porción típica en g o ml, que se ajusta con
  − y + o escribiendo. La app calcula kcal y proteína (gramos × valor por 100 g). Si no está, se crea con los valores
  de la etiqueta y queda guardado. Se puede volver a días anteriores, y junto a la fecha va el total de kcal del día. La
  meta del día está en «Salud». La lista trae 140 alimentos de USDA FoodData Central (SR Legacy, dominio público), generada con
  `fitcoach-app/scripts/build-foods.mjs`; aún no trae preparaciones chilenas (marraqueta, porotos con riendas, etc.).
  Los productos envasados (barras de proteína, yogures de marca, etc.) se buscan, a pedido y con internet, en Open Food
  Facts (productos vendidos en Chile, licencia ODbL; solo se envía el texto buscado). El elegido queda guardado para
  encontrarlo después sin internet. Esa búsqueda acepta pocas consultas por minuto: si se pasa, la app pide esperar.
- **Comidas guardadas** (hecho): «Guardar comida», en los tres puntos junto al + de cada comida con alimentos, guarda con un nombre los alimentos y cantidades de una comida. Al
  agregar, aparecen arriba en «Tus comidas guardadas» y se agregan todos con un toque; después cada alimento se ajusta
  con «Cambiar». Lo guardado en el desayuno se ofrece también en la once, lo del almuerzo también en la cena, y las
  colaciones aparte. Se borran desde la misma comida guardada.
- **Ordenar** (hecho): cada alimento anotado se arrastra desde el ícono de tres rayas para cambiar su orden dentro de la
  comida.

- **Calorías que gasta**: la suma de lo que gasta su cuerpo en reposo (fórmula Mifflin-St Jeor, con peso, altura, edad
  y sexo) más lo que gastó en sus actividades del día.
- **Meta de calorías y proteína** según el objetivo (por ejemplo, bajar grasa: 400 kcal menos de lo que gasta). Va
  siempre con el aviso de que es una estimación.
- **Agua**: meta diaria según su peso (unos 35 ml por kg); se registra respondiendo «Sí» o «No» a cada aviso de un vaso,
  en la notificación o en la app.
- **Comida**: **decidido**, el usuario anota lo que comió y la app calcula las calorías.
  - Por comida (desayuno, almuerzo, once, cena, colaciones) busca el alimento («pan marraqueta», «arroz», «palta»),
    elige la porción (1 unidad, ½ taza, 100 g) y la app suma calorías y proteína.
  - Para eso la app trae incluida una **lista de alimentos comunes en Chile** con sus calorías y proteína por porción.
    **[PROPUESTA]** Partir con 300 a 500 alimentos y preparaciones típicas (marraqueta, palta, porotos, cazuela,
    completo, empanada, etc.), tomando los valores de la tabla de composición de alimentos chilena, para que funcione
    sin internet.
  - Si un alimento no está, lo crea él con sus calorías (por ejemplo, copiándolas de la etiqueta) y queda guardado para
    la próxima vez.
  - Los alimentos que más usa aparecen primero, y puede repetir una comida de otro día con un toque.
- **Dieta semanal**: la semana con lo que comió cada día frente a su meta. **[DECIDIR]** ¿La app además sugiere un menú
  para la semana? Eso ya es asesoría nutricional y requiere más cuidado con el aviso de salud.
- **Balance del día y de la semana**: lo que consumió frente a lo que gastó, y el agua frente a la meta.

## 7. Recordatorios

Notificaciones del propio teléfono, que no necesitan servidor ni internet. **Hecho**: entrenamiento (a la hora que
elige, por omisión a las 8:00, los días que toca; el aviso llega 10 minutos antes: «Recuerda que tu entrenamiento de
hoy comienza a las 20:00»), comidas (10 minutos antes de la hora de su desayuno, almuerzo, once y cena, para que la
anote; sin avisar de la que ya anotó hoy), agua (un aviso por vaso, de 9:00 a 21:00) y control periódico.
**Pendiente**: moverse y semana sin cumplir. Si en el teléfono nunca se pidió el permiso de avisos (uno nuevo donde la
cuenta traía la guía hecha), la app lo pide al abrirse.

- **Entrenamiento**: el día y la hora que eligió para cada disciplina («Hoy toca Torso a las 19:00», «Hoy tienes
  pilates»).
- **Moverse**: si lleva mucho rato sin actividad en su horario de trabajo (por ejemplo, cada 90 minutos entre las 9 y
  las 18).
- **Agua**: unas veces al día si va bajo la meta.
- **Control periódico**: cuando le toca medirse.
- **Semana sin cumplir**: un aviso amable, sin culpa, para reprogramar.

Cada uno se activa y desactiva en Ajustes › Recordatorios, donde también se eligen los horarios.

## 8. Pantallas

**Hechas**: cinco pestañas (solo íconos), más Ajustes desde Perfil.

- **Entrenamiento**: la semana, qué toca hoy y sus ejercicios, y el micrófono del coach. Desde aquí se entrena: serie,
  descanso, valoración y resumen. Con un entrenamiento a medias, «Terminar» y «Continuar» van lado a lado. Si un día
  no puede entrenar, al tocarlo en la semana «Cambiar día» pasa sus rutinas a un día sin rutina de hoy a 6 días después
  (solo esa vez; el plan de las semanas siguientes no cambia); la semana, el detalle del día y el aviso de entrenamiento
  siguen el cambio.
- **Estadísticas**: la semana, el control de peso y medidas y «Tu progreso».
- **Comidas**: lo comido por día y por comida.
- **Salud**: el gasto del día, la meta de calorías y proteína, el aviso de la semana y el agua.
- **Perfil**: datos, plan (objetivo, experiencia, qué entrena, lugares y días con lo que trabaja cada uno, equipo en
  casa, zonas a cuidar) y foto. **Ajustes**: unidad, recordatorios, control por voz, términos, privacidad y eliminar la
  cuenta.

**Pendientes**: las sesiones guiadas de otras disciplinas.

## 9. Datos y respaldo

- **Hecho**: todo se guarda en el teléfono y se respalda en la cuenta (sección 1). La sesión en curso también se
  respalda a cada cambio. Al cerrar sesión se sube lo que falte (la sesión en curso queda en pausa) y nada se borra del
  teléfono: si vuelve a entrar la misma cuenta, sigue todo igual; si entra otra, recién ahí se vacía. Si algo no se
  pudo respaldar, la app avisa antes. «Eliminar mi cuenta» en Ajustes borra
  el teléfono y el respaldo. La copia automática de Android está desactivada: los datos de salud solo se respaldan en la
  cuenta. «Exportar mis datos» (menú de Ajustes) arma un archivo JSON con todo y lo comparte con la app que elijas.
- **Dos teléfonos con la misma cuenta** (hecho): las sesiones, el agua, los controles, las comidas y la guía se suman.
  Lo demás (perfil, recordatorios, voz, preferencias y unidad) se junta campo por campo contra lo último que el teléfono
  vio en la cuenta: el que no cambió algo toma lo que cambió el otro, y el que lo cambió lo conserva y lo sube. Solo si
  los dos cambian el mismo campo gana el del teléfono que sincroniza. Antes, el último en sincronizar pisaba todo.
- **Pendiente** (decidido): pasos del sensor del teléfono, sin reloj. Suman a las calorías gastadas del día y sirven
  para el recordatorio de moverse. Pide el permiso de actividad física al activarlo.

## 10. Fases

| Fase | Estado |
|---|---|
| 1. **Base**: app aparte, primer ingreso, semana, gimnasio con rutinas armadas por la app, calorías gastadas | Hecha para gimnasio, casa y cardio. Falta el registro de otras disciplinas |
| 2. **Sesiones guiadas** de otras disciplinas | Pendiente |
| 3. **Salud**: calorías y proteína, comidas, semana de comidas, agua, pasos y balance | Hecha el agua; el resto pendiente |
| 4. **Recordatorios** | Hechos entrenamiento, comidas, agua y control; faltan moverse y semana sin cumplir |
| 5. **Mediciones y progreso** | Hecho (sección 5), sin gráficos |
| 6. **El coach de la app**: «No llegué» repetido, molestia repetida, semana de descarga y voz | Hecho salvo la semana de descarga |
| 7. **Respaldo y borrado de datos** | Hecho |

## 11. Preguntas abiertas

1. Semana de descarga en gimnasio: ¿sí, con la regla propuesta? (sección 4)
2. Baile entretenido: ¿sesión guiada con pasos descritos o solo registro hasta tener videos? (sección 3)
3. ¿La app sugiere un menú para la semana, o solo muestra lo que comió frente a su meta? (sección 6)
4. ¿En qué orden armamos las sesiones guiadas de las otras disciplinas? (sección 10, fase 2)
