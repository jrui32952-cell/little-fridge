import { createProtectedHandlers } from '../../server/access.js';
export default createProtectedHandlers().list;
export const config = { path: '/api/fridge-items' };
