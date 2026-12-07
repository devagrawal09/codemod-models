import java.security.Signature

fun verify(data: ByteArray, sig: ByteArray, key: java.security.PublicKey): Boolean {
    val s = Signature.getInstance("SHA256withECDSA")
    s.initVerify(key)
    s.update(data)
    return s.verify(sig)
}
