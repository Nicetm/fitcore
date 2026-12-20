# FitCoach: la app es tu coach

Documento de trabajo. Se revisa por partes antes de programar nada. Lo marcado **[DECIDIR]** espera tu respuesta; lo
marcado **[PROPUESTA]** es lo que yo recomiendo y se puede cambiar.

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

**Sin servicios externos.** No tiene cuenta, servidor, coach humano ni pagos. Todo se calcula y se guarda en el
teléfono, y funciona sin internet.

| Hoy en FitCore (gimnasio) | En FitCoach |
|---|---|
| Entrar con RUT y clave | No hay cuenta: se abre y se usa |
| El coach arma el plan en la web | Lo arma la app |
| Membresía, renovación, pagos (Flow) | No existen |
| Avisos del coach (Firebase) | Recordatorios locales del propio teléfono |
| Escribir al coach (WhatsApp) | No existe |
| Envío de entrenamientos al gimnasio | Se quedan en el teléfono |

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
actividades físicas), el peso y la duración: `kcal = MET × peso (kg) × horas`.

## 4. Gimnasio: cómo arma y ajusta las rutinas

Basado en la primera versión de la app (commit `282780c`), que ya lo hacía:

- **Tipo de rutina según días de gimnasio**
  - 1 a 3 días: cuerpo completo A, B y C, rotando.
  - 4 días: torso y pierna.
  - 5 a 7 días: empuje, tirón y pierna.
- **Cada rutina es una lista de patrones** (sentadilla, bisagra, empuje, tirón, core…). Para cada uno la app elige un
  ejercicio del catálogo que se pueda hacer con el equipo del lugar, que no exija una zona a cuidar y que calce con la
  experiencia.
- **Duración y objetivo** ajustan la cantidad de ejercicios, el rango de repeticiones y los descansos.
- **Después de cada sesión**: la misma progresión de hoy (valoración, «No llegué» con lo que hizo en cada serie,
  molestias, energía baja, reemplazos).
- **Lo que hoy decide el coach**:
  - «No llegué» 2 sesiones seguidas en un ejercicio → ofrece una variante más fácil.
  - Molestia repetida en una zona → recomienda consultar y ofrece agregarla a zonas a cuidar.
  - **[DECIDIR]** Semana de descarga (ver la explicación abajo).

**Qué es la semana de descarga**: después de varias semanas subiendo cargas, el cuerpo acumula cansancio y el avance se
frena. Una semana de descarga es una semana más suave a propósito: la misma rutina, pero con una serie menos por
ejercicio y un poco menos de peso (alrededor de 10 %). Sirve para recuperarse y volver a progresar la semana
siguiente, y baja el riesgo de lesión. **[PROPUESTA]** La app la propone cada 6 semanas, o antes si en 3 sesiones
seguidas marcó casi todo «Al fallo» o llegó con energía baja. El usuario puede aceptarla o saltarla.

## 5. Mediciones y resultados

- **Control periódico**: **decidido**, cada 4 semanas la app pide un control corto: peso obligatorio; cintura,
  cadera, pecho, brazo, muslo y % de grasa opcionales; y una foto opcional que no sale del teléfono. Al terminar,
  pregunta si cambió el objetivo o los días y rearma la semana.
- **Resultados**:
  - evolución del peso y las medidas;
  - en gimnasio, mejor marca por ejercicio y kilos por semana;
  - actividad por disciplina: sesiones, horas y calorías por semana y por mes;
  - racha de semanas cumplidas.

## 6. Salud del día a día

- **Calorías que gasta**: la suma de lo que gasta su cuerpo en reposo (fórmula Mifflin-St Jeor, con peso, altura, edad
  y sexo) más lo que gastó en sus actividades del día.
- **Meta de calorías y proteína** según el objetivo (por ejemplo, bajar grasa: un 20 % menos de lo que gasta). Va
  siempre con el aviso de que es una estimación.
- **Agua**: meta diaria según su peso (unos 35 ml por kg) y registro con botones rápidos (+250 ml, +500 ml).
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

Notificaciones del propio teléfono, que no necesitan servidor ni internet:

- **Entrenamiento**: el día y la hora que eligió para cada disciplina («Hoy toca Torso a las 19:00», «Hoy tienes
  pilates»).
- **Moverse**: si lleva mucho rato sin actividad en su horario de trabajo (por ejemplo, cada 90 minutos entre las 9 y
  las 18).
- **Agua**: unas veces al día si va bajo la meta.
- **Control periódico**: cuando le toca medirse.
- **Semana sin cumplir**: un aviso amable, sin culpa, para reprogramar.

Cada uno se activa y desactiva en Perfil.

## 8. Pantallas

- **Hoy**: qué toca hoy (rutina de gimnasio o sesión de otra disciplina), registrar una actividad, pasos, agua y
  calorías del día, racha.
- **Entrenar**: en gimnasio, las mismas pantallas de hoy (serie, descanso, valoración y resumen); en las otras
  disciplinas, la sesión guiada con su temporizador.
- **Salud**: comidas del día con su buscador de alimentos, semana de comidas, agua y balance.
- **Progreso**: mediciones, resultados por disciplina y marcas de gimnasio.
- **Perfil**: datos, objetivo, deportes y días, equipo en casa, zonas a cuidar, recordatorios, unidad, respaldo y
  borrar datos.

## 9. Datos y respaldo

- **Todo en el teléfono.** Si borra la app o cambia de teléfono, pierde lo guardado.
- **[PROPUESTA]** «Guardar respaldo» crea un archivo que el usuario guarda donde quiera, y «Restaurar respaldo» lo
  carga en otro teléfono.
- **Borrar mis datos** desde Perfil.
- **Pasos y actividad**: **decidido**, por ahora del mismo teléfono (su sensor de pasos), sin reloj. Suman a las
  calorías gastadas del día y sirven para el recordatorio de moverse. Pide el permiso de actividad física al activarlo.

## 10. Fases

1. **Base de FitCoach**: app aparte, primer ingreso, deportes y semana, gimnasio con rutinas armadas por la app,
   registro de todas las disciplinas y calorías gastadas.
   *Prueba*: con distintas respuestas la semana y las rutinas cambian de forma coherente, y todo funciona sin internet.
2. **Sesiones guiadas** de las otras disciplinas, una a la vez, cada una con su catálogo de ejercicios.
3. **Salud**: calorías y proteína, comidas con lista de alimentos, semana de comidas, agua, pasos y balance.
4. **Recordatorios**.
5. **Mediciones y progreso**.
6. **El coach de la app**: «No llegué» repetido, molestia repetida y semana de descarga.
7. **Respaldo y borrado de datos**.

## 11. Preguntas abiertas

1. Semana de descarga en gimnasio: ¿sí, con la regla propuesta? (sección 4)
2. Baile entretenido: ¿sesión guiada con pasos descritos o solo registro hasta tener videos? (sección 3)
3. ¿La app sugiere un menú para la semana, o solo muestra lo que comió frente a su meta? (sección 6)
4. ¿En qué orden armamos las sesiones guiadas de las otras disciplinas? (sección 10, fase 2)
