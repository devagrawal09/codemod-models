{{ genPrivateKey }}
{{ genPrivateKey "rsa" }}
{{ genPrivateKey "ecdsa" }}
{{ genPrivateKey "ed25519" }}
{{ genPrivateKey "dsa" }}
{{ genPrivateKey "RSA" }}
{{ genPrivateKey $type }}
{{ "rsa" | genPrivateKey }}
{{ $type | genPrivateKey }}
{{ genCA "ca.example" 365 }}
{{ genSelfSignedCert "app.example" nil nil 365 }}
{{ genSignedCert "app.example" nil nil 365 $ca }}
{{ genCAWithKey "ca.example" 365 (genPrivateKey "ecdsa") }}
{{ genSelfSignedCertWithKey "app.example" nil nil 365 $key }}
{{ genSignedCertWithKey "app.example" nil nil 365 $ca (genPrivateKey "ed25519") }}
{{/* genCA "commented" 365 */}}
# genPrivateKey "rsa"
{{ print "genPrivateKey" }}
