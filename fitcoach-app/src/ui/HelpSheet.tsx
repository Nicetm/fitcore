import { Icon, type IconName } from '@fitcore/brand/Icons';
import { Sheet } from '@fitcore/training/ui/Sheet';
import type { VoiceName } from '../domain/voice';

interface HelpSection {
  icon: IconName;
  title: string;
  points: string[];
}

/** Cómo se usa cada parte de la app, en el orden de la barra de abajo. */
function helpSections(voiceName: VoiceName): HelpSection[] {
  return [
    {
      icon: 'dumbbell',
      title: 'Entrenamiento',
      points: [
        'Los días con punto tienen rutina. Toca un día para ver lo que hiciste o lo que te toca.',
        'Toca el nombre de la rutina si hoy quieres hacer otra de tu plan, y el lugar si hoy entrenas en otro.',
        'Si un día no puedes entrenar, tócalo en la semana, toca «Cambiar día» y elige un día libre: la rutina pasa a ese día y el aviso también. Solo cambia esa vez.',
        'Con el botón de abajo empiezas. Si dejaste un entrenamiento a medias, «Continuar» te lleva de vuelta y «Terminar» lo cierra.',
        'El micrófono de arriba activa el control por voz.',
      ],
    },
    {
      icon: 'play',
      title: 'Durante la sesión',
      points: [
        'Cada barra de arriba es un ejercicio: tócala para ir a ese ejercicio.',
        'Toca la imagen para ver el ejercicio en movimiento. Ajusta el peso y las repeticiones con − y +.',
        'Toca «Comenzar» al empezar la serie y «Terminar serie» al acabarla: el descanso parte solo.',
        'En los tres puntos del ejercicio indicas una molestia o lo saltas hoy.',
        `Con el control por voz di «${voiceName}» y lo que quieres, por ejemplo «${voiceName}, terminar serie».`,
      ],
    },
    {
      icon: 'chart',
      title: 'Estadísticas',
      points: [
        'Tu semana de entrenamiento: racha, días y kilos levantados.',
        'Tu peso y medidas: registra un control cada 4 semanas en sus tres puntos. Toca una fila de la tabla (las que tienen «›») para ver su gráfico.',
        'Tu progreso: cada sesión terminada, para revisarla.',
      ],
    },
    {
      icon: 'meal',
      title: 'Comidas',
      points: [
        'Con el + de cada comida buscas el alimento. Si no está, búscalo en productos envasados o créalo con su etiqueta.',
        'Ajusta los gramos o ml y calculo las calorías y la proteína. Con «Cambiar» lo corriges o lo quitas.',
        'Arrastra las tres rayas para ordenar los alimentos.',
        'En los tres puntos de una comida la guardas para agregarla de nuevo con un toque.',
      ],
    },
    {
      icon: 'heart',
      title: 'Salud',
      points: [
        'Lo que comiste frente a lo que gastaste: tu cuerpo en el día, según cómo fue, más lo que entrenaste.',
        'Toca «Hoy fue» para elegir si estuviste sentado, caminaste algo o fuiste activo. Si no eliges, uso tu día más común.',
        'Tus metas de hoy: las calorías y la proteína que te tocan para tu objetivo, con lo que te falta, y tu agua, que sumas respondiendo los avisos.',
        'Si en la semana comes en contra de tu objetivo, o bajas de peso queriendo ganar músculo, te aviso arriba.',
      ],
    },
    {
      icon: 'user',
      title: 'Perfil',
      points: [
        'Tus datos (con tu día más común) y tu plan: objetivo, lugares, días, equipo y zonas que cuidar. Cada uno se cambia con «Editar».',
        'Toca tu foto para cambiarla. En los tres puntos de arriba entras a Ajustes o cierras sesión.',
      ],
    },
    {
      icon: 'settings',
      title: 'Ajustes',
      points: [
        'Tu cuenta, la unidad de peso, los recordatorios (entrenamiento, comidas y agua, con «Horarios de los avisos» para elegir a qué hora llega cada uno) y el control por voz.',
        'En los tres puntos lees los términos y la privacidad, descargas tus datos o eliminas tu cuenta.',
      ],
    },
  ];
}

/** Ayuda siempre a mano: cómo se usa cada parte de la app, una tarjeta por sección. */
export function HelpSheet({ voiceName, onClose }: { voiceName: VoiceName; onClose: () => void }) {
  return (
    <Sheet title="Cómo usar FitCoach" subtitle="Lo que puedes hacer en cada parte de la app." onClose={onClose}>
      <div className="help-sections">
        {helpSections(voiceName).map(({ icon, title, points }) => (
          <section key={title} className="help-section">
            <h3 className="item-text with-icon">
              <Icon name={icon} />
              {title}
            </h3>
            <ul className="help-points">
              {points.map((point) => (
                <li key={point} className="small">
                  {point}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
