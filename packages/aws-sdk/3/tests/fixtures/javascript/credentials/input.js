import {fromIni} from '@aws-sdk/credential-providers';
import {SQSClient} from '@aws-sdk/client-sqs';
const q = new SQSClient({credentials: fromIni({profile:'never-output-profile'})});
