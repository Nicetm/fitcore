/**
 * Términos y condiciones y política de privacidad de FitCoach. Al cambiar algún texto de fondo hay que subir
 * `LEGAL_VERSION`: la app vuelve a pedir la aceptación. Pendiente de revisión por un abogado antes de publicar.
 */
export const LEGAL_VERSION = '2026-12-25.2';

export const COMPANY_NAME = 'Softkey SpA';
export const CONTACT_EMAIL = 'info@softkey.cl';

/** Edad mínima para usar la app (los términos y el tratamiento de datos de salud son para mayores de edad). */
export const MIN_AGE = 18;

/** Lo que aceptó el usuario: qué versión de los textos y cuándo. */
export interface LegalAcceptance {
  version: string;
  acceptedAt: number;
}

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export function isCurrent(acceptance: LegalAcceptance | null | undefined): boolean {
  return acceptance?.version === LEGAL_VERSION;
}

/** La aceptación más reciente entre el teléfono y el respaldo. */
export function newestAcceptance(a: LegalAcceptance | null | undefined, b: LegalAcceptance | null | undefined): LegalAcceptance | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a.acceptedAt >= b.acceptedAt ? a : b;
}

export const TERMS: LegalSection[] = [
  {
    title: 'Quiénes somos',
    paragraphs: [`FitCoach es una aplicación de ${COMPANY_NAME} («Softkey»). Para cualquier consulta, escríbenos a ${CONTACT_EMAIL}.`],
  },
  {
    title: 'Qué es FitCoach',
    paragraphs: [
      'FitCoach es una herramienta de apoyo al entrenamiento físico. Con los datos que ingresas arma rutinas, sugiere cargas, series y tiempos de cardio, y calcula estimaciones de calorías, agua y progreso.',
      'Todo lo que muestra son recomendaciones generales y estimaciones orientativas pensadas para personas sanas. El diagnóstico, el tratamiento y la rehabilitación de cualquier condición de salud corresponden a un médico u otro profesional de la salud.',
    ],
  },
  {
    title: 'Antes de entrenar',
    paragraphs: [
      `Al usar FitCoach confirmas que tienes ${MIN_AGE} años o más y que estás en condiciones de hacer actividad física.`,
      'Si tienes una enfermedad, una lesión, estás embarazada, tomas medicamentos o tienes dudas sobre tu salud, consulta a un médico antes de empezar y sigue sus indicaciones por sobre las de la app.',
    ],
  },
  {
    title: 'Riesgos del ejercicio',
    paragraphs: [
      'El entrenamiento físico tiene riesgos propios, como lesiones musculares o articulares, caídas, mareos y eventos cardiovasculares. Al usar FitCoach declaras conocerlos y asumirlos de forma voluntaria.',
    ],
  },
  {
    title: 'Tu responsabilidad',
    paragraphs: [
      'Las recomendaciones se calculan con lo que ingresas, así que dependen de que tus datos sean reales y estén al día: edad, peso, objetivo, experiencia, equipo y zonas a cuidar.',
      'También eres responsable de elegir cargas que puedas controlar con buena técnica, de revisar que tu equipo esté en buen estado y bien instalado, y de entrenar en un lugar seguro.',
      'Detente si sientes dolor, mareo, falta de aire o malestar, y busca atención médica si persiste. Usa la opción de molestias de la app para que ajuste tu entrenamiento.',
      'El control por voz y los avisos son funciones de apoyo: revisa en la pantalla lo que quedó registrado.',
    ],
  },
  {
    title: 'Responsabilidad de Softkey',
    paragraphs: [
      'Softkey responde por el funcionamiento de la aplicación. En la máxima medida que permite la ley chilena, queda excluida su responsabilidad por lesiones, daños o perjuicios que resulten de la ejecución de los ejercicios, del uso del equipo, de datos incorrectos o desactualizados, o de un uso de la app distinto al descrito en estos términos.',
      'Lo anterior se aplica sin perjuicio de los derechos que te reconoce la Ley 19.496 sobre protección de los derechos de los consumidores.',
    ],
  },
  {
    title: 'Cambios y ley aplicable',
    paragraphs: [
      'Podemos actualizar la app y estos términos. Si los términos cambian, te pediremos aceptarlos de nuevo antes de seguir.',
      'Estos términos se rigen por las leyes de la República de Chile.',
    ],
  },
];

export const PRIVACY: LegalSection[] = [
  {
    title: 'Responsable de tus datos',
    paragraphs: [`${COMPANY_NAME} es responsable del tratamiento de tus datos. Contacto: ${CONTACT_EMAIL}.`],
  },
  {
    title: 'Qué datos usamos',
    paragraphs: [
      'Cuenta: tu correo y, si entras con Google, tu nombre.',
      'Datos personales: nombre, sexo y fecha de nacimiento.',
      'Datos de salud: peso, altura, medidas, zonas a cuidar, molestias que indiques y agua que tomas.',
      'Entrenamiento: rutinas, series, cargas, tiempos y valoraciones.',
      'Preferencias: avisos, unidad de peso y nombre del coach.',
      'Foto de perfil: la de tu cuenta de Google o la que elijas en la app, que se ve solo en tu perfil.',
    ],
  },
  {
    title: 'Para qué los usamos',
    paragraphs: [
      'Usamos tus datos exclusivamente para armar tu plan de entrenamiento, calcular tus cargas, calorías, agua y progreso, y enviarte los avisos que activas.',
      'Tus datos de salud son datos sensibles: los tratamos con tu consentimiento expreso, que das al aceptar esta política.',
    ],
  },
  {
    title: 'Control por voz',
    paragraphs: ['El reconocimiento de voz funciona dentro de tu teléfono: el audio se procesa ahí mismo para entender la orden y se descarta.'],
  },
  {
    title: 'Dónde se guardan',
    paragraphs: [
      'En tu teléfono y en el respaldo de tu cuenta, en Firebase de Google, con la base de datos en Santiago de Chile. El respaldo está protegido con tu cuenta: solo tú puedes leerlo.',
    ],
  },
  {
    title: 'Con quién los compartimos',
    paragraphs: [
      'Tus datos son privados. Softkey los usa solo para prestarte el servicio: los mantiene sin publicar, sin vender y sin ceder a terceros. Google participa solo como proveedor del almacenamiento.',
    ],
  },
  {
    title: 'Tus derechos',
    paragraphs: [
      'Puedes acceder a tus datos, corregirlos, borrarlos, oponerte a su uso y pedir una copia. Tus datos y tu plan los corriges en Perfil.',
      'Con Ajustes › Eliminar mi cuenta borras todo, del teléfono y del respaldo; así también retiras tu consentimiento. Para cualquier otra solicitud escribe a ' + CONTACT_EMAIL + '.',
    ],
  },
  {
    title: 'Cuánto tiempo los guardamos',
    paragraphs: ['Mientras mantengas tu cuenta. Al eliminarla, tus datos se borran del teléfono y del respaldo.'],
  },
  {
    title: 'Edad y cambios',
    paragraphs: [
      `FitCoach es para personas de ${MIN_AGE} años o más.`,
      'Si esta política cambia, te pediremos aceptarla de nuevo antes de seguir.',
    ],
  },
];
