import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    // If connection is already established, reuse it (Connection Pooling)
    if (mongoose.connection.readyState >= 1) {
      return mongoose.connection;
    }

    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/job-scheduler', {
      maxPoolSize: 10, // Maximum number of connections in the connection pool
      minPoolSize: 2,  // Minimum number of connections in the connection pool
      serverSelectionTimeoutMS: 5000, // Timeout for server selection
      socketTimeoutMS: 45000, // Socket timeout
    });

    console.log(`MongoDB Connected with Pooling: ${conn.connection.host}`);

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB connection lost. Reconnecting...');
    });

    mongoose.connection.on('error', (err) => {
      console.error(`MongoDB connection pool error: ${err}`);
    });

    return conn.connection;
  } catch (error) {
    console.error(`Database connection error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;

