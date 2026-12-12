const DynamoDB = require('aws-sdk/clients/dynamodb');
const doc = new DynamoDB.DocumentClient({});
doc.get({TableName:'Customers', Key:{id:1}},(err, value)=>{});
doc.batchGet({RequestItems:{Users:{Keys:[]},Orders:{Keys:[]}}}).promise();
doc.batchGet({RequestItems:dynamic});
