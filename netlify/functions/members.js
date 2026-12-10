import { createProtectedHandlers } from '../../server/access.js';
export default createProtectedHandlers().members;
export const config = { path: '/api/members' };
