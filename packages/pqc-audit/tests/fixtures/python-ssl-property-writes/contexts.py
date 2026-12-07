import ssl
from ssl import SSLContext as Context, TLSVersion as Version
from ssl import OP_NO_TLSv1 as NO_TLS1
from httpx import create_ssl_context
from urllib3.util import create_urllib3_context

default = ssl.create_default_context()
default.minimum_version = ssl.TLSVersion.TLSv1_2
ctx = Context(ssl.PROTOCOL_TLS_CLIENT)
alias = ctx
alias.maximum_version = Version.TLSv1_3
create_ssl_context().minimum_version = Version.TLSv1_3
urllib = create_urllib3_context()
urllib.maximum_version = configured_version
urllib.options |= NO_TLS1 | ssl.OP_NO_TLSv1_1
ctx.options &= ~ssl.OP_NO_TLSv1_3
ctx.options = ssl.OP_NO_TLSv1_1
ctx.options |= ssl.OP_NO_COMPRESSION
_ = ctx.minimum_version

class LocalContext:
    minimum_version = None

local = LocalContext()
local.minimum_version = Version.TLSv1_2
settings = {}
settings["minimum_version"] = Version.TLSv1_2
other = unrelated()
other.maximum_version = Version.TLSv1_3

def setup():
    context = ssl.create_default_context()
    context.minimum_version = Version.TLSv1_2

def shadowed(ssl):
    fake = ssl.create_default_context()
    fake.minimum_version = Version.TLSv1_2
    ctx.options |= ssl.OP_NO_TLSv1_3

setup()

rebound = ssl.create_default_context()
rebound = LocalContext()
rebound.minimum_version = Version.TLSv1_2

ssl = LocalContext()
fake = ssl.create_default_context()
fake.maximum_version = Version.TLSv1_3
