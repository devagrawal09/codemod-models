const AWS = require('aws-sdk');
const document = new AWS.DynamoDB.DocumentClient({});
document.transactWrite({TransactItems:[{Delete:{TableName:'Audit',Key:{}}}]}).promise();
