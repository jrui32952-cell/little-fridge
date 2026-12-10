import { createMembershipHandlers } from '../../server/membership.js';
export default createMembershipHandlers().join;
export const config = { path: '/api/invitation', rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowSize: 60, windowLimit: 20 } };
