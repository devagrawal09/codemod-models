const AWS = require('aws-sdk');
AWS.config.update({credentials: new AWS.SharedIniFileCredentials({profile:'private-profile'}), region: process.env.REGION});
AWS.config.credentials = getCredentials();
const sns = new AWS.SNS(opts);
sns.publish({TopicArn:channel});
