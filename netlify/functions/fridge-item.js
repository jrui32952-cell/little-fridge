import { createProtectedHandlers } from '../../server/access.js';
export default createProtectedHandlers().item;
export const config = { path: '/api/fridge-item' };
