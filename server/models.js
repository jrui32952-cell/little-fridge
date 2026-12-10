import mongoose from 'mongoose';
import { FOOD_TYPES, LOCATIONS, UNITS } from '../public/options.js';

const fridgeItemSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, index: true },
  name: { type: String, required: [true, 'Enter a food name.'], trim: true, maxlength: [120, 'Use 120 characters or fewer.'] },
  quantity: { type: Number, required: true, min: 0, max: 999, validate: { validator: Number.isInteger, message: 'Use a whole number from 0 to 999.' } },
  food_type: { type: String, required: true, enum: FOOD_TYPES },
  unit: { type: String, required: true, enum: UNITS },
  location: { type: String, required: true, enum: LOCATIONS },
  recipient: { type: String, maxlength: 80, default: '' },
  note: { type: String, maxlength: 300, default: '' },
  preparedOn: { type: String, default: '', validate: v => !v || /^\d{4}-\d{2}-\d{2}$/.test(v) },
  openedOn: { type: String, default: '', validate: v => !v || /^\d{4}-\d{2}-\d{2}$/.test(v) },
  expiresOn: { type: String, default: '', validate: v => !v || /^\d{4}-\d{2}-\d{2}$/.test(v) },
  photo: { type: String, default: '', maxlength: 400000, validate: { validator: v => !v || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v), message: 'Use a supported image.' } }
}, { collection: 'fridge_items', timestamps: true, autoIndex: false });

export const FridgeItem = mongoose.models.FridgeItem || mongoose.model('FridgeItem', fridgeItemSchema);
