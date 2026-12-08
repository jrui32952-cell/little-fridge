import mongoose from 'mongoose';
import { FOOD_TYPES, LOCATIONS, UNITS } from '../public/options.js';

const fridgeItemSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, index: true },
  name: { type: String, required: [true, 'Enter a food name.'], trim: true, maxlength: [120, 'Use 120 characters or fewer.'] },
  quantity: { type: Number, required: true, min: 1, max: 999, validate: { validator: Number.isInteger, message: 'Use a whole number from 1 to 999.' } },
  food_type: { type: String, required: true, enum: FOOD_TYPES },
  unit: { type: String, required: true, enum: UNITS },
  location: { type: String, required: true, enum: LOCATIONS }
}, { collection: 'fridge_items', timestamps: true, autoIndex: false });

export const FridgeItem = mongoose.models.FridgeItem || mongoose.model('FridgeItem', fridgeItemSchema);
