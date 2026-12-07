import paramiko

def make():
    # omitted curve and bits: P-256
    return paramiko.ECDSAKey.generate()

def wider():
    return paramiko.ECDSAKey.generate(bits=384)
