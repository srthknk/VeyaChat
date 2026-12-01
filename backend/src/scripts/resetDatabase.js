import 'dotenv/config';
import mongoose from 'mongoose';

const databaseName = process.env.MONGODB_DB_NAME || 'incognito_chat';
const expectedConfirmation = `DROP:${databaseName}`;

const resetDatabase = async () => {
  if (process.env.NODE_ENV !== 'production') {
    throw new Error('Database reset is allowed only when NODE_ENV=production');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing from the production environment');
  }
  if (process.env.DATABASE_RESET_CONFIRM !== expectedConfirmation) {
    throw new Error(`Set DATABASE_RESET_CONFIRM=${expectedConfirmation} to confirm this database reset`);
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: databaseName,
    serverSelectionTimeoutMS: 10000,
  });

  if (mongoose.connection.name !== databaseName) {
    throw new Error(`Connected database mismatch: expected ${databaseName}, got ${mongoose.connection.name}`);
  }

  console.log(`Dropping all collections and data from database: ${databaseName}`);
  await mongoose.connection.dropDatabase();
  console.log(`Database reset complete: ${databaseName}`);
};

resetDatabase()
  .catch((error) => {
    console.error(`Database reset failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch((error) => {
      console.error(`Failed to disconnect from MongoDB: ${error.message}`);
      process.exitCode = 1;
    });
  });
