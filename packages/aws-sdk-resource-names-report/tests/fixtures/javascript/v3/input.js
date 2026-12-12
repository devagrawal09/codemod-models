const {DynamoDBClient} = require('@aws-sdk/client-dynamodb');
const {DynamoDBDocumentClient, PutCommand, BatchGetCommand} = require('@aws-sdk/lib-dynamodb');
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({region: 'us-east-1'}), {marshallOptions:{removeUndefinedValues:true}});
doc.send(new PutCommand({TableName:'Customers', Item:{id:1}}));
doc.send(new BatchGetCommand({RequestItems:{Users:{Keys:[]},Orders:{Keys:[]}}}));
