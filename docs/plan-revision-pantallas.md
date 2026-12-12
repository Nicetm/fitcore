# Revisión de pantallas y plan de trabajo

Revisión de la web pantalla por pantalla y rol por rol (admin, recepción, trainer), con capturas a 1280 px
sobre la base demo. A cada bloque se le hicieron cinco preguntas: **quién lo llena, para qué sirve, dónde se
usa después, si el nombre lo dice y si choca con otra pantalla**.

**Fuera de esta revisión:** la app del cliente (`fitcore-app`). Queda como paso 6 del plan.

---

## 1. Problemas encontrados

Prioridad: **A** = confunde o da un dato equivocado · **B** = se entiende pero se ve mal o sobra · **C** = detalle.

### Evaluación (trainer)

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| E1 | A | «Para armar su rutina» no dice qué es ni quién lo llena. Parece algo que eligió el alumno. | Título «Disponibilidad y equipo en casa», con una línea que diga que lo anota el trainer en la entrevista. |
| E2 | A | «Días por semana» no se conecta con el plan: el plan puede tener 5 días aunque la evaluación diga 3, sin aviso. | En el editor del plan, aviso: «La evaluación dice 3 días; el plan tiene 5». |
| E3 | A | «Horarios habituales» es texto libre que no usa nada (solo se muestra en la ficha). | Quitarlo, o reemplazarlo por días de la semana marcables que sí usa el plan. **Decisión de Pablo.** |
| E4 | B | Después de guardar no queda claro el paso siguiente (armar el plan, que está en otra pantalla). | Al guardar, ofrecer «Armar plan gimnasio / casa». |
| E5 | B | «Equipo en casa» no dice para qué sirve. | Agregar «el plan casa solo propone ejercicios con este equipo». |

### Editor del plan (trainer)

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| P1 | A | Los días son «L M M J V S D»: hay dos «M» y no se sabe cuál es martes y cuál miércoles. | «Lu Ma Mi Ju Vi Sá Do». |
| P2 | A | «Carga inicial (kg)» no explica que es la carga con que parte la app y que después la ajusta sola. | Mensaje de ayuda en el encabezado de la columna. |
| P3 | B | El botón «Guardado» desactivado se ve naranjo apagado, parecido a uno activo. | Estado gris con un ✓ «Sin cambios». |
| P4 | B | El subtítulo explica en dos líneas largas cómo usar la pantalla. | Pasarlo a una línea corta y al mensaje de los días. |
| P5 | C | No muestra las zonas a cuidar si no hay ninguna (correcto), pero tampoco recuerda el objetivo. | Mostrar «Objetivo: Ganar músculo · 3 días» bajo el título. |

### Ficha del cliente

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| F1 | A | El trainer puede editar los datos personales del cliente (RUT, correo, teléfono). Recepción, que atiende al cliente, no puede. | Que los editen Recepción y el admin; el trainer solo los ve. **Decisión de Pablo.** |
| F2 | B | «actualizado el 13-11-2026» usa otro formato de fecha que el resto («13 nov 2026»). | Mismo formato en todo. |
| F3 | B | «Consentimiento de datos de salud: 2 ago 2026» no se entiende. | «Autorizó el uso de datos de salud el 2 ago 2026». |
| F4 | C | El historial de evaluaciones queda plegado y no se nota que existe. | Mostrar «Ver 2 evaluaciones anteriores» como botón. |

### Mi perfil (todos)

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| M1 | A | Al admin le dice «Para cambiar el correo, pídeselo al administrador», pero él es el administrador. | Al admin: «Cámbialo en Personal». |
| M2 | B | Las dos tarjetas dejan media pantalla vacía. | Mis datos y Cambiar clave en dos columnas que llenen el ancho. |
| M3 | B | Disponibilidad del trainer: la explicación dice que los clientes eligen horario «al renovar desde la app»; ahora también se elige en la inscripción y en la caja. | Actualizar el texto. |
| M4 | C | En la grilla, «Disponible» y «Con alumno» son dos naranjos que casi no se distinguen. | Disponible con borde y Con alumno lleno con el nombre del alumno al pasar el mouse. |

### Configuración (admin)

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| C1 | A | El texto dice que los precios «completan el monto al registrar un pago»; ese flujo ya no existe (todo se cobra en la caja). | «Son los que cobra la caja y los que ve el cliente en la app». |
| C2 | B | «Mensual · actual $35.000» sobre un campo que dice 35000: el dato se repite y el campo no tiene formato de plata. | Campo con formato $35.000 y sin el «actual». |
| C3 | B | No hay plan trimestral, que un cliente pidió en los casos de prueba. | **Decisión de Pablo.** |

### Inicio

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| I1 | A | Las cifras del admin (cobrado hoy y mes, vigentes) no comparan con nada. | Renovación del mes, activos con tendencia y cobrado contra el mes anterior. **Decisión de Pablo.** |
| I2 | B | «Por vencer» muestra clientes que ya avisaron que renuevan. | Excluir a quien tiene una solicitud abierta. |
| I3 | C | Panel «Membresías» en el inicio del trainer: es información de recepción. | Dejarlo solo si a Pablo le sirve que el trainer lo vea. |

### Ventas, Ingresos y Personal (admin)

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| V1 | B | Los títulos «Cuadres de caja», «Ventas» y «Por forma de pago» quedan fuera de las tarjetas. | Como título dentro de cada tarjeta. |
| V2 | C | Código de Ventas, Productos y Personal con sangría de más (no se ve, pero ensucia). | Ordenarlo. |

### Caja e inscripción (recepción)

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| R1 | B | Para renovar el acompañamiento hay que elegir trainer y horario de nuevo. | Cargar el mismo trainer y horario del mes vigente. |
| R2 | B | Con la caja abierta desde ayer, nada pide cerrarla. | Aviso «La caja está abierta desde el 11 dic: ciérrala y cuadra». |
| R3 | B | Si el admin cambia el trainer, el acompañamiento vigente sigue con el anterior. | Pasar el acompañamiento y sus horarios al trainer nuevo. **Decisión de Pablo.** |
| R4 | C | En el pago dividido, la segunda forma con tarjeta no pide voucher. | Pedirlo. |

### Diseño general

| # | Prioridad | Problema | Propuesta |
|---|---|---|---|
| G1 | B | Con la ventana baja, el pie de la barra lateral (Cerrar sesión) se corta. | Que la barra lateral se desplace o compacte. |
| G2 | B | Recepción ve solo el último pago en pantalla, pero la base le entrega todo el historial. | Restringirlo también en la base. |

---

## 2. Decisiones que necesito de Pablo antes de empezar

1. **E3:** ¿quitamos «Horarios habituales» o lo cambiamos por días de la semana marcables?
2. **F1:** ¿los datos personales del cliente los edita Recepción y el admin, y el trainer solo los ve?
3. **C3:** ¿hay plan trimestral? ¿A qué precio?
4. **I1:** ¿qué cifras quieres ver en el Inicio del admin? Propuesta: renovación del mes, activos con tendencia y cobrado contra el mes anterior.
5. **R3:** al cambiar el trainer, ¿el acompañamiento vigente pasa al nuevo?
6. **Pendientes de antes:** el mes de acompañamiento gratis del alta, ¿es regla fija? ¿Se puede cambiar de plan a mitad de período? ¿Promociones o convenios en Configuración?

---

## 3. Plan de trabajo (mañana)

Cada paso termina con capturas de las pantallas tocadas y el mismo chequeo de las cinco preguntas, no solo
de forma.

1. **Prioridad A sin decisiones (≈ 1,5 h):** E1, E2, E5, P1, P2, M1, C1.
2. **Decisiones de Pablo (≈ 1,5 h):** E3, F1, C3, I1, R3, según lo que responda.
3. **Prioridad B (≈ 2 h):** E4, P3, P4, F2, F3, M2, M3, C2, I2, V1, R1, R2, G1, G2.
4. **Prioridad C (≈ 1 h):** P5, F4, M4, I3, V2, R4.
5. **Pruebas de flujos completos (≈ 1 h):** inscripción, renovación con y sin trainer, pago dividido, cierre
   de caja ciego, anulación, transferencia confirmada, evaluación y plan nuevo.
6. **Revisión de la app del cliente (≈ 1,5 h):** misma revisión de cinco preguntas en el emulador
   (inicio, entrenamiento, renovación con acompañamiento de 3 días, Mis datos).
7. **Cierre:** base demo reiniciada, `.capturas` borrada, commits por paso y `git push origin main`.

## 4. Fuera de alcance por ahora

Flow con cuenta real, iOS/APNs, emisor de boletas, congelar membresía, devoluciones.
