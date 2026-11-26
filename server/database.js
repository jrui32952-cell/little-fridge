import mongoose from 'mongoose';

let connectionPromise;
export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!connectionPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      const error = new Error('Database is not configured');
      error.code = 'DATABASE_NOT_CONFIGURED';
      throw error;
    }
    connectionPromise = mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).finally(() => {
      connectionPromise = undefined;
    });
  }
  await connectionPromise;
}
