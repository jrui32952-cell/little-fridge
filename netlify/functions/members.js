import { createMembershipHandlers } from '../../server/membership.js';
export default createMembershipHandlers().members;
export const config = { path: '/api/members' };
