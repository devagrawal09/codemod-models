const sdk = require('@aws-sdk/lib-dynamodb');
const db = require('@aws-sdk/client-dynamodb');
const document = sdk.DynamoDBDocumentClient.from(new db.DynamoDBClient({}));
document.send(new sdk.TransactWriteCommand({TransactItems:[{Put:{TableName:'Audit',Item:{}}}, {Update:{TableName:table}}]}));
