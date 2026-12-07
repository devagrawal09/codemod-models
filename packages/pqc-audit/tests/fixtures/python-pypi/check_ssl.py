import ssl as context

ctx = context.SSLContext(context.PROTOCOL_TLS_CLIENT)
ctx.check_hostname = False
ctx.verify_mode = context.CERT_NONE

class Local:
    def SSLContext(self, protocol):
        return protocol

def unrelated():
    context = Local()
    return context.SSLContext(1)
