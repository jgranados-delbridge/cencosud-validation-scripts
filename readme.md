# Document Comparison Tool: CosmosDB vs MongoDB

## Overview

This application provides a automated way to compare documents between Azure CosmosDB and MongoDB databases to ensure data consistency and integrity across different database systems.

## Purpose

When working with multi-database architectures or during data migration processes, it's crucial to verify that documents maintain their structure and content across different database systems. This tool helps identify:

- **Data consistency issues** between CosmosDB and MongoDB
- **Missing documents** in either database
- **Schema differences** or field mismatches
- **Data corruption** or transformation errors

## Goals

- ✅ **Automated Comparison**: Query and compare documents by ID across both databases
- ✅ **Detailed Reporting**: Provide comprehensive diff reports highlighting differences
- ✅ **Containerized Deployment**: Ship as a Docker container for easy deployment
- ✅ **Error Handling**: Robust error handling for network issues and missing documents
- ✅ **Configurable**: Support different database configurations through environment variables

## Technology Stack

- **Language**: JavaScript (Node.js)
- **CosmosDB SDK**: `@azure/cosmos` - Official Microsoft Azure Cosmos DB SDK
- **MongoDB SDK**: `mongodb` - Official MongoDB Node.js driver
- **Runtime**: Node.js 18+ LTS
- **Deployment**: Docker container

## Why JavaScript?

JavaScript was chosen for this project because:

- **Excellent database support**: Both CosmosDB and MongoDB have mature, well-maintained JavaScript SDKs
- **Native JSON handling**: JavaScript's native JSON support makes document comparison straightforward
- **Async/await support**: Modern asynchronous patterns for efficient database operations
- **Docker-friendly**: Small footprint and fast startup times in containerized environments
- **Rich ecosystem**: Extensive npm packages for additional functionality

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   CosmosDB      │    │  Comparison      │    │   MongoDB       │
│                 │◄──►│  Application     │◄──►│                 │
│  Document Store │    │  (Node.js)       │    │ Document Store  │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                              │
                              ▼
                       ┌──────────────┐
                       │ Diff Report  │
                       │ (JSON/CLI)   │
                       └──────────────┘
```

## Features

### Core Functionality
- Query documents by ID from both databases
- Compare document structure and content
- Generate detailed difference reports
- Handle missing documents gracefully

### Comparison Features
- **Field-by-field comparison**: Identify specific fields that differ
- **Type checking**: Detect data type mismatches
- **Nested object support**: Deep comparison of complex document structures
- **Array comparison**: Compare arrays and their elements

### Output Options
- JSON formatted reports
- CLI-friendly output
- Configurable verbosity levels

## Quick Start

### Prerequisites
- Node.js 18+ LTS
- Access to CosmosDB instance
- Access to MongoDB instance
- Docker (for containerized deployment)

### Installation
```bash
npm install
```

### Configuration
Set the following environment variables:
```bash
# CosmosDB Configuration
COSMOS_ENDPOINT=https://your-cosmos-account.documents.azure.com:443/
COSMOS_KEY=your-cosmos-primary-key
COSMOS_DATABASE=your-database-name
COSMOS_CONTAINER=your-container-name

# MongoDB Configuration
MONGO_CONNECTION_STRING=mongodb://localhost:27017
MONGO_DATABASE=your-database-name
MONGO_COLLECTION=your-collection-name
```

### Usage
```bash
# Compare a single document
npm start -- --document-id "example-document-id"

# Compare multiple documents
npm start -- --document-ids "id1,id2,id3"

# Generate detailed report
npm start -- --document-id "example-id" --verbose
```

### Docker Deployment
```bash
# Build the container
docker build -t document-comparator .

# Run with environment variables
docker run --env-file .env document-comparator --document-id "example-id"
```

## Use Cases

- **Data Migration Validation**: Verify documents after migrating from MongoDB to CosmosDB
- **Multi-Database Synchronization**: Ensure data consistency in multi-database architectures
- **Quality Assurance**: Automated testing of data replication processes
- **Audit and Compliance**: Regular checks for data integrity across systems

## Contributing

Contributions are welcome! Please read our contributing guidelines and submit pull requests for any improvements.

## License

This project is licensed under the MIT License - see the LICENSE file for details.