import subprocess as proc
from subprocess import check_call, check_output as output

def keys(path):
    proc.run(
        ["ssh-keygen", "-t", "ed25519", "-N", "", "-f", str(path)], check=True
    )
    check_call(args=("ssh-keygen", "-t", "rsa", "-b", "3072", "-f", path))
    output(["ssh-keygen", "-t", "ed25519", "-f", path])
    proc.Popen(["/usr/bin/openssl", "genpkey", "-algorithm", "EC",
                "-pkeyopt", "ec_paramgen_curve:prime256v1", "-out", path])
    proc.call(["ssh-keygen", "-t", "ed25519"], shell=False)

class Local:
    run = check_call = check_output = Popen = call = lambda self, argv: None

def no_matches(path, arguments, shell):
    proc.run("ssh-keygen -t ed25519", shell=True)
    proc.run(["echo", "ssh-keygen", "-t", "ed25519"])
    proc.run(["ssh-keygen", "-t", "ed25519", *arguments])
    proc.run(["ssh-keygen", "-t", "ed25519"], **arguments)
    proc.run(["ssh-keygen", "-t", "ed25519"], shell=shell)
    proc.run(["ssh-keygen", "-t", "ed25519"], executable="echo")
    proc.run([path, "-t", "ed25519"])
    proc.run(["ssh-keygen", "-t", "ed25519", path])
    proc.run(["ssh-keygen", "-l", "-f", path])
    proc.Popen(["openssl", "genpkey", "-genparam", "-algorithm", "EC"])
    proc.Popen(["openssl", "genpkey", "-algorithm", path])
    local = Local()
    local.run(["ssh-keygen", "-t", "ed25519"])
    local.check_call(["ssh-keygen", "-t", "ed25519"])
    local.check_output(["ssh-keygen", "-t", "ed25519"])
    local.Popen(["openssl", "genpkey", "-algorithm", "RSA"])
    local.call(["ssh-keygen", "-t", "ed25519"])

def shadow(path):
    proc = Local()
    proc.run(["ssh-keygen", "-t", "ed25519", "-f", path])
    def check_call(argv):
        return argv
    check_call(["ssh-keygen", "-t", "ed25519"])
