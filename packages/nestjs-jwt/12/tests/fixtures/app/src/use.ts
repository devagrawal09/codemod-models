import { JwtModule, JwtService } from "@nestjs/jwt";
import * as nestJwt from "@nestjs/jwt";
import { JwtService as Tokens } from "@nestjs/jwt";

export const registered = JwtModule.register({ privateKey: "k", signOptions: { algorithm: "RS256", expiresIn: "1h" }, verifyOptions: { algorithms: ["RS256"] } });
export const registeredAsync = JwtModule.registerAsync({ useFactory: () => ({ secret: "s" }) });

export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async issue(payload: any, key: any, token: any) {
    this.jwtService.sign(payload, { algorithm: "ES256", privateKey: key });
    await this.jwtService.signAsync(payload);
    this.jwtService.verify(token, { algorithms: ["ES256"], publicKey: key });
    await this.jwtService.verifyAsync(token);
    this.jwtService.decode(token);
  }
}

export async function standalone(payload: any, token: any) {
  const service = new nestJwt.JwtService({ signOptions: { algorithm: "PS256" } });
  service.sign(payload);
  service.verify(token, { algorithms: ["PS256"] });
  const aliased = new Tokens();
  await aliased.signAsync(payload, { header: { alg: "ES384" } });
  const errors = [new nestJwt.JsonWebTokenError("bad"), new nestJwt.NotBeforeError("early", new Date()), new nestJwt.WrongSecretProviderError()];
  return [errors, new nestJwt.TokenExpiredError("expired", new Date())];
}
