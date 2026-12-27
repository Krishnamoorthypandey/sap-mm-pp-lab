import type { Params } from '../shell/ui';

export interface ScreenProps {
  tcode: string;
  params: Params;
}
export type Mode = 'create' | 'change' | 'display';
/** The last digit tells the mode: 1 = create, 2 = change, 3 = display. */
export function modeOf(tcode: string): Mode {
  const digit = /(\d)N?$/.exec(tcode)?.[1];
  return digit === '1' ? 'create' : digit === '2' ? 'change' : 'display';
}
