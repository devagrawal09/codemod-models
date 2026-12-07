"""Pipe the model's LibrarySecurity JSON to stdin; set PYTHONPATH to the unpacked 1.9.2 sdist."""

import inspect
import json
import ssl
import sys
from unittest.mock import Mock, patch

import websocket
from websocket import _app, _core, _http


def member(api):
    head, *tail = api.split("().")
    result = websocket
    for name in head.removesuffix("()").split("."):
        result = getattr(result, name)
    if result is websocket.create_connection and tail:
        result = websocket.WebSocket
    for name in tail:
        result = getattr(result, name)
    return result


assert websocket.__version__ == "1.9.2"
assert websocket.create_connection is _core.create_connection
assert websocket.WebSocket is _core.WebSocket
assert websocket.WebSocketApp is _app.WebSocketApp

facts = json.load(sys.stdin)
for api in {f["api"] for f in facts["crypto"] + facts["switches"]} | set(facts["types"]) | set(facts["inert"]):
    assert member(api) is not None, api
for switch in facts["switches"]:
    api = switch["api"]
    params = list(inspect.signature(member(api)).parameters.values())
    if params[0].name == "self":
        params = params[1:]
    pos = switch["arg"]["arg"]
    if pos == -1:
        assert params[-1].kind == inspect.Parameter.VAR_KEYWORD
    else:
        assert params[pos].name == switch["arg"]["option"][0]


def tls_options(options, hostname="example.invalid"):
    sock = object()
    with patch.dict(_http.os.environ, {}, clear=True), patch.object(_http.ssl, "SSLContext") as make_context:
        result = _http._ssl_socket(sock, options, hostname)
        context = make_context.return_value
        if options.get("context"):
            make_context.assert_not_called()
            context = options["context"]
        else:
            make_context.assert_called_once_with(ssl.PROTOCOL_TLS_CLIENT)
        assert result is context.wrap_socket.return_value
        context.wrap_socket.assert_called_once_with(
            sock, server_hostname=options.get("server_hostname", hostname),
            do_handshake_on_connect=options.get("do_handshake_on_connect", True),
            suppress_ragged_eofs=True,
        )
        return context


default = tls_options({})
assert default.verify_mode == ssl.CERT_REQUIRED and default.check_hostname is True
default.load_default_certs.assert_called_once_with(ssl.Purpose.SERVER_AUTH)
no_hostname = tls_options({"check_hostname": False})
assert no_hostname.verify_mode == ssl.CERT_REQUIRED and no_hostname.check_hostname is False
no_certificate = tls_options({"cert_reqs": ssl.CERT_NONE})
assert no_certificate.verify_mode == ssl.CERT_NONE and no_certificate.check_hostname is False
try:
    tls_options({"cert_reqs": ssl.CERT_NONE, "check_hostname": True})
except websocket.WebSocketException as exc:
    assert "check_hostname cannot be enabled" in str(exc)
else:
    raise AssertionError("CERT_NONE plus explicit hostname verification must fail")

external = Mock()
tls_options({"context": external, "cert_reqs": ssl.CERT_NONE, "server_hostname": "other.invalid", "do_handshake_on_connect": False})
assert [call[0] for call in external.method_calls] == ["wrap_socket"]

prepared = object()
assert _http.connect("wss://example.invalid/", object(), _http.proxy_info(), prepared)[0] is prepared
