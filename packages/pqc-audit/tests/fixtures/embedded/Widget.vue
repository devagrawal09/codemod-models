<script setup lang="ts">
import { sign } from "jsonwebtoken";

export function issue(payload: object, key: string) {
  return sign(payload, key, { algorithm: "RS256" });
}
</script>
<script type="application/json">
{ "name": "ECDSA" }
</script>
<template><p>ok</p></template>
