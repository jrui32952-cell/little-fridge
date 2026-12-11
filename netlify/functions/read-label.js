import { createLabelReader } from '../../server/label-reader.js';
export default createLabelReader();
export const config = { path: '/api/read-label', rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowSize: 60, windowLimit: 3 } };
