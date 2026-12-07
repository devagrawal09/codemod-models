<script>
  const crypto = { subtle: { generateKey: (options) => options } };
  crypto.subtle.generateKey({name: "ECDSA", namedCurve: "P-384"}, true, ["sign"]);
</script>
