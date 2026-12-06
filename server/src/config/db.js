import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]); // fixes Atlas mongodb+srv DNS lookups failing on some networks
import mongoose from 'mongoose';
import { env } from './env.js';
export async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  console.log('MongoDB connected');
}
