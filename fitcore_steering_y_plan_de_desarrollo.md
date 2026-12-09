# Steering & Plan de Desarrollo — FITCORE

## 1. Propósito del Producto

FITCORE es una aplicación de entrenamiento físico, autorregulación de carga y seguimiento corporal diseñada para distintos entornos reales: gimnasio comercial, entrenamiento en casa con equipamiento parcial o peso corporal, y usuarios que inician desde cero o con sobrepeso.

Su objetivo principal es resolver la fricción diaria en el entrenamiento y evitar el abandono temprano mediante:

1. **Ejecución guiada por serie:** calentamiento contextual, cálculo de cargas, repeticiones o tiempo, respeto a topes físicos de equipamiento, ajuste dinámico según esfuerzo percibido y temporizador de descanso.

2. **Contexto fisiológico y logístico:** adaptación según experiencia (*Desde Cero* vs *Intermedio*), objetivo (*Ganar Masa Muscular*, *Recomposición Corporal*, *Definir / Bajar Grasa*), métricas corporales estimadas (peso, altura, porcentaje de grasa, masa magra, gasto calórico y proteína), estado previo a la sesión (ayuno, ingesta ligera, ingesta pesada o de alta densidad calórica, hidratación) y energía/molestias del día.

## 2. Reglas de Dominio y Principios de UX

* **Baja fricción en series:** las acciones principales durante una serie (registrar, ajustar carga/repeticiones, marcar esfuerzo o gestionar descanso) deben resolverse en uno o dos toques desde la vista activa.

* **Accesibilidad en gimnasio y manos sudadas:** controles táctiles grandes (mínimo `44x44 px` en botones de acción y ajuste), alto contraste (cumpliendo WCAG AA: `4.5:1` en texto normal, `3:1` en texto grande y componentes) y tipografía clara legible durante la sesión. El color nunca es la única señal: todo estado de feedback incluye etiqueta de texto.

* **Adaptación sin penalización:** los estados subóptimos (fatiga, sueño deficiente, digestión pesada, ingesta previa insuficiente o molestias articulares en hombro, rodilla o zona lumbar) deben ajustar volumen, intensidad, pausas o variantes de ejercicio de forma constructiva.

* **Bajo impacto para sobrepeso:** si el IMC es `>= 30` o el usuario lo indica en el onboarding, priorizar ejercicios de bajo impacto (sin saltos ni carrera), variantes con apoyo y progresión por adherencia antes que por carga.

* **Restricción por límite físico:** todo ejercicio o máquina con carga máxima definida (`maxWeight`) debe bloquear incrementos de peso por encima de ese tope y transicionar la progresión hacia repeticiones, control de ejecución, pausas o sustitución de movimiento.

* **Independencia de wearables:** el registro manual y las reglas internas deben funcionar de forma completa sin depender de relojes inteligentes ni APIs de salud externas; la sincronización con plataformas de salud del sistema operativo es opcional.

* **Lenguaje de producto limpio e idioma:** interfaz y lógica en español (`es-CL` / neutral claro), evitando ejemplos informales o coloquiales literales en etiquetas, mensajes o lógica de negocio; mantener terminología clara, consistente y orientada al usuario.

* **Seguridad y salud:** las estimaciones de composición corporal (% grasa, masa magra, gasto calórico y 1RM) son aproximadas y no constituyen consejo ni diagnóstico médico. Mostrar este aviso en el onboarding y junto a cada métrica estimada.

* **Unidades:** soportar kilogramos (`kg`) y libras (`lb`), con `kg` por defecto. Todas las cargas, `step` y `maxWeight` se almacenan internamente en `kg`; la conversión a `lb` (`1 kg = 2.20462 lb`) ocurre solo en la capa de presentación, mostrando `lb` con precisión de `0.5`. Los ajustes manuales usan el `step` del ejercicio en `kg` y `5 lb` en libras.

* **Privacidad de datos de salud:** los datos corporales, de ingesta y de entrenamiento son datos sensibles. Se almacenan localmente por defecto; cualquier envío a la nube requiere consentimiento explícito, debe permitir exportación y borrado completo de la cuenta, y cumplir la Ley 21.719 de protección de datos personales (Chile).

## 3. Reglas de Progresión y Cálculo

La valoración (`Liviano`, `Justo`, `Al límite`) se pide **una sola vez al terminar cada ejercicio** y es opcional. No modifica las series de la sesión en curso: ajusta la prescripción de la **siguiente sesión**. La referencia es la carga de la última serie completada y el menor número de repeticiones (o segundos) logrado.

### 3.1 Progresión por ejercicio (ejercicios con carga externa, `w > 0`)

* **`Liviano`, o todas las series completadas en el rango superior:** `+step` con repeticiones en el rango inferior. Si la carga ya está en `maxWeight`, se mantiene y suma `+2` repeticiones.

* **`Justo` o sin valoración (doble progresión automática):** si se completaron todas las series, mantiene la carga y suma `+1` repetición hasta el rango superior; al alcanzarlo aplica la regla anterior. Si quedaron series sin completar, mantiene carga y repeticiones logradas.

* **`Al límite`:** `-step` (sin bajar del mínimo del equipamiento) con repeticiones en el rango inferior.

### 3.2 Progresión por ejercicio (peso corporal, `w = 0`, o por tiempo)

* **`Liviano`:** `+2` repeticiones (o `+10s`).

* **`Justo` o sin valoración:** con todas las series completadas suma `+1` repetición (o `+5s`); si no, mantiene lo logrado.

* **`Al límite`:** `-2` repeticiones (o `-10s`), sin bajar del rango inferior.

### 3.3 Semana de Descarga (deload)

* Se activa al cumplirse cualquiera de estas condiciones:
  * 5 semanas de entrenamiento continuo desde la última descarga.
  * 3 sesiones consecutivas en las que la mayoría de las series registra `Pesado`.
  * 3 sesiones consecutivas iniciadas con energía `Baja`.
* Durante la descarga se reduce el volumen total en ~30% (1 serie menos por ejercicio) y la carga de trabajo en ~10% para favorecer recuperación articular y del sistema nervioso.

### 3.4 1RM Estimado (fórmula de Epley)

* Para ejercicios de fuerza con carga externa (`w > 0`) y repeticiones (`1 <= r <= 12`), calcular el máximo estimado como:

  $$\text{1RM}_{\text{est}} = w \cdot \left(1 + \frac{r}{30}\right)$$

  (si `r === 1`, $\text{1RM}_{\text{est}} = w$). Las series con `r > 12` no se usan para calcular `1RM` ni PRs de `1RM`.

### 3.5 Métricas Corporales y Nutrición

* **IMC:** $\text{IMC} = \dfrac{\text{peso (kg)}}{\text{altura (m)}^2}$.

* **Masa grasa y masa magra:** si el usuario informa `% grasa`, $\text{masa grasa} = \text{peso} \cdot \frac{\%\text{grasa}}{100}$ y $\text{masa magra} = \text{peso} - \text{masa grasa}$.

* **Gasto basal (TMB):**
  * Con `% grasa` informado — Katch-McArdle: $\text{TMB} = 370 + 21.6 \cdot \text{masa magra (kg)}$.
  * Sin `% grasa` — Mifflin-St Jeor: $\text{TMB} = 10 \cdot \text{peso (kg)} + 6.25 \cdot \text{altura (cm)} - 5 \cdot \text{edad} + s$, con $s = +5$ (hombre) o $s = -161$ (mujer).

* **Gasto diario (TDEE):** $\text{TDEE} = \text{TMB} \cdot f$, con factor de actividad según días de entrenamiento por semana: `0` → `1.2`, `1–2` → `1.375`, `3–5` → `1.55`, `6–7` → `1.725`.

* **Meta calórica por objetivo:** *Ganar Masa Muscular* `TDEE × 1.10`, *Recomposición Corporal* `TDEE × 1.00`, *Definir / Bajar Grasa* `TDEE × 0.80`.

* **Meta proteica diaria:** *Ganar Masa Muscular* `1.8 g/kg`, *Recomposición Corporal* `2.0 g/kg`, *Definir / Bajar Grasa* `2.2 g/kg`. Si el IMC es `>= 30`, calcular sobre la masa magra (si existe `% grasa`) con `2.5 g/kg`, o sobre el peso correspondiente a IMC `25` para la altura del usuario.

* **Calorías de la sesión:** $\text{kcal} = \text{MET} \cdot \text{peso (kg)} \cdot \text{horas}$, con `MET = 3.5` para energía `Baja`/`Media` y `MET = 5.0` para energía `Alta`.

## 4. Alcance Funcional

### 4.1 Sesión Activa (`Hoy`)

* **Calentamiento guiado opcional:** bloque breve previo al trabajo principal con movilidad articular y series de aproximación progresiva (adaptado a *Desde Cero* y molestias en hombro, rodilla o zona lumbar).

* **Una pantalla por ejercicio** con imagen, última marca y tabla de series prellenada con la prescripción del día (columnas: serie, anterior, carga, repeticiones/segundos, ✓). Marcar ✓ registra la serie e inicia el descanso; carga y repeticiones se editan directamente en la tabla, con bloqueo en `maxWeight`.

* **Avance automático:** al completar la última serie de un ejercicio la app pasa sola al siguiente pendiente y ofrece una valoración opcional en línea (`Liviano`, `Justo`, `Al límite`) que desaparece al registrar otra serie.

* **Rotación automática de rutinas** (A/B/C de cuerpo completo): cada sesión nueva usa la rutina siguiente a la última registrada.

* **Estética oscura con un único acento naranja `#FF6B00`**: sin colores de semáforo; el estado se comunica con el acento, texto y valores.

* Cronómetro de descanso en barra inferior con anillo de progreso y controles `-15s`, `+15s` y `Saltar`.

* Selectores rápidos de energía (`Baja`, `Media`, `Alta`), molestias (`Ninguna`, `Hombro`, `Rodilla`, `Lumbar`), estado de ingesta previa (`En ayunas`, `Ligera`, `Ingesta pesada`) e hidratación (`+250 ml`, `+500 ml`).

* Posibilidad de sustituir un ejercicio desde el catálogo o agregar ejercicios complementarios a la sesión en curso.

* Resumen al finalizar la sesión con series completadas, volumen acumulado, calorías estimadas y proyección de la siguiente sesión.

### 4.2 Biblioteca de Ejercicios

* Catálogo estructurado de ejercicios con: `id`, nombre, grupo muscular principal, grupo secundario, equipamiento requerido, tipo de medición (`carga`, `repeticiones`, `tiempo`), incremento (`step`, en `kg`), tope físico opcional (`maxWeight`, en `kg`), nivel de impacto (`bajo`, `alto`), contraindicaciones/molestias (`hombro`, `rodilla`, `lumbar`), variantes asistidas y más exigentes, sustituciones recomendadas y pauta de calentamiento.

### 4.3 Onboarding, Retención y Progreso (`Rutina` y `Progreso`)

* **Onboarding inicial:** flujo breve para configurar nivel (*Desde Cero* vs *Intermedio*), objetivo (*Ganar Masa Muscular*, *Recomposición Corporal*, *Definir / Bajar Grasa*), datos corporales (sexo, edad, peso, altura, % grasa estimado opcional), unidad (`kg`/`lb`), días por semana, equipamiento disponible, aviso de estimaciones no médicas y consentimiento de tratamiento de datos.

* **Retención y adherencia:** racha de constancia, calendario semanal visual y recordatorios configurables de entrenamiento/hidratación, con reprogramación sin culpa ante días omitidos.

* **Gráficos de progreso y PRs:** visualización de evolución de peso corporal, volumen de entrenamiento por sesión/semana y récords personales (mayor carga, más repeticiones o mejor `1RM` estimado por ejercicio).

* **Nutrición y métricas corporales:** cálculo estimado de masa grasa, masa magra, IMC, requerimiento calórico diario según objetivo, meta proteica diaria, calorías estimadas quemadas en la sesión y registro rápido de ingesta calórica/proteica, según las fórmulas de la sección 3.5.

## 5. Plan de Desarrollo por Fases

### Fase 1: Núcleo de Sesión, Persistencia Offline y Autorregulación de Carga

* Configurar el stack definido en la sección 6 y las estructuras de datos para perfil, sesión, ejercicios, series, `maxWeight`, `step`, descansos, feedback y progreso.

* Implementar persistencia local inmediata (*offline-first*) desde el primer día para que entrenamientos, ajustes y configuraciones funcionen sin conexión y sobrevivan a recargas.

* Implementar inicio (semana, sesión de hoy, racha y progreso de fuerza), pantalla de ejercicio con tabla de series, valoración por ejercicio, progresión entre sesiones (secciones 3.1 y 3.2), cronómetro de descanso y pantalla de sesión completada.

* **Criterio de salida:** completar una sesión sin conexión a internet con ajuste dinámico de cargas, respeto estricto a `maxWeight` y guardado local verificado tras recargar.

### Fase 2: Biblioteca de Ejercicios, Equipamiento, Nivel Inicial y Sustitución por Molestias

* Implementar la biblioteca de ejercicios con grupos musculares, equipamiento, tipo de medición, impacto, contraindicaciones, variantes, sustituciones y `maxWeight`.

* Implementar presets de rutina por equipamiento y regeneración/adaptación de la sesión al cambiar el equipo disponible o unidades (`kg`/`lb`).

* Incorporar el modo *Desde Cero* (menor carga inicial, rangos moderados, descansos más amplios y enfoque en adherencia), el modo de bajo impacto y reglas de sustitución para molestias en hombro, rodilla o zona lumbar.

* **Criterio de salida:** los cambios de equipamiento, unidad, nivel o molestia modifican de forma coherente la lista de ejercicios, sustituciones, cargas y tiempos de descanso.

### Fase 3: Onboarding, Nutrición, Hidratación, Retención y Progreso

* Implementar el flujo de onboarding inicial, cálculos de composición corporal estimada (con aviso de estimación aproximada y no consejo médico), metas calóricas/proteicas, gasto calórico de sesión y registro rápido de calorías, proteína y agua.

* Conectar los estados previos a la sesión (*En ayunas*, *Ligera*, *Ingesta pesada*) con ajustes de intensidad/pausas y orientación práctica.

* Incorporar racha, calendario semanal, recordatorios, detección de descarga (sección 3.3) y gráficos de progreso de peso corporal, volumen y récords personales (`1RM` estimado y marcas).

* **Criterio de salida:** los indicadores de nutrición, hidratación, retención, gráficos y PRs reflejan en tiempo real los registros del usuario.

### Fase 4: Respaldo en Cuenta e Integraciones Opcionales

* Añadir exportación/importación de datos y sincronización opcional con cuenta en la nube, con consentimiento explícito, borrado completo de cuenta y cumplimiento de la Ley 21.719.

* Integrar de forma opcional conectores con plataformas de salud del dispositivo manteniendo siempre la vía manual y el modo offline como base funcional.

* **Criterio de salida:** un usuario puede respaldar y restaurar su historial en otro dispositivo sin perder rutinas, marcas ni registros, y puede eliminar todos sus datos de la nube.

## 6. Directrices Técnicas para Kiro

* **Plataforma y stack:** **PWA** con **React + TypeScript**, persistencia local en **IndexedDB** y *service worker* para funcionamiento offline. La lógica de dominio se implementa en TypeScript puro, sin dependencias de UI ni del navegador, para reutilizarla en una futura app **React Native**.

* **Sistema de diseño (oscuro + naranja):** fondo principal `#0D0D0D`, superficies/tarjetas `#1A1A1A`, acento principal `#FF6B00` solo para acciones primarias, textos sobre fondo oscuro en blanco `#FFFFFF` y gris claro `#D4D4D8`. Sobre botones de color (`#FF6B00`, `#22C55E`, `#D4D4D8`, `#EF4444`) usar siempre texto `#0D0D0D`; el texto blanco sobre estos colores no cumple WCAG AA.

* **Arquitectura modular y estable:** separar la lógica de dominio (progresión, `1RM`, `deload`, `maxWeight`, conversión de unidades, adaptaciones por estado/ingesta y métricas corporales) de la capa de presentación, manteniendo el código modular, tipado y sin dependencias innecesarias.
