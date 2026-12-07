import boto3 as aws
client = aws.client("kms")
client.create_key(KeySpec="RSA_2048", KeyUsage="SIGN_VERIFY")

class Client:
    def create_key(self, **kwargs):
        return None
Client().create_key(KeySpec="RSA_2048")
