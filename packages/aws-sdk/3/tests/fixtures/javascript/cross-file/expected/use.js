import {cloud as storage} from './client.js';
import {ListObjectsV2Command} from '@aws-sdk/client-s3';
storage.send(new ListObjectsV2Command({Bucket:'cross-file-v3'}));
