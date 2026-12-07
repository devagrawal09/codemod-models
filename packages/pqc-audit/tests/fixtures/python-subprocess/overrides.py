import subprocess as proc
from subprocess import check_call

def local(argv):
    return argv

def replace():
    proc.run = local

def check_call(argv):
    return argv

replace()
proc.run(["ssh-keygen", "-t", "ed25519"])
check_call(["ssh-keygen", "-t", "ed25519"])
