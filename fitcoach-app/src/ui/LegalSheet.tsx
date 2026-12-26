import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import type { LegalSection } from '../domain/legal';

/** Texto legal completo (términos o privacidad) en una hoja que se desplaza. */
export function LegalSheet({ title, sections, onClose }: { title: string; sections: LegalSection[]; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="legal-text">
        {sections.map((section) => (
          <section key={section.title}>
            <h3 className="item-text">{section.title}</h3>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="small">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
      <div className="sheet-actions">
        <ActionButton icon="check" label="Cerrar" variant="ghost" onClick={onClose} />
      </div>
    </Sheet>
  );
}
