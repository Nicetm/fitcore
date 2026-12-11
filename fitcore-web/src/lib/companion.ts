import { describeSlots } from '@fitcore/shared/companionship';
import type { CompanionBlock } from './types';

/** «lunes 19:00, miércoles 19:00» de los bloques dados. */
export function describeBlocks(blocks: CompanionBlock[]): string {
  return describeSlots(blocks.map((block) => ({ day: block.dia, hour: block.hora })));
}
