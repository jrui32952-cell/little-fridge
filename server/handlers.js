import mongoose from 'mongoose';
import { connectDatabase } from './database.js';
import { FridgeItem } from './models.js';
import { FOOD_TYPES, LOCATIONS } from '../public/options.js';
import { reportApiFailure } from './api-diagnostics.js';
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const allowed = methods => json({ error: 'Method not allowed.' }, 405, { Allow: methods });

// Dependency injection supports isolated tests without claiming a live MongoDB connection.
export function createHandlers({ connect = connectDatabase, model = FridgeItem } = {}) {
  return {
    async list(request) {
      if (request.method !== 'GET') return allowed('GET');
      const params = new URL(request.url).searchParams;
      const filter = {};
      for (const [key, values] of [['food_type', FOOD_TYPES], ['location', LOCATIONS]]) {
        const value = params.get(key);
        if (value !== null) {
          if (!values.includes(value)) return json({ error: `Choose a valid ${key.replace('_', ' ')}.` }, 400);
          filter[key] = value;
        }
      }
      try {
        await connect();
        return json(await model.find(filter).sort({ createdAt: -1, _id: -1 }).lean());
      } catch (error) {
        reportApiFailure('GET inventory', error);
        return json({ error: 'Unable to load your food. Please try again.' }, 503);
      }
    },
    async item(request) {
      if (!['POST', 'PUT', 'DELETE'].includes(request.method)) return allowed('POST, PUT, DELETE');
      try {
        const id = new URL(request.url).searchParams.get('id');
        if (request.method !== 'POST' && (!id || !/^[a-f\d]{24}$/i.test(id))) return json({ error: 'A valid item ID is required.' }, 400);
        let fields;
        if (request.method !== 'DELETE') {
          let body;
          try { body = await request.json(); } catch { return json({ error: 'Send valid JSON.' }, 400); }
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Send a JSON object.' }, 400);
          if (typeof body.name !== 'string' || !['number', 'string'].includes(typeof body.quantity) || (typeof body.quantity === 'string' && !body.quantity.trim())) return json({ error: 'Enter a food name and a whole-number quantity.' }, 400);
          const editable = ['name', 'quantity', 'food_type', 'unit', 'location', 'photo', 'recipient', 'note', 'preparedOn', 'openedOn', 'expiresOn'];
          fields = Object.fromEntries(editable.map(key => [key, body[key]]));
          const candidate = new FridgeItem(fields);
          await candidate.validate();
          fields = Object.fromEntries(editable.map(key => [key, candidate[key]]));
        }
        await connect();
        if (request.method === 'POST') return json(await model.create(fields), 201);
        if (request.method === 'PUT') {
          const item = await model.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after', runValidators: true });
          return item ? json(item) : json({ error: 'This food is no longer in the list. Refresh the inventory.' }, 404);
        }
        const item = await model.findByIdAndDelete(id);
        return item ? json({ message: 'Food removed.', id: String(item._id) }) : json({ error: 'This food is no longer in the list. Refresh the inventory.' }, 404);
      } catch (error) {
        if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) return json({ error: 'Check the food name, whole quantity (0–999), food type, unit and storage location.' }, 400);
        reportApiFailure(request.method, error);
        return json({ error: 'Unable to save changes. Please try again.' }, 503);
      }
    }
  };
}
