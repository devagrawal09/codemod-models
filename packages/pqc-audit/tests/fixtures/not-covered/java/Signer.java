import java.security.KeyPairGenerator;
import java.security.Signature;

public class Signer {
  public static byte[] sign(byte[] data) throws Exception {
    KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
    gen.initialize(2048);
    Signature s = Signature.getInstance("SHA256withRSA");
    s.initSign(gen.generateKeyPair().getPrivate());
    s.update(data);
    return s.sign();
  }
}
