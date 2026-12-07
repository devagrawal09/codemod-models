<!-- <script>crypto.subtle.generateKey({name: "ECDSA", namedCurve: "P-521"}, true, ["sign"])</script> -->
<script module>const label = "clé"; crypto.subtle.generateKey({name: "ECDSA", namedCurve: "P-256"}, true, ["sign"]);</script>
<script lang=ts>
  interface Props { enabled: boolean }
  let { enabled }: Props = $props()
  async function generate() {
    return crypto.subtle.generateKey({name: "ECDSA", namedCurve: "P-384"}, true, ["sign"])
  }
</script>
<button disabled={!enabled} onclick={generate}>Generate</button>
