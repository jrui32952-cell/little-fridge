import { createProtectedHandlers } from '../../server/access.js';
export default createProtectedHandlers().session;
export const config = { path: '/api/session' };
