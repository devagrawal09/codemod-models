import { DynamoDBDocumentClient, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
const client = DynamoDBDocumentClient.from(raw);
client.send(new TransactWriteCommand({TransactItems:[{Put:{TableName:'Audit',Item:{}}}, {Update:{TableName:table}}]}));
