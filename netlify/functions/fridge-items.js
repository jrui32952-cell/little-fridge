import { createHandlers } from '../../server/handlers.js';
export default createHandlers().list;
export const config = { path: '/api/fridge-items' };
