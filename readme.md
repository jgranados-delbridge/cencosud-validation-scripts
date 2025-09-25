# Document Comparison Tool

Automated document comparison between Azure Cosmos DB for MongoDB and MongoDB instances.

## What it does

Compares specific documents between two databases using a configuration file that specifies collections and document IDs to validate.

## Configuration

Update `config/comparison-config.json` with your collections and document IDs to compare.

Update `.env` with your database connection strings.

## Run locally

```bash
npm install
npm start
```

## Run with Docker

```bash
docker build -t document-comparator .
docker run --network host --env-file .env document-comparator
```

## Output

The tool displays matches, differences, and detailed field-level comparisons between documents in both databases.
