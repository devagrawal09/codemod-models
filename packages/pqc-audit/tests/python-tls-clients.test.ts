import assert from "node:assert/strict";
import { test } from "node:test";
import { pyModels } from "../src/py-models.ts";
import { auditSource } from "../src/python.ts";
import { CLI, run } from "./harness.ts";

const libraries = pyModels.flatMap((model) => model().security());
function check(source: string, expected: Array<[number, string, string]>) {
  const scan = auditSource("client.py", source, libraries);
  assert.deepEqual(scan.notInApiTable, []);
  assert.deepEqual(scan.uses.map(({ line, api, operation }) => [line, api, operation]), expected);
  assert.ok(scan.uses.every(({ family, protocol, proposed, algorithm }) =>
    family === "unknown" && protocol === "TLS" && proposed === "needs_validation" && algorithm === null));
}

test("requests tracks session identity configuration, not generic HTTP or arbitrary cert kwargs", () => {
  check(`import requests as r
from requests.sessions import Session as ServerSession
s = r.session()
s.patch(url, cert=("client.pem", "client.key"))
s.send(prepared, cert="combined.pem")
def connect(client: ServerSession):
    client.get(url, cert="combined.pem")
    client.get(url, verify=configuration)
    client.get(url)
disabled = None
r.get(url, cert=disabled)
def fake(url, **kwargs): pass
fake(url, cert="combined.pem")
`, [
    [4, "requests.session().patch", "key-import"],
    [5, "requests.session().send", "key-import"],
    [7, "requests.sessions.Session().get", "key-import"],
  ]);
});

test("the stdlib SSLContext construction remains attributed to ssl when passed to TLS clients", () => {
  check(`from ssl import create_default_context as default_context
import httpx as hx
import aiohttp as ah
from urllib3 import PoolManager
ctx = default_context()
hx.Client(verify=ctx)
hx.get(url, verify=ctx)
hx.AsyncHTTPTransport(verify=ctx)
PoolManager(ssl_context=ctx)
connector = ah.TCPConnector(ssl=ctx)
s = ah.ClientSession(connector=connector)
s.get(url, ssl=ctx)
s.ws_connect(url, ssl=default_context())
`, [
    [5, "ssl.create_default_context", "tls-config"],
    [6, "httpx.Client", "tls-config"],
    [7, "httpx.get", "tls-config"],
    [8, "httpx.AsyncHTTPTransport", "tls-config"],
    [9, "urllib3.PoolManager", "tls-config"],
    [10, "aiohttp.TCPConnector", "tls-config"],
    [12, "aiohttp.ClientSession().get", "tls-config"],
    [13, "aiohttp.ClientSession().ws_connect", "tls-config"],
    [13, "ssl.create_default_context", "tls-config"],
  ]);
});

test("identity and cipher settings on factory contexts reuse the ssl model", () => {
  check(`from ssl import create_default_context
from httpx import Client, create_ssl_context
from urllib3 import PoolManager
from urllib3.util import create_urllib3_context
ctx = create_default_context()
ctx.load_cert_chain("client.pem", "client.key")
hctx = create_ssl_context(verify=ctx)
hctx.set_ciphers(cipher_list)
Client(verify=hctx)
uctx = create_urllib3_context()
uctx.load_cert_chain(certfile="client.pem")
PoolManager(ssl_context=uctx)
class SSLContext:
    def load_cert_chain(self, *args): pass
SSLContext().load_cert_chain("fake.pem")
`, [
    [5, "ssl.create_default_context", "tls-config"],
    [6, "ssl.SSLContext().load_cert_chain", "key-import"],
    [7, "httpx.create_ssl_context", "tls-config"],
    [8, "ssl.SSLContext().set_ciphers", "tls-config"],
    [9, "httpx.Client", "tls-config"],
    [10, "urllib3.util.create_urllib3_context", "tls-config"],
    [11, "ssl.SSLContext().load_cert_chain", "key-import"],
    [12, "urllib3.PoolManager", "tls-config"],
  ]);
});

test("the HTTPX config factory accepts positional cert; top-level shortcuts do not", () => {
  check(`import httpx
from httpx._config import create_ssl_context as make
httpx.get(url, cert="wrong-api.pem")
make(True, ("client.pem", "client.key"))
httpx.HTTPTransport(cert="client.pem", verify=False)
httpx.create_ssl_context()
`, [
    [4, "httpx._config.create_ssl_context", "key-import"],
    [5, "httpx.HTTPTransport", "key-import"],
    [6, "httpx.create_ssl_context", "tls-config"],
  ]);
});

test("urllib3 keeps identity, HTTPS policy, and the cipher-list factory distinct", () => {
  check(`import ssl
from urllib3.connectionpool import HTTPSConnectionPool
from urllib3.connection import HTTPSConnection
from urllib3 import PoolManager
from urllib3.util import create_urllib3_context as make
from urllib3.util.ssl_ import create_urllib3_context, ssl_wrap_socket
HTTPSConnectionPool(host, cert_file="client.pem")
HTTPSConnection(host, ssl_version=ssl.PROTOCOL_TLSv1_2)
PoolManager(ssl_minimum_version=ssl.TLSVersion.TLSv1_2)
PoolManager(ssl_maximum_version=ssl.TLSVersion.TLSv1_3)
ctx = make(ciphers=cipher_list)
create_urllib3_context(ssl_minimum_version=ssl.TLSVersion.TLSv1_2)
ssl_wrap_socket(sock, "client.key", "client.pem", ssl_context=ctx)
PoolManager(key_file="key-without-a-certificate.pem")
`, [
    [7, "urllib3.connectionpool.HTTPSConnectionPool", "key-import"],
    [8, "urllib3.connection.HTTPSConnection", "tls-config"],
    [9, "urllib3.PoolManager", "tls-config"],
    [10, "urllib3.PoolManager", "tls-config"],
    [11, "urllib3.util.create_urllib3_context", "tls-config"],
    [12, "urllib3.util.ssl_.create_urllib3_context", "tls-config"],
    [13, "urllib3.util.ssl_.ssl_wrap_socket", "key-import"],
  ]);
});

test("aiohttp scopes ssl policy to the module and known session receiver", () => {
  check(`from aiohttp import request
from aiohttp.client import ClientSession as Session
request("GET", url, ssl=False)
def run(s: Session):
    s.get(url, ssl=False)
    s.get(url, ssl=None)
    s.get(url, headers={"ssl": "not an option"})
    s.get(url)
class ClientSession:
    def get(self, url, **kwargs): pass
ClientSession().get(url, ssl=False)
`, [
    [3, "aiohttp.request", "tls-config"],
    [5, "aiohttp.client.ClientSession().get", "tls-config"],
  ]);
});

test("SSLContext protocol writes use the receiver's resolved factory and not lookalike fields", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-ssl-property-writes", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const writes = out.observations.uses.filter((use: any) => use.resolution.via === "modeled-property-write");
  assert.deepEqual(writes.map((use: any) => [use.line, use.callee, use.resolution.definedAt]), [
    [8, "minimum_version", { file: "contexts.py", line: 7 }],
    [11, "maximum_version", { file: "contexts.py", line: 9 }],
    [12, "minimum_version", { file: "contexts.py", line: 12 }],
    [14, "maximum_version", { file: "contexts.py", line: 13 }],
    [15, "options", { file: "contexts.py", line: 13 }],
    [16, "options", { file: "contexts.py", line: 9 }],
    [17, "options", { file: "contexts.py", line: 9 }],
    [33, "minimum_version", { file: "contexts.py", line: 32 }],
  ]);
  assert.ok(writes.every((use: any) => use.api === `ssl.SSLContext().${use.callee}` &&
    use.operation === "tls-config" && use.protocol === "TLS" && use.algorithm === null &&
    use.proposed === "needs_validation"));
  assert.deepEqual(writes.map((use: any) => use.algorithmSource.how.split(";")[0]), [
    "Assignment sets minimum_version: TLS 1.2",
    "Assignment sets maximum_version: TLS 1.3",
    "Assignment sets minimum_version: TLS 1.3",
    "Assignment sets maximum_version: a value not resolved here",
    "Assignment sets flags on options: OP_NO_TLSv1 | OP_NO_TLSv1_1",
    "Assignment clears flags on options: OP_NO_TLSv1_3",
    "Assignment replaces options: OP_NO_TLSv1_1",
    "Assignment sets minimum_version: TLS 1.2",
  ]);
  assert.match(writes[2].algorithmSource.how, /receiver from httpx\.create_ssl_context/);
  assert.match(writes[3].algorithmSource.how, /receiver from urllib3\.util\.create_urllib3_context/);
  assert.equal(writes.at(-1).reach.functions[0]?.name, "setup");
  assert.ok(out.report.findings.some((finding: any) => finding.api === "ssl.SSLContext().minimum_version"));
});
