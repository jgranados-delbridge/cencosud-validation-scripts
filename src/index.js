require('dotenv').config();
const { MongoClient } = require('mongodb');
const winston = require('winston');
const chalk = require('chalk');
const fs = require('fs').promises;
const path = require('path');
const _ = require('lodash');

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
    this.mongoClient = null;
    this.cosmosConnectionString = process.env.COSMOS_CONNECTION_STRING;
    this.mongoConnectionString = process.env.MONGO_CONNECTION_STRING;
    this.cosmosDatabaseName = process.env.COSMOS_DATABASE_NAME || 'cencosud';
    this.mongoDatabaseName = process.env.MONGO_DATABASE_NAME || 'cencosud';
    this.config = null;
    
    // Log configuration on startup
    logger.info('Configuration loaded:', {
      cosmosDatabaseName: this.cosmosDatabaseName,
      mongoDatabaseName: this.mongoDatabaseName,
      hasCosmosConnectionString: !!this.cosmosConnectionString,
      hasMongoConnectionString: !!this.mongoConnectionString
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
      
      logger.info(chalk.green('Successfully connected to Cosmos DB for MongoDB'));
      return this.cosmosClient;
    } catch (error) {
      logger.error(chalk.red('Failed to connect to Cosmos DB:'), {
        message: error.message,
        code: error.code,
        codeName: error.codeName,
        stack: error.stack
      });
      throw error;
    }
  }

  async connectToMongoDB() {
    try {
      if (!this.mongoConnectionString) {
        throw new Error('MONGO_CONNECTION_STRING environment variable is required');
      }

      logger.info('Connecting to MongoDB...');
      logger.info('MongoDB connection string preview:', this.mongoConnectionString.substring(0, 50) + '...');
      
      this.mongoClient = new MongoClient(this.mongoConnectionString, {
        maxPoolSize: parseInt(process.env.MAX_POOL_SIZE, 10) || 10,
        serverSelectionTimeoutMS: parseInt(process.env.SERVER_SELECTION_TIMEOUT_MS, 10) || 30000,
        socketTimeoutMS: parseInt(process.env.SOCKET_TIMEOUT_MS, 10) || 45000,
        connectTimeoutMS: 30000,
        heartbeatFrequencyMS: 10000,
        maxIdleTimeMS: 120000
      });

      logger.info('Attempting to connect to MongoDB...');
      await this.mongoClient.connect();
      
      logger.info('MongoDB connection established, testing with ping...');
      const pingResult = await this.mongoClient.db(this.mongoDatabaseName).admin().ping();
      logger.info('MongoDB ping result:', pingResult);
      
      logger.info(chalk.green('Successfully connected to MongoDB'));
      return this.mongoClient;
    } catch (error) {
      logger.error(chalk.red('Failed to connect to MongoDB:'), {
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
      if (this.mongoClient) {
        await this.mongoClient.close();
        logger.info('Disconnected from MongoDB');
      }
    } catch (error) {
      logger.error('Error disconnecting from databases:', error.message);
    }
  }

  async loadConfiguration() {
    try {
      const configPath = path.join(__dirname, '..', 'config', 'comparison-config.json');
      const configData = await fs.readFile(configPath, 'utf8');
      this.config = JSON.parse(configData);
      
      logger.info('Configuration loaded successfully:', {
        collectionsCount: this.config.collections.length,
        collections: this.config.collections.map(c => c.name)
      });
      
      return this.config;
    } catch (error) {
      logger.error('Failed to load configuration:', error.message);
      throw new Error(`Configuration file not found or invalid: ${error.message}`);
    }
  }

  async compareDocuments() {
    if (!this.config) {
      throw new Error('Configuration not loaded. Call loadConfiguration() first.');
    }

    const results = {
      collections: [],
      summary: {
        totalCollections: 0,
        totalDocuments: 0,
        matches: 0,
        differences: 0,
        errors: 0
      }
    };

    for (const collectionConfig of this.config.collections) {
      logger.info(`Starting comparison for collection: ${collectionConfig.name}`);
      
      const collectionResult = {
        collectionName: collectionConfig.name,
        documents: [],
        summary: {
          total: collectionConfig.documentIds.length,
          matches: 0,
          differences: 0,
          errors: 0
        }
      };

      for (const docId of collectionConfig.documentIds) {
        try {
          logger.info(`\n--- Comparing document: ${docId} ---`);
          const comparisonResult = await this.compareDocument(collectionConfig, docId);
          collectionResult.documents.push(comparisonResult);
          
          if (comparisonResult.status === 'match') {
            collectionResult.summary.matches++;
            console.log(chalk.green(`✓ Document ${docId}: MATCH`));
          } else if (comparisonResult.status === 'different') {
            collectionResult.summary.differences++;
            console.log(chalk.yellow(`⚠ Document ${docId}: DIFFERENT`));
            if (comparisonResult.differences && comparisonResult.differences.length > 0) {
              console.log(chalk.yellow(`  Found ${comparisonResult.differences.length} differences:`));
              comparisonResult.differences.forEach((diff, index) => {
                console.log(chalk.cyan(`    ${index + 1}. Field: ${diff.path}`));
                console.log(chalk.red(`       Cosmos DB: ${JSON.stringify(diff.cosmosValue)}`));
                console.log(chalk.blue(`       MongoDB:   ${JSON.stringify(diff.mongoValue)}`));
              });
            }
          } else {
            collectionResult.summary.errors++;
            console.log(chalk.red(`✗ Document ${docId}: ${comparisonResult.status.toUpperCase()}`));
            console.log(chalk.red(`  Reason: ${comparisonResult.message}`));
          }
          
        } catch (error) {
          logger.error(`Error comparing document ${docId} in ${collectionConfig.name}:`, error.message);
          collectionResult.documents.push({
            documentId: docId,
            status: 'error',
            error: error.message
          });
          collectionResult.summary.errors++;
        }
      }

      results.collections.push(collectionResult);
      results.summary.totalCollections++;
      results.summary.totalDocuments += collectionResult.summary.total;
      results.summary.matches += collectionResult.summary.matches;
      results.summary.differences += collectionResult.summary.differences;
      results.summary.errors += collectionResult.summary.errors;

      logger.info(`Completed comparison for ${collectionConfig.name}:`, collectionResult.summary);
    }

    return results;
  }

  async compareDocument(collectionConfig, documentId) {
    const { name: collectionName, idField } = collectionConfig;
    
    // Handle ObjectId conversion for _id fields
    let query = {"_id": documentId};

    console.log(chalk.gray(`  Query: ${JSON.stringify(query)}`));

    let cosmosDoc = null;
    let mongoDoc = null;

    // Fetch from Cosmos DB
    if (this.cosmosClient) {
      try {
        const cosmosCollection = this.cosmosClient.db(this.cosmosDatabaseName).collection(collectionName);
        cosmosDoc = await cosmosCollection.findOne(query);
        console.log(chalk.gray(`  Cosmos DB: ${cosmosDoc ? 'Found document' : 'Document not found'}`));
      } catch (error) {
        console.log(chalk.red(`  Cosmos DB Error: ${error.message}`));
      }
    }

    // Fetch from MongoDB
    if (this.mongoClient) {
      try {
        const mongoCollection = this.mongoClient.db(this.mongoDatabaseName).collection(collectionName);
        mongoDoc = await mongoCollection.findOne(query);
        console.log(chalk.gray(`  MongoDB: ${mongoDoc ? 'Found document' : 'Document not found'}`));
      } catch (error) {
        console.log(chalk.red(`  MongoDB Error: ${error.message}`));
      }
    }

    // Compare documents
    const result = {
      documentId,
      cosmosExists: !!cosmosDoc,
      mongoExists: !!mongoDoc,
      status: 'unknown'
    };

    if (!cosmosDoc && !mongoDoc) {
      result.status = 'not_found';
      result.message = 'Document not found in either database';
    } else if (!cosmosDoc) {
      result.status = 'missing_cosmos';
      result.message = 'Document exists only in MongoDB';
      // Show the MongoDB document structure
      console.log(chalk.blue(`  MongoDB document structure:`));
      console.log(chalk.blue(`    ${JSON.stringify(mongoDoc, null, 4)}`));
    } else if (!mongoDoc) {
      result.status = 'missing_mongo';
      result.message = 'Document exists only in Cosmos DB';
      // Show the Cosmos DB document structure
      console.log(chalk.red(`  Cosmos DB document structure:`));
      console.log(chalk.red(`    ${JSON.stringify(cosmosDoc, null, 4)}`));
    } else {
      // Both documents exist, compare them
      console.log(chalk.gray(`  Both documents found, comparing...`));
      const comparison = this.performDocumentComparison(cosmosDoc, mongoDoc);
      result.status = comparison.isEqual ? 'match' : 'different';
      result.differences = comparison.differences;
      result.message = comparison.isEqual ? 'Documents match' : `Found ${comparison.differences.length} differences`;
      
      // Show document structures for comparison if they're different
      if (!comparison.isEqual) {
        console.log(chalk.gray(`  Document structures for comparison:`));
        console.log(chalk.red(`  Cosmos DB:`));
        console.log(chalk.red(`    ${JSON.stringify(cosmosDoc, null, 4)}`));
        console.log(chalk.blue(`  MongoDB:`));
        console.log(chalk.blue(`    ${JSON.stringify(mongoDoc, null, 4)}`));
      }
    }

    return result;
  }

  performDocumentComparison(doc1, doc2) {
    const ignoreFields = this.config.comparisonOptions.ignoreFields || [];
    
    // Remove ignored fields
    const cleanDoc1 = _.omit(doc1, ignoreFields);
    const cleanDoc2 = _.omit(doc2, ignoreFields);

    const isEqual = _.isEqual(cleanDoc1, cleanDoc2);
    const differences = [];

    if (!isEqual) {
      // Find specific differences
      this.findDifferences('', cleanDoc1, cleanDoc2, differences);
    }

    return {
      isEqual,
      differences
    };
  }

  findDifferences(path, obj1, obj2, differences) {
    const keys = new Set([...Object.keys(obj1 || {}), ...Object.keys(obj2 || {})]);
    
    for (const key of keys) {
      const currentPath = path ? `${path}.${key}` : key;
      const val1 = obj1?.[key];
      const val2 = obj2?.[key];

      if (!_.isEqual(val1, val2)) {
        if (_.isObject(val1) && _.isObject(val2) && !Array.isArray(val1) && !Array.isArray(val2)) {
          this.findDifferences(currentPath, val1, val2, differences);
        } else {
          differences.push({
            path: currentPath,
            cosmosValue: val1,
            mongoValue: val2
          });
        }
      }
    }
  }

  async connectToBothDatabases() {
    const connections = {};
    
    try {
      // Connect to Cosmos DB
      if (this.cosmosConnectionString) {
        connections.cosmos = await this.connectToCosmos();
      } else {
        logger.warn('No Cosmos DB connection string provided, skipping Cosmos DB connection');
      }
      
      // Connect to MongoDB
      if (this.mongoConnectionString) {
        connections.mongo = await this.connectToMongoDB();
      } else {
        logger.warn('No MongoDB connection string provided, skipping MongoDB connection');
      }
      
      if (!connections.cosmos && !connections.mongo) {
        throw new Error('At least one database connection is required');
      }
      
      return connections;
    } catch (error) {
      logger.error('Error connecting to databases:', error.message);
      throw error;
    }
  }
}

async function main() {
  const comparator = new DocumentComparator();
  
  try {
    console.log(chalk.blue('Starting Document Comparison Tool'));
    console.log(chalk.blue('====================================='));
    
    // Load configuration
    await comparator.loadConfiguration();
    
    // Connect to both databases
    const connections = await comparator.connectToBothDatabases();
    
    logger.info('Connected databases:', {
      cosmos: !!connections.cosmos,
      mongo: !!connections.mongo
    });
    
    // Perform document comparisons
    logger.info('Starting document comparisons...');
    const results = await comparator.compareDocuments();
    
    // Log summary
    console.log(chalk.green('\nComparison Summary:'));
    console.log(chalk.green('=================='));
    console.log(`Total Collections: ${results.summary.totalCollections}`);
    console.log(`Total Documents: ${results.summary.totalDocuments}`);
    console.log(chalk.green(`Matches: ${results.summary.matches}`));
    console.log(chalk.yellow(`Differences: ${results.summary.differences}`));
    console.log(chalk.red(`Errors: ${results.summary.errors}`));
    
    logger.info('Comparison completed successfully');
    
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
    console.log(chalk.yellow('\nShutting down gracefully...'));
    await comparator.disconnect();
    process.exit(0);
  });
  
  process.on('SIGTERM', async () => {
    console.log(chalk.yellow('\nReceived SIGTERM, shutting down gracefully...'));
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
