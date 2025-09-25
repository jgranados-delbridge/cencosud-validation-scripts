require('dotenv').config();
const { MongoClient } = require('mongodb');
const winston = require('winston');
const chalk = require('chalk');

// Configure logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
});

class DocumentComparator {
  constructor() {
    this.cosmosClient = null;
    this.cosmosConnectionString = process.env.COSMOS_CONNECTION_STRING;
    this.databaseName = process.env.COSMOS_DATABASE_NAME || 'cencosud';
    
    // Log configuration on startup
    logger.info('Configuration loaded:', {
      databaseName: this.databaseName,
      hasConnectionString: !!this.cosmosConnectionString,
      connectionStringLength: this.cosmosConnectionString ? this.cosmosConnectionString.length : 0
    });
  }

  async connectToCosmos() {
    try {
      if (!this.cosmosConnectionString) {
        throw new Error('COSMOS_CONNECTION_STRING environment variable is required');
      }

      logger.info('Connecting to Cosmos DB for MongoDB...');
      logger.info('Connection string preview:', this.cosmosConnectionString.substring(0, 50) + '...');
      
      this.cosmosClient = new MongoClient(this.cosmosConnectionString, {
        maxPoolSize: parseInt(process.env.MAX_POOL_SIZE, 10) || 10,
        serverSelectionTimeoutMS: parseInt(process.env.SERVER_SELECTION_TIMEOUT_MS, 10) || 30000,
        socketTimeoutMS: parseInt(process.env.SOCKET_TIMEOUT_MS, 10) || 45000,
        connectTimeoutMS: 30000,
        heartbeatFrequencyMS: 10000,
        maxIdleTimeMS: 120000
      });

      logger.info('Attempting to connect...');
      await this.cosmosClient.connect();
      
      logger.info('Connection established, testing with ping...');
      // Test the connection
      const pingResult = await this.cosmosClient.db(this.databaseName).admin().ping();
      logger.info('Ping result:', pingResult);
      
      logger.info(chalk.green('✓ Successfully connected to Cosmos DB for MongoDB'));
      return this.cosmosClient;
    } catch (error) {
      logger.error(chalk.red('✗ Failed to connect to Cosmos DB:'), {
        message: error.message,
        code: error.code,
        codeName: error.codeName,
        stack: error.stack
      });
      throw error;
    }
  }

  async disconnect() {
    try {
      if (this.cosmosClient) {
        await this.cosmosClient.close();
        logger.info('Disconnected from Cosmos DB');
      }
    } catch (error) {
      logger.error('Error disconnecting from Cosmos DB:', error.message);
    }
  }

  async listCollections() {
    try {
      const db = this.cosmosClient.db(this.databaseName);
      const collections = await db.listCollections().toArray();
      
      logger.info(`Found ${collections.length} collections in database '${this.databaseName}':`);
      collections.forEach(collection => {
        logger.info(`  - ${collection.name}`);
      });
      
      return collections;
    } catch (error) {
      logger.error('Error listing collections:', error.message);
      throw error;
    }
  }
}

async function main() {
  const comparator = new DocumentComparator();
  
  try {
    console.log(chalk.blue('Starting Document Comparison Tool'));
    console.log(chalk.blue('====================================='));
    
    // Connect to Cosmos DB
    await comparator.connectToCosmos();
    
    // List available collections
    await comparator.listCollections();
    
    // Keep the connection alive for testing
    logger.info('Connection established. Press Ctrl+C to exit.');
    
    // Keep process alive
    process.stdin.resume();
    
  } catch (error) {
    logger.error(chalk.red('Application error:'), {
      message: error.message,
      code: error.code,
      stack: error.stack
    });
    process.exit(1);
  }
  
  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log(chalk.yellow('\n📝 Shutting down gracefully...'));
    await comparator.disconnect();
    process.exit(0);
  });
  
  process.on('SIGTERM', async () => {
    console.log(chalk.yellow('\n📝 Received SIGTERM, shutting down gracefully...'));
    await comparator.disconnect();
    process.exit(0);
  });
}

// Run the application
if (require.main === module) {
  main().catch(error => {
    console.error(chalk.red('Unhandled error:'), error);
    process.exit(1);
  });
}

module.exports = { DocumentComparator };
