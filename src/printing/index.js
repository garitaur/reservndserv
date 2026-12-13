import { networkAdapter, previewAdapter } from './adapters.js';
import { encodeEscPos, ticketText } from './escpos.js';

export { buildTicket } from './ticket.js';

/** VITE_PRINT_ADAPTER=network active l'adaptateur réseau ; sinon aperçu à l'écran. */
export const getAdapter = (env = import.meta.env ?? {}) => (env.VITE_PRINT_ADAPTER === 'network' ? networkAdapter() : previewAdapter);

/** Point d'entrée unique : formate le ticket en ESC/POS et le confie à l'adaptateur. */
export async function printTicket(ticket, adapter = getAdapter()) {
  const text = ticketText(ticket);
  const bytes = encodeEscPos(ticket);
  const result = await adapter.print({ ticket, text, bytes });
  return { ...result, adapter: adapter.name, text, bytes };
}
