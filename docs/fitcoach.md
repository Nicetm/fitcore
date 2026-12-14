# FitCoach: la app es tu coach

Documento de trabajo. Se revisa por partes antes de programar nada. Lo marcado **[DECIDIR]** espera tu respuesta; lo
marcado **[PROPUESTA]** es lo que yo recomiendo y se puede cambiar.

## 1. Qué es

Una app aparte de la del gimnasio, para quien entrena por su cuenta en una o varias disciplinas. **La app es el coach**:
arma lo que toca cada día, recuerda moverse, mide el avance cada cierto tiempo y lleva la salud del día a día
(calorías, comida, agua).

El usuario:

1. **Elige qué deportes hace**: gimnasio, pilates, crossfit, ciclismo, aerobox, baile entretenido.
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

**Pilates, crossfit, ciclismo, aerobox y baile entretenido**: **[DECIDIR]** qué hace la app en cada una:

- **A. Solo registro**: el usuario anota que lo hizo (duración, intensidad y, en ciclismo, distancia). La app lo cuenta
  en la semana, calcula las calorías gastadas y le recuerda los días que le tocan.
- **B. Registro + sesión guiada**: además, la app propone qué hacer (por ejemplo, una secuencia de pilates en casa o un
  entrenamiento de crossfit con tiempos) con su temporizador.
- **[PROPUESTA] A para empezar.** Pilates, aerobox, baile y crossfit suelen hacerse en clases con un instructor, donde
  la app no decide qué se hace. Lo que aporta es llevar la cuenta, las calorías y los recordatorios. Si después quieres
  sesiones guiadas, se agregan de a una disciplina (por ejemplo, pilates en casa primero).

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
  - **[DECIDIR]** Semana de descarga: ¿una semana más suave cada 5 o 6 semanas, o tras varias sesiones seguidas «Al
    fallo» o con energía baja?

## 5. Mediciones y resultados

- **Control periódico**: **[PROPUESTA]** cada 4 semanas la app pide un control corto: peso obligatorio; cintura,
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
- **Comida y dieta semanal**: **[DECIDIR]** cómo se anota lo que come:
  - **A. Anotar calorías y proteína a mano** por comida (desayuno, almuerzo, once, cena, colaciones). Es simple y no
    necesita datos externos.
  - **B. Lista de alimentos incluida en la app** (por ejemplo, 300 a 500 alimentos comunes en Chile con sus
    calorías), para elegir alimento y porción. Es más cómodo, pero la app pesa más y hay que armar y mantener esa lista.
  - **C. A, y además una dieta semanal sugerida**: la app arma un menú tipo para la semana según la meta de calorías.
    Esto ya es asesoría nutricional y requiere más cuidado con el aviso de salud.
  - **[PROPUESTA] A para empezar**, con un «menú de la semana» donde el usuario planifica sus propias comidas y ve si
    calza con su meta. B y C quedan para una segunda etapa.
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

- **Hoy**: qué toca hoy (rutina de gimnasio o clase de otra disciplina), registrar una actividad, agua y calorías del
  día, racha.
- **Entrenar** (gimnasio): las mismas pantallas de hoy (serie, descanso, valoración y resumen).
- **Salud**: comidas del día, menú de la semana, agua y balance.
- **Progreso**: mediciones, resultados por disciplina y marcas de gimnasio.
- **Perfil**: datos, objetivo, deportes y días, equipo en casa, zonas a cuidar, recordatorios, unidad, respaldo y
  borrar datos.

## 9. Datos y respaldo

- **Todo en el teléfono.** Si borra la app o cambia de teléfono, pierde lo guardado.
- **[PROPUESTA]** «Guardar respaldo» crea un archivo que el usuario guarda donde quiera, y «Restaurar respaldo» lo
  carga en otro teléfono.
- **Borrar mis datos** desde Perfil.
- **[DECIDIR]** ¿Leer pasos y actividad del reloj o del teléfono (Health Connect en Android)? No es un servidor
  externo, pero agrega permisos. Propongo dejarlo para después.

## 10. Fases

1. **Base de FitCoach**: app aparte, primer ingreso, deportes y semana, gimnasio con rutinas armadas por la app,
   registro de las otras disciplinas y calorías gastadas.
   *Prueba*: con distintas respuestas la semana y las rutinas cambian de forma coherente, y todo funciona sin internet.
2. **Salud**: calorías y proteína, comidas, menú de la semana, agua y balance.
3. **Recordatorios**.
4. **Mediciones y progreso**.
5. **El coach de la app**: «No llegué» repetido, molestia repetida y semana de descarga.
6. **Respaldo y borrado de datos**.

## 11. Preguntas abiertas

1. En pilates, crossfit, ciclismo, aerobox y baile: ¿solo registro o también sesiones guiadas? (sección 3)
2. Semana de descarga en gimnasio: ¿sí o no, y con qué regla? (sección 4)
3. Control periódico cada 4 semanas: ¿te parece? (sección 5)
4. Comida: ¿anotar a mano, lista de alimentos o menú sugerido? (sección 6)
5. ¿Leer pasos y actividad del reloj o del teléfono? (sección 9)
