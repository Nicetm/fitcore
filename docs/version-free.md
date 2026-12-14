# FitCore Free: la app es tu coach

Documento de trabajo. Se revisa por partes antes de programar nada. Lo marcado **[DECIDIR]** espera tu respuesta; lo
marcado **[PROPUESTA]** es lo que yo recomiendo y se puede cambiar.

## 1. Qué es y en qué se diferencia

Hoy FitCore es la app de los alumnos de un gimnasio: el coach arma el plan en la web, el gimnasio cobra la membresía y
la app ejecuta lo que el coach definió. Para funcionar necesita estos servicios:

| Servicio | Para qué lo usa hoy | En la versión free |
|---|---|---|
| Supabase (base de datos y login) | Entrar con RUT, descargar el plan, evaluación, membresía, enviar entrenamientos, avisos | No existe: todo queda en el teléfono |
| Coach del gimnasio (web) | Arma y ajusta el plan, evalúa, revisa «No llegué» y molestias | Lo hace la app |
| Flow | Pagar la membresía en línea | No existe |
| Firebase | Notificaciones «tu coach actualizó tu plan» | No existe |
| WhatsApp | Escribirle al coach | No existe |

La versión free es la misma experiencia de entrenamiento (inicio, rutina del día, series, descanso, valoración,
progresión, molestias, reemplazos, historial), pero **sin cuenta, sin internet y sin coach humano**: la app arma el
plan, lo ajusta y responde a lo que el usuario le cuenta.

## 2. Decisiones de base

1. **[DECIDIR] ¿Una app o dos?**
   - **A. Dos apps** en la tienda (por ejemplo «FitCore» y «FitCore Free»), desde el mismo código. Cada una tiene su
     nombre, ícono e identificador. La free nunca pide RUT ni muestra nada del gimnasio.
   - **B. Una app con dos modos**: al abrirla elige «Soy alumno de un gimnasio» o «Entrenar por mi cuenta».
   - **[PROPUESTA] A.** El alumno del gimnasio y el usuario free no se mezclan, y la app del gimnasio no tiene que
     explicar un modo que no le sirve.
2. **[DECIDIR] ¿Es gratis para siempre o es la puerta a algo pagado?** (por ejemplo, pasar después a un gimnasio
   FitCore o a un plan con coach). Cambia si conviene dejar preparado el paso de la free a la del gimnasio.
3. **Datos solo en el teléfono.** Si el usuario borra la app o cambia de teléfono, pierde su historial.
   **[PROPUESTA]** Respaldo manual: «Guardar respaldo» crea un archivo y «Restaurar respaldo» lo carga, sin servidor.

## 3. Primer ingreso: la app conoce al usuario

**[PROPUESTA]** Preguntas cortas, una por pantalla, con «Paso N de M» y todas con respuesta por defecto:

1. **Objetivo**: ganar músculo, bajar grasa, recomposición, fuerza o salud (los mismos de la evaluación del coach).
2. **Experiencia**: desde cero, menos de un año, más de un año. Define cargas iniciales y descansos.
3. **Días por semana** (1 a 7) y **duración de la sesión** (30, 45, 60 o 90 min).
4. **Qué días entrena** (Lu a Do), para que la app arme la semana igual que hoy lo hace el coach.
5. **Dónde entrena**: gimnasio, casa o ambos.
6. **Equipo en casa** (si entrena en casa): la misma lista que hoy marca el alumno en Perfil.
7. **Zonas a cuidar**: hombro, rodilla, lumbar, etc. La app nunca propone ejercicios que las exijan.
8. **Aviso de salud**: las cargas y estimaciones son orientativas, no son consejo médico; ante dolor, consultar a un
   profesional.

**[DECIDIR]** ¿Pedimos además peso, altura, edad y sexo? Sirven para seguir el progreso corporal y, si se quiere,
estimar calorías y proteína (estaba en la primera versión de la app). Si no, el primer ingreso es más corto.

## 4. Cómo arma el plan «tu coach»

**[PROPUESTA]**, basada en la primera versión de la app (commit `282780c`), que ya lo hacía:

- **Tipo de rutina según días por semana**
  - 1 a 3 días: cuerpo completo A, B y C, rotando.
  - 4 días: torso y pierna.
  - 5 a 7 días: empuje, tirón y pierna.
- **Cada rutina es una lista de patrones de movimiento** (sentadilla, bisagra, empuje horizontal, tirón vertical,
  core, etc.). Para cada patrón la app elige un ejercicio del catálogo que:
  - se pueda hacer con el equipo del lugar (gimnasio: todo; casa: lo marcado);
  - no exija una zona a cuidar;
  - calce con la experiencia (nada técnico para quien parte desde cero).
- **Duración**: con menos minutos se usan los primeros patrones de la lista; con más, se agregan.
- **Objetivo**: bajar grasa suma repeticiones y acorta descansos; fuerza usa rangos bajos y descansos largos.
- **Carga inicial**: la que el catálogo indica según experiencia (hoy existe `startKg` por nivel).
- **Días**: las rutinas se reparten en los días que eligió; si no eligió, rotan como antes.

El resultado es el mismo tipo de plan que hoy arma el coach (rutinas con días, ejercicios, series, rango de
repeticiones, descanso y carga inicial), así que **toda la ejecución actual se reutiliza sin cambios**.

## 5. Cómo lo ajusta con el tiempo

Lo que hoy ya hace la app sin el coach se mantiene igual:

- **Progresión** sesión a sesión según la valoración (Muy fácil, Fácil, Justo, Al fallo, No llegué) y lo que hizo en
  cada serie.
- **Molestias del día**: leve baja la carga; fuerte cambia el ejercicio por otro que no use esa zona.
- **Energía baja**: una serie menos y menos peso ese día.
- **Saltar un ejercicio** hoy.

Lo que hoy hace el coach y pasa a hacer la app:

| Hoy lo hace el coach | En la free |
|---|---|
| Cambiar el plan | El usuario edita sus respuestas en Perfil y la app vuelve a armar el plan (conserva la progresión de los ejercicios que se mantienen) |
| Marcar zonas a cuidar | El usuario las marca y desmarca en Perfil |
| Revisar «No llegué» | **[PROPUESTA]** Si marca «No llegué» en el mismo ejercicio 2 sesiones seguidas, la app le ofrece cambiarlo por una variante más fácil |
| Molestia que se repite | Ya existe: tras 3 sesiones con molestia en la misma zona, la app recomienda consultar a un profesional; **[PROPUESTA]** además ofrece agregarla a zonas a cuidar |
| Reevaluar | **[DECIDIR]** ¿Cada cierto tiempo (por ejemplo cada 6 semanas) la app pide un control corto (peso y medidas opcionales, objetivo, días) y rearma el plan? |
| Semana de descarga | **[DECIDIR]** ¿La app propone una semana más suave cada 5 o 6 semanas, o tras varias sesiones seguidas «Al fallo» o con energía baja? |

## 6. Pantallas

- **Inicio**: igual que hoy (semana, rutina de hoy, Gimnasio/Casa, racha, días y kilos de la semana).
- **Entrenamiento y resumen**: iguales que hoy.
- **Perfil** (cambia):
  - **Mi plan**: objetivo, experiencia, días, duración, lugar; «Editar» vuelve a las preguntas y rearma el plan.
  - **Equipo en casa** y **Zonas a cuidar**: el usuario los edita directo.
  - **Unidad** (kg/lb) y «Preguntar ¿Cómo llegas hoy?»: iguales.
  - **Respaldo**: guardar y restaurar.
  - **Borrar mis datos**.
- **No existen**: ingreso con RUT, clave, membresía y renovación, tu coach, acompañamiento, avisos al coach,
  notificaciones push, envío de entrenamientos.
- **[DECIDIR] Progreso**: ¿una pantalla con la evolución por ejercicio (mejor marca, volumen por semana) y del peso
  corporal si lo registra? Hoy el alumno no la tiene; el coach ve el historial en la web.

## 7. Cómo se construye

- **Mismo código, dos variantes de la app.** Se comparte todo lo de entrenamiento (`domain/*`, pantallas de inicio,
  entrenamiento y resumen, catálogo de ejercicios). Cambia solo la capa que hoy habla con Supabase:
  - `account/*` (login, plan, membresía, coach, avisos, pagos, envío de sesiones) → en la free se reemplaza por un
    perfil local y el **generador de plan** (sección 4).
  - `setup.ts` hoy descarga el plan del coach; en la free lo genera en el teléfono con el mismo formato
    (`TrainingSetup`), así que el resto de la app no se entera.
- **Datos en el teléfono**: el historial y la sesión en curso ya se guardan localmente; se agrega el perfil y el plan
  generado.
- **Sin permisos de internet** en la free, para que quede claro que no envía nada.

## 8. Fases

1. **Perfil y generador de plan**: preguntas del primer ingreso, armado del plan y Perfil editable. La app free ya se
   puede usar de punta a punta. *Prueba*: con distintas respuestas el plan cambia de forma coherente (días, equipo,
   zonas, experiencia) y se entrena sin internet.
2. **El coach de la app**: reglas de la sección 5 (No llegué repetido, molestia repetida, reevaluación, descarga).
3. **Respaldo y borrado de datos**.
4. **Progreso** (si se decide en la sección 6).

## 9. Preguntas abiertas (resumen)

1. ¿Una app o dos? (sección 2)
2. ¿Gratis para siempre o puerta a algo pagado? (sección 2)
3. ¿Pedimos peso, altura, edad y sexo? (sección 3)
4. ¿Reevaluación cada cierto tiempo? (sección 5)
5. ¿Semana de descarga? (sección 5)
6. ¿Pantalla de progreso? (sección 6)
