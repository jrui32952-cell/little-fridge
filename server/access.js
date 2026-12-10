import mongoose from 'mongoose';
import { authenticate } from './auth.js';
import { connectDatabase } from './database.js';
import { FridgeItem } from './models.js';
import { createHandlers } from './handlers.js';
import { reportApiFailure } from './api-diagnostics.js';

const schema = new mongoose.Schema({
  ownerSub: { type: String, required: true },
  name: { type: String, default: 'My household' },
  members: [{ _id: false, sub: { type: String, required: true }, role: { type: String, enum: ['admin', 'caregiver'], required: true }, name: { type: String, maxlength: 80, default: '' } }],
  aiUsage: { day: String, count: { type: Number, default: 0 } },
  invitations: [{ tokenHash: { type: String, required: true }, label: { type: String, maxlength: 80 }, status: { type: String, enum: ['pending', 'accepted', 'cancelled'], default: 'pending' }, expiresAt: { type: Date, required: true } }]
}, { collection: 'p3_households', timestamps: true, autoIndex: false });
schema.index({ ownerSub: 1 }, { unique: true });
export const Household = mongoose.models.Household || mongoose.model('Household', schema);
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export function createProtectedHandlers({ identify = authenticate, connect = connectDatabase, households = Household, model = FridgeItem } = {}) {
  async function identity(request) {
    const user = await identify(request);
    return user || json({ error: 'Authentication required.' }, 401);
  }
  async function run(request, operation) {
    const user = await identity(request);
    if (user instanceof Response) return user;
    const id = request.headers.get('x-household-id');
    if (!id || !/^[a-f\d]{24}$/i.test(id)) return json({ error: 'Household access required.' }, 403);
    try {
      await connect();
      const home = await households.findOne({ _id: id, 'members.sub': user.sub }).lean();
      const membership = home?.members.find(member => member.sub === user.sub);
      if (!membership || !['admin', 'caregiver'].includes(membership.role)) return json({ error: 'Household access required.' }, 403);
      if (request.method === 'DELETE' && membership.role !== 'admin') return json({ error: 'Only an administrator can remove food.' }, 403);
      if(operation === 'members') {
        if(request.method !== 'GET') return json({error:'Method not allowed.'},405);
        return json({ members:home.members.map(m=>({you:m.sub===user.sub, name:m.sub===user.sub?'You':'Caregiver',role:m.role})) });
      }
      const householdId = home._id;
      const scoped = {
        find: filter => model.find({ ...filter, householdId }),
        create: fields => model.create({ ...fields, householdId }),
        findByIdAndUpdate: (itemId, update, options) => model.findOneAndUpdate({ _id: itemId, householdId }, update, options),
        findByIdAndDelete: itemId => model.findOneAndDelete({ _id: itemId, householdId })
      };
      return createHandlers({ connect: async () => {}, model: scoped })[operation](request);
    } catch (error) {
      reportApiFailure('Household inventory', error);
      return json({ error: 'Unable to access the household. Please try again.' }, 503);
    }
  }
  return {
    list: request => run(request, 'list'),
    members: request => run(request, 'members'),
    item: request => run(request, 'item'),
    async session(request) {
      if (!['GET', 'POST'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
      const user = await identity(request);
      if (user instanceof Response) return user;
      try {
        await connect();
        if (request.method === 'POST') {
          // The unique index makes concurrent first-household requests idempotent.
          await households.createIndexes();
          try {
            await households.findOneAndUpdate({ ownerSub: user.sub }, { $setOnInsert: { ownerSub: user.sub, name: 'My household', members: [{ sub: user.sub, role: 'admin' }] } }, { upsert: true });
          } catch (error) { if (error.code !== 11000) throw error; }
        }
        const homes = await households.find({ 'members.sub': user.sub }).lean();
        return json({ households: homes.map(home => ({ id: String(home._id), name: home.name, role: home.members.find(member => member.sub === user.sub).role })) });
      } catch (error) {
        reportApiFailure('Household session', error);
        return json({ error: 'Unable to load household access. Please try again.' }, 503);
      }
    }
  };
}
